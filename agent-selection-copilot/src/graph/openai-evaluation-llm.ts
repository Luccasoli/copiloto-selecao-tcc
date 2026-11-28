import { createHash } from "node:crypto";

import { SemanticConventions } from "@arizeai/openinference-semantic-conventions";
import type { Span } from "@opentelemetry/api";
import OpenAI from "openai";
import { z } from "zod";

import type { SelectionLlmConfig } from "../config.js";
import type { InsightCost } from "../insights/types.js";
import { LlmProviderError } from "../llm/llm-provider-error.js";
import { COPILOT_ATTR, shouldCaptureContent, SpanKind, withSpan } from "../telemetry/spans.js";
import type { EvaluationGraphLlm } from "./evaluation-llm.js";
import { sanitizeRecruiterProse } from "./sanitize-recruiter-prose.js";
import type { EvaluationGraphInput } from "./types.js";

const DEFAULT_LLM_TIMEOUT_MS = 90_000;

const CriterionResponseSchema = z.object({
  responses: z
    .array(
      z.object({
        criterionId: z.string().min(1),
        criterionName: z.string().min(1),
        // "4" → 4: small models sometimes quote numbers; the 1–5 range still holds.
        score: z.coerce.number().int().min(1).max(5),
        // Small models sometimes return "" or a list of excerpts; normalized below.
        evidence: z.union([z.string(), z.array(z.string())]),
        // Missing → treated as unsupported (conservative), see normalizeCriterionEvidence.
        supportedByText: z.boolean().optional(),
      }),
    )
    .min(1),
});

const ConsistencySchema = z.object({
  alerts: z.array(
    z.object({
      code: z.string(),
      message: z.string(),
      // The wire schema sends null for "no criterion"; older outputs omit it.
      criterionId: z.string().nullish(),
    }),
  ),
});

const ConsolidateSchema = z.object({
  recommendation: z.enum(["strong_no", "no", "yes", "strong_yes"]),
  recommendationRationale: z.string().min(1),
});

/**
 * Wire schemas (protocol, ticket 35): strict JSON Schemas sent as
 * `response_format: json_schema`, so the provider constrains generation
 * (every field required, scores 1–5, recommendation enum). Parsing still goes
 * through the lenient schemas above.
 */
