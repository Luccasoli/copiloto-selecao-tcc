import { describe, expect, it } from "vitest";

import { z } from "zod";

import {
  attemptSeed,
  completeJson,
  EVALUATION_PROMPTS_HASH,
  llmConfigKey,
  INVALID_OUTPUT_RETRIES,
  MISSING_EVIDENCE_TEXT,
  normalizeCriterionEvidence,
  OUTPUT_SCHEMAS,
  type JsonCompletionClient,
} from "../src/graph/openai-evaluation-llm.js";
import { LlmProviderError } from "../src/llm/llm-provider-error.js";

describe("normalizeCriterionEvidence", () => {
  it("keeps a regular quote untouched", () => {
    expect(
      normalizeCriterionEvidence({ evidence: " Java 17, Spring Boot ", supportedByText: true }),
    ).toEqual({ evidence: "Java 17, Spring Boot", supportedByText: true });
  });

  it("turns empty evidence into an explicit 'no support' note", () => {
    expect(normalizeCriterionEvidence({ evidence: "  ", supportedByText: true })).toEqual({
      evidence: MISSING_EVIDENCE_TEXT,
      supportedByText: false,
    });
    expect(normalizeCriterionEvidence({ evidence: ["", " "], supportedByText: true })).toEqual({
      evidence: MISSING_EVIDENCE_TEXT,
      supportedByText: false,
    });
  });

  it("joins a list of excerpts", () => {
    expect(
      normalizeCriterionEvidence({ evidence: ["Java 17", "", "Oracle"], supportedByText: true }),
    ).toEqual({ evidence: "Java 17 … Oracle", supportedByText: true });
  });
});

describe("normalizeCriterionEvidence — missing supportedByText", () => {
  it("treats a missing flag as unsupported", () => {
    expect(normalizeCriterionEvidence({ evidence: "Java 17" })).toEqual({
      evidence: "Java 17",
      supportedByText: false,
    });
  });
});

describe("completeJson — retry rule for invalid output", () => {
  const usage = { prompt_tokens: 8, completion_tokens: 2, total_tokens: 10 };
  function fakeClient(outputs: Array<string | Error>): { client: JsonCompletionClient; calls: () => number } {
    let calls = 0;
    const create = async () => {
      const next = outputs[calls++];
      if (next instanceof Error) {
        throw next;
      }
      return { choices: [{ message: { content: next } }], usage };
    };
    return {
      client: { chat: { completions: { create } } } as unknown as JsonCompletionClient,
      calls: () => calls,
    };
  }
  const run = (client: JsonCompletionClient) =>
    completeJson({
      client,
      model: "m",
      systemPrompt: "s",
      userContent: "u",
      schema: z.object({ ok: z.boolean() }),
    });

  it("allows exactly one extra attempt", () => {
    expect(INVALID_OUTPUT_RETRIES).toBe(1);
  });

  it("retries once after non-JSON and counts the tokens of both attempts", async () => {
    const fake = fakeClient(["isto não é JSON", '{"ok": true}']);
    const result = await run(fake.client);
    expect(result.value).toEqual({ ok: true });
    expect(result.cost.totalTokens).toBe(20);
    expect(fake.calls()).toBe(2);
  });

  it("retries after off-schema output", async () => {
    const fake = fakeClient(['{"ok": "talvez"}', '{"ok": false}']);
    expect((await run(fake.client)).value).toEqual({ ok: false });
  });

  it("gives up after the second invalid output", async () => {
    const fake = fakeClient(["", "ainda não"]);
    await expect(run(fake.client)).rejects.toThrow("non-JSON");
    expect(fake.calls()).toBe(2);
  });

  it("does not retry transport errors", async () => {
    const fake = fakeClient([new Error("ECONNRESET"), '{"ok": true}']);
    await expect(run(fake.client)).rejects.toBeInstanceOf(LlmProviderError);
    expect(fake.calls()).toBe(1);
  });
});

