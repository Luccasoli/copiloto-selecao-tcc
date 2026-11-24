import { SpanStatusCode } from "@opentelemetry/api";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { completeJson, type JsonCompletionClient } from "../src/graph/openai-evaluation-llm.js";
import { withContentAllowed } from "../src/telemetry/spans.js";
import { installTestTracing, resetGlobalTracing } from "./support/tracing.js";

const usage = { prompt_tokens: 8, completion_tokens: 2, total_tokens: 10 };

function fakeClient(outputs: Array<string | Error>): JsonCompletionClient {
  let calls = 0;
  const create = async () => {
    const next = outputs[calls++];
    if (next instanceof Error) {
      throw next;
    }
    return { model: "llama3.1:8b", choices: [{ message: { content: next } }], usage };
  };
  return { chat: { completions: { create } } } as unknown as JsonCompletionClient;
}

const run = (client: JsonCompletionClient) =>
  completeJson({
    client,
    role: "criterion",
    model: "llama3.1:8b",
    temperature: 0,
    seed: null,
    systemPrompt: "Você é o papel Critério.",
    userContent: '{"resumeSnapshot":"[NOME] formado(a) em Computação"}',
    schema: z.object({ ok: z.boolean() }),
  });

describe("completeJson tracing (ticket 33)", () => {
  afterEach(() => {
    resetGlobalTracing();
  });

  it("emits one LLM span per attempt, with tokens and the failure class", async () => {
    const tracing = installTestTracing();
    const result = await run(fakeClient(["isto não é JSON", '{"ok": true}']));

    const spans = tracing.spans().filter((span) => span.name === "llm_call");
    expect(spans).toHaveLength(2);
    const [first, second] = spans;
    expect(first!.attributes).toMatchObject({
      "openinference.span.kind": "LLM",
      "copilot.role": "criterion",
      "copilot.attempt": 1,
      "copilot.failure_class": "non_json",
      "llm.system": "openai",
      "llm.model_name": "llama3.1:8b",
      "llm.response.model_name": "llama3.1:8b",
      "llm.invocation_parameters": '{"response_format":"json_object","temperature":0}',
      "llm.token_count.prompt": 8,
      "llm.token_count.completion": 2,
      "llm.token_count.total": 10,
    });
    expect(first!.status.code).toBe(SpanStatusCode.ERROR);
    expect(second!.attributes["copilot.attempt"]).toBe(2);
    expect(second!.attributes["copilot.failure_class"]).toBeUndefined();
    expect(second!.status.code).not.toBe(SpanStatusCode.ERROR);

    const spanTokens = spans.reduce(
      (sum, span) => sum + Number(span.attributes["llm.token_count.total"]),
      0,
    );
    expect(spanTokens).toBe(result.cost.totalTokens);
  });

  it("classifies empty, off-schema and transport failures", async () => {
    const tracing = installTestTracing();
    await expect(run(fakeClient(["", '{"ok": "talvez"}']))).rejects.toThrow("schema");
    await expect(run(fakeClient([new Error("ECONNRESET")]))).rejects.toThrow("ECONNRESET");

    expect(tracing.spans().map((span) => span.attributes["copilot.failure_class"])).toEqual([
      "empty",
      "schema",
      "transport",
    ]);
  });

  it("sends no text by default", async () => {
    const tracing = installTestTracing();
    await withContentAllowed(true, () => run(fakeClient(['{"ok": true}'])));

    const keys = Object.keys(tracing.spans()[0]!.attributes);
    expect(keys.some((key) => key.startsWith("input.") || key.startsWith("output."))).toBe(false);
    expect(keys.some((key) => key.includes("messages"))).toBe(false);
  });

  it("sends prompt and completion only with the switch on and content allowed", async () => {
    const tracing = installTestTracing({ captureContent: true });
    await withContentAllowed(true, () => run(fakeClient(['{"ok": true}'])));
    await withContentAllowed(false, () => run(fakeClient(['{"ok": true}'])));
    await run(fakeClient(['{"ok": true}']));

    const [allowed, original, outside] = tracing.spans();
    expect(allowed!.attributes).toMatchObject({
      "input.value": '{"resumeSnapshot":"[NOME] formado(a) em Computação"}',
      "llm.input_messages.0.message.role": "system",
      "llm.input_messages.1.message.role": "user",
      "output.value": '{"ok": true}',
      "llm.output_messages.0.message.content": '{"ok": true}',
    });
    for (const span of [original!, outside!]) {
      expect(span.attributes["input.value"]).toBeUndefined();
      expect(span.attributes["output.value"]).toBeUndefined();
    }
  });
});
