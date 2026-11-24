import { SemanticConventions } from "@arizeai/openinference-semantic-conventions";
import OpenAI from "openai";

import type { SelectionLlmConfig } from "../config.js";
import { parseIntentAnswer, type IntentClassifier } from "../intent-router.js";
import { COPILOT_ATTR, SpanKind, withSpan } from "../telemetry/spans.js";
import { LlmProviderError } from "./llm-provider-error.js";

/** Only `chat.completions.create` is used; tests pass a fake. */
export type ChatCompletionClient = Pick<OpenAI, "chat">;

export type SimpleCompletionOptions = { client?: ChatCompletionClient };

/** `copilot.role` of each chat call's LLM span. */
export const CHAT_LLM_ROLE = {
  application: "chat_application",
  jobQueue: "chat_job_queue",
  intent: "intent_classifier",
} as const;

const DEFAULT_LLM_TIMEOUT_MS = 60_000;

const APPLICATION_SYSTEM_PROMPT = `You are a selection copilot assistant for recruiters.
Answer only using the application context JSON provided by the user.
The candidate's identity is hidden: the name appears as [NOME], the e-mail as [EMAIL], and gendered words use a neutral form such as "formado(a)". Do not guess or infer the identity; refer to the person as [NOME] or "a pessoa candidata".
If the context does not contain enough information, say so briefly.
Do not invent facts, scores, or evaluations not present in the context.
Respond in the same language as the user's message.`;

const JOB_QUEUE_SYSTEM_PROMPT = `You are a selection copilot assistant for recruiters.
Answer only using the job queue metadata JSON provided by the user.
The context lists applicants by label only ("Pessoa 1", "Pessoa 2", …), with stage, status, and optional insight labels (already-generated selection insights) — no names, resumes or screening answers.
Refer to each applicant exactly by their label; never invent a name.
You may answer questions about who already has an insight using the insight column and recommendationRationale when present on an applicant.
If the recruiter asks about one person's resume, screening depth, or to evaluate everyone at once, ask them to select one application or narrow the filter.
Do not invent facts, scores, or evaluations not present in the context.
Respond in the same language as the user's message.`;

const INTENT_SYSTEM_PROMPT = `You route a recruiter's chat message about one job application.
Answer with exactly one word from this list and nothing else:
confirm - the recruiter accepts the open suggested evaluation and wants it saved as official
evaluate - the recruiter wants the copilot to evaluate or score this application against the criteria
explain - the recruiter asks why the suggestion or a score came out as it did
audit - the recruiter asks whether the evaluation would change with the candidate's identity, or about bias or sensitivity
free - anything else, including questions about the resume, questions about how confirming works, and any hesitation or refusal`;

export type SimpleLlmResponder = {
  answer(input: { message: string; applicationContext: string }): Promise<string>;
  answerJobQueue(input: { message: string; jobQueueContext: string }): Promise<string>;
};

function openAiClient(config: SelectionLlmConfig & { apiKey: string }): ChatCompletionClient {
  return new OpenAI({
    apiKey: config.apiKey,
    ...(config.baseUrl !== null ? { baseURL: config.baseUrl } : {}),
  });
}

export function createSimpleLlmResponder(
  config: SelectionLlmConfig,
  options: SimpleCompletionOptions = {},
): SimpleLlmResponder | null {
  if (!config.enabled || config.apiKey === null) {
    return null;
  }

  const client = options.client ?? openAiClient({ ...config, apiKey: config.apiKey });

  return {
    async answer({ message, applicationContext }) {
      return complete({
        client,
        config,
        role: CHAT_LLM_ROLE.application,
        systemPrompt: APPLICATION_SYSTEM_PROMPT,
        userContent: `Application context:\n${applicationContext}\n\nRecruiter message:\n${message}`,
      });
    },

    async answerJobQueue({ message, jobQueueContext }) {
      return complete({
        client,
        config,
        role: CHAT_LLM_ROLE.jobQueue,
        systemPrompt: JOB_QUEUE_SYSTEM_PROMPT,
        userContent: `Job queue context:\n${jobQueueContext}\n\nRecruiter message:\n${message}`,
      });
    },
  };
}

/** Fallback router (FOCO item 3): sees only the recruiter's message, never the application. */
export function createLlmIntentClassifier(
  config: SelectionLlmConfig,
  options: SimpleCompletionOptions = {},
): IntentClassifier | null {
  if (!config.enabled || config.apiKey === null) {
    return null;
  }
  const client = options.client ?? openAiClient({ ...config, apiKey: config.apiKey });
  return {
    async classify(message) {
      const answer = await complete({
        client,
        config,
        role: CHAT_LLM_ROLE.intent,
        systemPrompt: INTENT_SYSTEM_PROMPT,
        userContent: message,
      });
      return parseIntentAnswer(answer);
    },
  };
}

/**
 * Same sampling settings as the graph (temperature, seed, reasoning effort), when
 * configured. One LLM span per call: model, parameters and tokens, never
 * the text — the recruiter's message is not redacted.
 */
function complete(input: {
  client: ChatCompletionClient;
  config: SelectionLlmConfig;
  role: string;
  systemPrompt: string;
  userContent: string;
}): Promise<string> {
  const { config } = input;
  const seed = config.seed != null && config.seedSupported !== false ? config.seed : null;
  return withSpan(
    "llm_call",
    SpanKind.LLM,
    {
      [COPILOT_ATTR.role]: input.role,
      [SemanticConventions.LLM_SYSTEM]: "openai",
      [SemanticConventions.LLM_MODEL_NAME]: config.model,
      [SemanticConventions.LLM_INVOCATION_PARAMETERS]: JSON.stringify({
        ...(config.temperature != null ? { temperature: config.temperature } : {}),
        ...(seed != null ? { seed } : {}),
        ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
      }),
    },
    async (span) => {
      try {
        const response = await input.client.chat.completions.create(
          {
            model: config.model,
            messages: [
              { role: "system", content: input.systemPrompt },
              { role: "user", content: input.userContent },
            ],
            ...(config.temperature != null ? { temperature: config.temperature } : {}),
            ...(seed != null ? { seed } : {}),
            // Provider-specific values are passed through as configured.
            ...(config.reasoningEffort
              ? { reasoning_effort: config.reasoningEffort as OpenAI.ReasoningEffort }
              : {}),
          },
          { signal: AbortSignal.timeout(DEFAULT_LLM_TIMEOUT_MS) },
        );
        if (response.usage) {
          span.setAttributes({
            [SemanticConventions.LLM_TOKEN_COUNT_PROMPT]: response.usage.prompt_tokens,
            [SemanticConventions.LLM_TOKEN_COUNT_COMPLETION]: response.usage.completion_tokens,
            [SemanticConventions.LLM_TOKEN_COUNT_TOTAL]: response.usage.total_tokens,
          });
        }
        if (typeof response.model === "string") {
          span.setAttribute(SemanticConventions.LLM_RESPONSE_MODEL_NAME, response.model);
        }
        const text = response.choices[0]?.message?.content?.trim();
        if (text === undefined || text.length === 0) {
          span.setAttribute(COPILOT_ATTR.failureClass, "empty");
          throw new LlmProviderError("LLM returned an empty completion");
        }
        return text;
      } catch (error) {
        if (error instanceof LlmProviderError) {
          throw error;
        }
        span.setAttribute(COPILOT_ATTR.failureClass, "transport");
        const detail = error instanceof Error ? error.message : "LLM request failed";
        throw new LlmProviderError(detail);
      }
    },
  );
}