const CriterionWireSchema = z
  .object({
    responses: z
      .array(
        z
          .object({
            criterionId: z.string(),
            criterionName: z.string(),
            score: z.number().int().min(1).max(5),
            evidence: z.string(),
            supportedByText: z.boolean(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

const ConsistencyWireSchema = z
  .object({
    alerts: z.array(
      z.object({ code: z.string(), message: z.string(), criterionId: z.string().nullable() }).strict(),
    ),
  })
  .strict();

const ConsolidateWireSchema = z
  .object({
    recommendation: z.enum(["strong_no", "no", "yes", "strong_yes"]),
    recommendationRationale: z.string(),
  })
  .strict();

export type OutputSchema = { name: string; schema: Record<string, unknown> };

function outputSchema(name: string, wire: z.ZodType): OutputSchema {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(wire) as Record<string, unknown>;
  return { name, schema };
}

export const OUTPUT_SCHEMAS = {
  criterion: outputSchema("criterion_scores", CriterionWireSchema),
  consistency: outputSchema("consistency_alerts", ConsistencyWireSchema),
  consolidator: outputSchema("consolidated_recommendation", ConsolidateWireSchema),
} as const;

/** Retry seed (protocol, ticket 35): attempt 1 keeps the configured seed; retries add 1. */
export function attemptSeed(seed: number | null | undefined, attempt: number): number | null {
  if (attempt <= 1) {
    return seed ?? null;
  }
  return (seed ?? 0) + attempt - 1;
}

function usageToCost(usage: {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
} | null | undefined): InsightCost {
  return {
    promptTokens: usage?.prompt_tokens ?? 0,
    completionTokens: usage?.completion_tokens ?? 0,
    totalTokens: usage?.total_tokens ?? 0,
  };
}

/**
 * Predefined retry rule for invalid output (empty, non-JSON or off-schema):
 * one more attempt per role call. Transport errors and timeouts are not
 * retried. Tokens of failed attempts are added to the reported cost.
 */
export const INVALID_OUTPUT_RETRIES = 1;

/** Recorded on the attempt span (ticket 33); `timeout`/`transport` are not retried. */
export type LlmFailureClass = "empty" | "non_json" | "schema" | "timeout" | "transport";

class InvalidOutputError extends LlmProviderError {
  constructor(
    message: string,
    readonly cost: InsightCost,
    readonly failureClass: Extract<LlmFailureClass, "empty" | "non_json" | "schema">,
  ) {
    super(message);
  }
}

function failureClassOf(error: unknown): LlmFailureClass {
  if (error instanceof InvalidOutputError) {
    return error.failureClass;
  }
  if (error instanceof z.ZodError) {
    return "schema";
  }
  if (
    error instanceof OpenAI.APIUserAbortError ||
    error instanceof OpenAI.APIConnectionTimeoutError ||
    (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError"))
  ) {
    return "timeout";
  }
  return "transport";
}

function setTokenCounts(span: Span, cost: InsightCost): void {
  span.setAttributes({
    [SemanticConventions.LLM_TOKEN_COUNT_PROMPT]: cost.promptTokens,
    [SemanticConventions.LLM_TOKEN_COUNT_COMPLETION]: cost.completionTokens,
    [SemanticConventions.LLM_TOKEN_COUNT_TOTAL]: cost.totalTokens,
  });
}

/** Only when allowed (switch on + blind view): prompt and completion text. */
function setContent(span: Span, input: { systemPrompt: string; userContent: string }, text?: string): void {
  if (!shouldCaptureContent()) {
    return;
  }
  const messages = SemanticConventions.LLM_INPUT_MESSAGES;
  const role = SemanticConventions.MESSAGE_ROLE;
  const content = SemanticConventions.MESSAGE_CONTENT;
  span.setAttributes({
    [SemanticConventions.INPUT_VALUE]: input.userContent,
    [`${messages}.0.${role}`]: "system",
    [`${messages}.0.${content}`]: input.systemPrompt,
    [`${messages}.1.${role}`]: "user",
    [`${messages}.1.${content}`]: input.userContent,
  });
  if (text !== undefined) {
    span.setAttributes({
      [SemanticConventions.OUTPUT_VALUE]: text,
      [`${SemanticConventions.LLM_OUTPUT_MESSAGES}.0.${role}`]: "assistant",
      [`${SemanticConventions.LLM_OUTPUT_MESSAGES}.0.${content}`]: text,
    });
  }
}

function addCost(left: InsightCost, right: InsightCost): InsightCost {
  return {
    promptTokens: left.promptTokens + right.promptTokens,
    completionTokens: left.completionTokens + right.completionTokens,
    totalTokens: left.totalTokens + right.totalTokens,
  };
}

export type JsonCompletionClient = Pick<OpenAI, "chat">;

export async function completeJson<T>(input: {
  client: JsonCompletionClient;
  /** Graph role making the call; names the attempt spans (ticket 33). */
  role?: string;
  /** Strict JSON Schema for the provider; without it, plain `json_object`. */
  output?: OutputSchema;
  model: string;
  temperature?: number | null;
  seed?: number | null;
  /** false → no `seed` on any attempt (provider rejects it). */
  seedSupported?: boolean;
  reasoningEffort?: string | null;
  systemPrompt: string;
  userContent: string;
  schema: z.ZodType<T>;
}): Promise<{ value: T; cost: InsightCost }> {
  let spent: InsightCost = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  for (let attempt = 0; ; attempt += 1) {
    try {
      const result = await completeJsonOnce(input, attempt + 1);
      return { value: result.value, cost: addCost(spent, result.cost) };
    } catch (error) {
      if (!(error instanceof InvalidOutputError) || attempt >= INVALID_OUTPUT_RETRIES) {
        throw error;
      }
      spent = addCost(spent, error.cost);
    }
  }
}

/** One attempt = one LLM span, with tokens even when the output is invalid. */
function completeJsonOnce<T>(
  input: {
    client: JsonCompletionClient;
    role?: string;
    output?: OutputSchema;
    model: string;
    temperature?: number | null;
    seed?: number | null;
    seedSupported?: boolean;
    reasoningEffort?: string | null;
    systemPrompt: string;
    userContent: string;
    schema: z.ZodType<T>;
  },
  attempt: number,
): Promise<{ value: T; cost: InsightCost }> {
  const seed = input.seedSupported === false ? null : attemptSeed(input.seed, attempt);
  return withSpan(
    "llm_call",
    SpanKind.LLM,
    {
      [COPILOT_ATTR.role]: input.role,
      [COPILOT_ATTR.attempt]: attempt,
      [SemanticConventions.LLM_SYSTEM]: "openai",
      [SemanticConventions.LLM_MODEL_NAME]: input.model,
      [SemanticConventions.LLM_INVOCATION_PARAMETERS]: JSON.stringify({
        response_format: input.output !== undefined ? `json_schema:${input.output.name}` : "json_object",
        ...(input.temperature != null ? { temperature: input.temperature } : {}),
        ...(seed != null ? { seed } : {}),
        ...(input.reasoningEffort ? { reasoning_effort: input.reasoningEffort } : {}),
      }),
    },
    (span) => attemptJson({ ...input, seed }, span),
  );
}

async function attemptJson<T>(
  input: {
    client: JsonCompletionClient;
    output?: OutputSchema;
    model: string;
    temperature?: number | null;
    seed?: number | null;
    seedSupported?: boolean;
    reasoningEffort?: string | null;
    systemPrompt: string;
    userContent: string;
    schema: z.ZodType<T>;
  },
  span: Span,
): Promise<{ value: T; cost: InsightCost }> {
  setContent(span, input);
  try {
    const response = await input.client.chat.completions.create(
      {
        model: input.model,
        messages: [
          { role: "system", content: input.systemPrompt },
          { role: "user", content: input.userContent },
        ],
        response_format:
          input.output !== undefined
            ? {
                type: "json_schema",
                json_schema: { name: input.output.name, strict: true, schema: input.output.schema },
              }
            : { type: "json_object" },
        ...(input.temperature != null ? { temperature: input.temperature } : {}),
        ...(input.seed != null ? { seed: input.seed } : {}),
        // Provider-specific values are passed through as configured.
        ...(input.reasoningEffort ? { reasoning_effort: input.reasoningEffort as OpenAI.ReasoningEffort } : {}),
      },
      { signal: AbortSignal.timeout(DEFAULT_LLM_TIMEOUT_MS) },
    );
    const cost = usageToCost(response.usage);
    setTokenCounts(span, cost);
    if (typeof response.model === "string") {
      span.setAttribute(SemanticConventions.LLM_RESPONSE_MODEL_NAME, response.model);
    }
    const text = response.choices[0]?.message?.content?.trim();
    if (text === undefined || text.length === 0) {
      throw new InvalidOutputError("LLM returned an empty completion", cost, "empty");
    }
    setContent(span, input, text);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      throw new InvalidOutputError("LLM returned non-JSON content", cost, "non_json");
    }
    const checked = input.schema.safeParse(parsed);
    if (!checked.success) {
      throw new InvalidOutputError(`LLM JSON failed schema: ${checked.error.message}`, cost, "schema");
    }
    return { value: checked.data, cost };
  } catch (error) {
    span.setAttribute(COPILOT_ATTR.failureClass, failureClassOf(error));
    if (error instanceof LlmProviderError) {
      throw error;
    }
    if (error instanceof z.ZodError) {
      throw new LlmProviderError(`LLM JSON failed schema: ${error.message}`);
    }
    const detail = error instanceof Error ? error.message : "LLM request failed";
    throw new LlmProviderError(detail);
  }
}

function baseContext(input: EvaluationGraphInput): string {
  return JSON.stringify(
    {
      jobTitle: input.jobTitle,
      criteria: input.criteria,
      resumeSnapshot: input.resumeSnapshot,
      screeningAnswers: input.screeningAnswers,
    },
    null,
    2,
  );
}

export const MISSING_EVIDENCE_TEXT =
  "Sem trecho indicado pelo modelo; revise o currículo e as respostas.";

/**
 * Joins a list of excerpts and turns an empty evidence into an explicit
 * "no support" note, instead of failing the whole evaluation. A missing
 * `supportedByText` counts as unsupported.
 */
export function normalizeCriterionEvidence(response: {
  evidence: string | string[];
  supportedByText?: boolean | undefined;
}): { evidence: string; supportedByText: boolean } {
  const evidence = (Array.isArray(response.evidence) ? response.evidence : [response.evidence])
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .join(" … ");
  if (evidence.length === 0) {
    return { evidence: MISSING_EVIDENCE_TEXT, supportedByText: false };
  }
  return { evidence, supportedByText: response.supportedByText ?? false };
}

const PT_BR_PROSE_RULE = `Human-readable prose fields MUST be exclusively Brazilian Portuguese (pt-BR).
Never use Chinese, other CJK scripts, or English in those prose fields.
Canonical enum/code values (criterionId, code, recommendation) stay in English as specified.`;

// The same three prompts serve both audit branches (ticket 30): only the
// candidate text differs between `original` and `blind`.
export const CRITERION_SYSTEM_PROMPT = `You are the Critério role of a selection evaluation copilot.
Score EVERY criterion from 1-5 using only the resume and screening answers.
Return exactly one object per criterion — no duplicates, no extras, no omissions.
For each criterion return criterionId, criterionName, score, evidence, and supportedByText.
When supportedByText=true, evidence MUST be a short excerpt copied verbatim from resumeSnapshot or a screening answer — no paraphrase, no translation, no added words. Keep placeholders such as [NOME] or "formado(a)" exactly as written.
When the text does not support a score, set supportedByText=false and write in evidence, in Brazilian Portuguese (pt-BR), what is missing.
Never infer or mention the candidate's identity (name, gender, contact); judge only the professional content.
${PT_BR_PROSE_RULE}
The only exception to the pt-BR rule is a verbatim excerpt, which keeps the source language. Keep criterionId unchanged.
Respond with JSON only: {"responses":[...]}`;

export const CONSISTENCY_SYSTEM_PROMPT = `You are the Consistência role.
Review Critério outputs against resume and screening.
Emit alerts only when useful: unsupported_score, missing_evidence, screening_resume_conflict, or similar codes.
Do NOT change scores or evidence.
${PT_BR_PROSE_RULE}
Each alert message must be concrete in Brazilian Portuguese (pt-BR) only: cite a short quote from screening and/or resume that conflicts or is missing. Avoid vague wording like "pode indicar inconsistência".
Keep code values in English snake_case.
Respond with JSON only: {"alerts":[{"code":"...","message":"...","criterionId":"...?"}]}`;

export const CONSOLIDATOR_SYSTEM_PROMPT = `You are the Consolidador role.
Choose one overall recommendation: strong_no | no | yes | strong_yes.
Also write recommendationRationale: 1-2 sentences explaining WHY that recommendation fits the Critério scores and Consistência alerts.
${PT_BR_PROSE_RULE}
recommendationRationale must be exclusively Brazilian Portuguese (pt-BR).
If recommending no/strong_no despite high scores, explicitly mention the alerts or gaps that outweigh them.
Do NOT rewrite criterion scores or evidence — only recommend and justify.
Respond with JSON only: {"recommendation":"yes","recommendationRationale":"..."}`;

/** Recorded with every experiment run (ticket 30) to pin the prompts used. */
export const EVALUATION_PROMPTS_HASH = createHash("sha256")
  .update(
    [
      CRITERION_SYSTEM_PROMPT,
      CONSISTENCY_SYSTEM_PROMPT,
      CONSOLIDATOR_SYSTEM_PROMPT,
      // Output schemas are part of the instructions (ticket 35).
      JSON.stringify(OUTPUT_SCHEMAS),
    ].join("\n---\n"),
  )
  .digest("hex")
  .slice(0, 16);

/** Identity of the evaluation setup (ticket 30): model, sampling and prompts. */
export function llmConfigKey(config: SelectionLlmConfig): string {
  return [
    config.model,
    `t=${config.temperature ?? "default"}`,
    config.seedSupported === false ? "seed=off" : `seed=${config.seed ?? "none"}`,
    ...(config.reasoningEffort ? [`effort=${config.reasoningEffort}`] : []),
    `prompts=${EVALUATION_PROMPTS_HASH}`,
  ].join("|");
}

export function createOpenAiEvaluationGraphLlm(
  config: SelectionLlmConfig,
): EvaluationGraphLlm | null {
  if (!config.enabled || config.apiKey === null) {
    return null;
  }

  const client = new OpenAI({
    apiKey: config.apiKey,
    ...(config.baseUrl !== null ? { baseURL: config.baseUrl } : {}),
  });

  return {
    configKey: llmConfigKey(config),
    async scoreCriteria(input) {
      const { value, cost } = await completeJson({
        client,
        role: "criterion",
        output: OUTPUT_SCHEMAS.criterion,
        model: config.model,
        temperature: config.temperature,
        seed: config.seed,
        seedSupported: config.seedSupported,
        reasoningEffort: config.reasoningEffort,
        systemPrompt: CRITERION_SYSTEM_PROMPT,
        userContent: baseContext(input),
        schema: CriterionResponseSchema,
      });
      return {
        responses: value.responses.map((response) => {
          const normalized = normalizeCriterionEvidence(response);
          return {
            ...response,
            ...normalized,
            evidence: sanitizeRecruiterProse(normalized.evidence, "evidence"),
          };
        }),
        cost,
      };
    },

    async checkConsistency(input) {
      const { value, cost } = await completeJson({
        client,
        role: "consistency",
        output: OUTPUT_SCHEMAS.consistency,
        model: config.model,
        temperature: config.temperature,
        seed: config.seed,
        seedSupported: config.seedSupported,
        reasoningEffort: config.reasoningEffort,
        systemPrompt: CONSISTENCY_SYSTEM_PROMPT,
        userContent: JSON.stringify(
          {
            context: JSON.parse(baseContext(input)) as unknown,
            responses: input.responses,
          },
          null,
          2,
        ),
        schema: ConsistencySchema,
      });
      return {
        alerts: value.alerts.map((alert) => ({
          code: alert.code,
          message: sanitizeRecruiterProse(alert.message, "alertMessage"),
          ...(alert.criterionId ? { criterionId: alert.criterionId } : {}),
        })),
        cost,
      };
    },

    async consolidate(input) {
      const { value, cost } = await completeJson({
        client,
        role: "consolidator",
        output: OUTPUT_SCHEMAS.consolidator,
        model: config.model,
        temperature: config.temperature,
        seed: config.seed,
        seedSupported: config.seedSupported,
        reasoningEffort: config.reasoningEffort,
        systemPrompt: CONSOLIDATOR_SYSTEM_PROMPT,
        userContent: JSON.stringify(
          {
            responses: input.responses,
            alerts: input.alerts,
            jobTitle: input.jobTitle,
          },
          null,
          2,
        ),
        schema: ConsolidateSchema,
      });
      return {
        recommendation: value.recommendation,
        recommendationRationale: sanitizeRecruiterProse(
          value.recommendationRationale,
          "recommendationRationale",
        ),
        cost,
      };
    },
  };
}