describe("llmConfigKey", () => {
  it("pins model, sampling and prompts", () => {
    const key = llmConfigKey({
      enabled: true,
      apiKey: "x",
      baseUrl: null,
      model: "llama3.1:8b",
      temperature: 0,
      seed: null,
    });
    expect(key).toBe(`llama3.1:8b|t=0|seed=none|prompts=${EVALUATION_PROMPTS_HASH}`);
    expect(
      llmConfigKey({ enabled: true, apiKey: "x", baseUrl: null, model: "llama3.1:8b", temperature: null, seed: 7 }),
    ).toBe(`llama3.1:8b|t=default|seed=7|prompts=${EVALUATION_PROMPTS_HASH}`);
  });

  it("tells apart a provider without seed and the reasoning effort", () => {
    expect(
      llmConfigKey({
        enabled: true,
        apiKey: "x",
        baseUrl: null,
        model: "gemini-3.6-flash",
        temperature: 0,
        seed: null,
        seedSupported: false,
        reasoningEffort: "none",
      }),
    ).toBe(`gemini-3.6-flash|t=0|seed=off|effort=none|prompts=${EVALUATION_PROMPTS_HASH}`);
  });
});

describe("structured output and retry seed (ticket 35)", () => {
  it("sends a strict JSON Schema per role, with scores bounded to 1–5", () => {
    const criterion = OUTPUT_SCHEMAS.criterion.schema as {
      properties: { responses: { items: { required: string[]; additionalProperties: boolean; properties: { score: unknown } } } };
    };
    const item = criterion.properties.responses.items;
    expect(item.required).toEqual(["criterionId", "criterionName", "score", "evidence", "supportedByText"]);
    expect(item.additionalProperties).toBe(false);
    expect(item.properties.score).toEqual({ type: "integer", minimum: 1, maximum: 5 });
    expect(OUTPUT_SCHEMAS.consolidator.schema).toMatchObject({
      properties: { recommendation: { enum: ["strong_no", "no", "yes", "strong_yes"] } },
    });
    expect(OUTPUT_SCHEMAS.consistency.schema).not.toHaveProperty("$schema");
  });

  it("keeps the configured seed on the first attempt and adds 1 on retries", () => {
    expect(attemptSeed(null, 1)).toBeNull();
    expect(attemptSeed(null, 2)).toBe(1);
    expect(attemptSeed(7, 1)).toBe(7);
    expect(attemptSeed(7, 2)).toBe(8);
  });

  it("requests json_schema and retries an invalid output with seed + 1", async () => {
    const requests: Array<Record<string, unknown>> = [];
    const outputs = ["{}", '{"ok": true}'];
    const client = {
      chat: {
        completions: {
          create: async (body: Record<string, unknown>) => {
            requests.push(body);
            return {
              choices: [{ message: { content: outputs[requests.length - 1] } }],
              usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
            };
          },
        },
      },
    } as unknown as JsonCompletionClient;
    const output = { name: "probe", schema: { type: "object" } };
    const result = await completeJson({
      client,
      output,
      model: "m",
      temperature: 0,
      seed: null,
      systemPrompt: "s",
      userContent: "u",
      schema: z.object({ ok: z.boolean() }),
    });
    expect(result.value).toEqual({ ok: true });
    expect(requests[0]).toMatchObject({
      response_format: { type: "json_schema", json_schema: { name: "probe", strict: true, schema: { type: "object" } } },
      temperature: 0,
    });
    expect(requests[0]).not.toHaveProperty("seed");
    expect(requests[1]).toMatchObject({ seed: 1 });
  });

  it("never sends seed when the provider rejects it, and passes reasoning_effort", async () => {
    const requests: Array<Record<string, unknown>> = [];
    const outputs = ["{}", '{"ok": true}'];
    const client = {
      chat: {
        completions: {
          create: async (body: Record<string, unknown>) => {
            requests.push(body);
            return {
              choices: [{ message: { content: outputs[requests.length - 1] } }],
              usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
            };
          },
        },
      },
    } as unknown as JsonCompletionClient;
    await completeJson({
      client,
      model: "m",
      temperature: 0,
      seed: null,
      seedSupported: false,
      reasoningEffort: "none",
      systemPrompt: "s",
      userContent: "u",
      schema: z.object({ ok: z.boolean() }),
    });
    expect(requests).toHaveLength(2);
    for (const request of requests) {
      expect(request).not.toHaveProperty("seed");
      expect(request).toMatchObject({ reasoning_effort: "none" });
    }
  });

  it("puts the output schemas in the prompts hash", () => {
    expect(EVALUATION_PROMPTS_HASH).toMatch(/^[0-9a-f]{16}$/u);
  });
});
