import { SpanStatusCode, trace } from "@opentelemetry/api";
import { ExportResultCode } from "@opentelemetry/core";
import type { ReadableSpan, SpanExporter } from "@opentelemetry/sdk-trace-node";
import { afterEach, describe, expect, it } from "vitest";

import type { AtsSelectionReaders } from "../src/ats-readers.js";
import { handleChatTurn, type HandleChatTurnDeps } from "../src/chat-turn.js";
import { EXPLAIN_CHIP_MESSAGE } from "../src/explain-intent.js";
import type { SelectionLlmConfig } from "../src/config.js";
import {
  type ChatCompletionClient,
  createLlmIntentClassifier,
  createSimpleLlmResponder,
} from "../src/llm/simple-completion.js";
import { startTelemetry } from "../src/telemetry/telemetry.js";
import {
  FIXTURE_APPLICATION_ID,
  FIXTURE_JOB_ID,
  FIXTURE_RECRUITER_ID,
  fixtureApplicationDetail,
} from "./fixtures/application-detail.js";
import { fixtureApplicationListItem } from "./fixtures/application-list.js";
import {
  installTestTracing,
  parentOf,
  resetGlobalTracing,
  spanNamed,
  TELEMETRY_OFF,
} from "./support/tracing.js";

const CONFIG: SelectionLlmConfig = {
  enabled: true,
  apiKey: "sk-test",
  baseUrl: null,
  model: "gpt-4o-mini-2024-07-18",
  temperature: 0,
  seed: 7,
};

const usage = { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 };

/** Answers each call with the next item; an Error is thrown as the provider failure. */
function fakeClient(outputs: Array<string | Error>): ChatCompletionClient {
  let calls = 0;
  const create = async () => {
    const next = outputs[Math.min(calls++, outputs.length - 1)];
    if (next instanceof Error) {
      throw next;
    }
    return { model: CONFIG.model, choices: [{ message: { content: next } }], usage };
  };
  return { chat: { completions: { create } } } as unknown as ChatCompletionClient;
}

const readers: AtsSelectionReaders = {
  listTools: async () => [],
  listApplications: async () => ({
    data: [fixtureApplicationListItem()],
    nextCursor: null,
    hasMore: false,
  }),
  getApplication: async () => fixtureApplicationDetail(),
  getJob: async () => ({
    id: FIXTURE_JOB_ID,
    title: "Senior Backend Engineer (Platform)",
    status: "open",
    version: 2,
    hiringProcess: fixtureApplicationDetail().job.hiringProcess,
  }),
};

function deps(options: { answer?: Array<string | Error>; intent?: Array<string | Error> } = {}): HandleChatTurnDeps {
  return {
    readers,
    llm: createSimpleLlmResponder(CONFIG, {
      client: fakeClient(options.answer ?? ["[NOME] está na etapa Screening."]),
    }),
    intentClassifier: createLlmIntentClassifier(CONFIG, {
      client: fakeClient(options.intent ?? ["free"]),
    }),
    jobApplicationListLimit: 50,
  };
}

/** No pattern matches it, so the classifier picks the route. Names the candidate on purpose. */
const FREE_MESSAGE = "A Jane tem experiência com filas?";

const applicationTurn = (message = FREE_MESSAGE) => ({
  jobId: FIXTURE_JOB_ID,
  applicationId: FIXTURE_APPLICATION_ID,
  delegatedRecruiterId: FIXTURE_RECRUITER_ID,
  message,
});

function noTextOrPersonalData(spans: readonly ReadableSpan[]): void {
  const everything = JSON.stringify(spans.map((span) => span.attributes));
  expect(everything).not.toContain("Jane");
  expect(everything).not.toContain("jane@example.com");
  expect(everything).not.toContain(FIXTURE_RECRUITER_ID);
  expect(everything).not.toContain("filas");
  expect(everything).not.toContain("Screening.");
}

const LLM_ATTRIBUTES = {
  "openinference.span.kind": "LLM",
  "llm.system": "openai",
  "llm.model_name": CONFIG.model,
  "llm.response.model_name": CONFIG.model,
  "llm.invocation_parameters": '{"temperature":0,"seed":7}',
  "llm.token_count.prompt": 12,
  "llm.token_count.completion": 3,
  "llm.token_count.total": 15,
};

describe("chat tracing", () => {
  afterEach(() => {
    resetGlobalTracing();
  });

  it("free question: the route and both model calls leave spans, without text", async () => {
    const tracing = installTestTracing();
    const result = await handleChatTurn(applicationTurn(), deps());
    expect(result.ok && result.value.route).toEqual({ intent: "free", source: "llm" });

    const spans = tracing.spans();
    const route = spanNamed(spans, "rotear_intencao");
    expect(route.parentSpanContext).toBeUndefined();
    expect(route.attributes).toMatchObject({
      "openinference.span.kind": "CHAIN",
      "copilot.job_id": FIXTURE_JOB_ID,
      "copilot.application_id": FIXTURE_APPLICATION_ID,
      "copilot.intent": "free",
      "copilot.intent_source": "llm",
    });

    const calls = spans.filter((span) => span.name === "llm_call");
    expect(calls).toHaveLength(2);
    const classifier = calls.find((span) => span.attributes["copilot.role"] === "intent_classifier");
    const answer = calls.find((span) => span.attributes["copilot.role"] === "chat_application");
    expect(parentOf(spans, classifier!)).toBe(route);
    expect(classifier!.attributes).toMatchObject(LLM_ATTRIBUTES);

    const free = spanNamed(spans, "pergunta_livre");
    expect(free.parentSpanContext).toBeUndefined();
    expect(free.attributes).toMatchObject({
      "copilot.application_id": FIXTURE_APPLICATION_ID,
      "copilot.chat_scope": "application",
      "copilot.outcome": "pronto",
    });
    expect(parentOf(spans, answer!)).toBe(free);
    expect(answer!.attributes).toMatchObject(LLM_ATTRIBUTES);
    noTextOrPersonalData(spans);
  });

  it("a pattern route calls no model and says who chose it", async () => {
    const tracing = installTestTracing();
    await handleChatTurn(applicationTurn(EXPLAIN_CHIP_MESSAGE), deps());

    const route = spanNamed(tracing.spans(), "rotear_intencao");
    expect(route.attributes).toMatchObject({ "copilot.intent": "explain", "copilot.intent_source": "pattern" });
    expect(tracing.spans().some((span) => span.attributes["copilot.role"] === "intent_classifier")).toBe(false);
  });

  it("a classifier failure is an error span, and the route falls back to the free question", async () => {
    const tracing = installTestTracing();
    const result = await handleChatTurn(applicationTurn(), deps({ intent: [new Error("ECONNRESET")] }));
    expect(result.ok && result.value.route).toEqual({ intent: "free", source: "fallback" });

    const spans = tracing.spans();
    const classifier = spans.find((span) => span.attributes["copilot.role"] === "intent_classifier")!;
    expect(classifier.status.code).toBe(SpanStatusCode.ERROR);
    expect(classifier.attributes["copilot.failure_class"]).toBe("transport");
    expect(spanNamed(spans, "rotear_intencao").attributes["copilot.intent_source"]).toBe("fallback");
  });

  it("job queue question: one span with the queue role", async () => {
    const tracing = installTestTracing();
    await handleChatTurn(
      { jobId: FIXTURE_JOB_ID, delegatedRecruiterId: FIXTURE_RECRUITER_ID, message: "Quem está em Screening?" },
      deps({ answer: ["Pessoa 1 está em Screening."] }),
    );

    const spans = tracing.spans();
    const free = spanNamed(spans, "pergunta_livre");
    expect(free.attributes).toMatchObject({ "copilot.chat_scope": "job", "copilot.outcome": "pronto" });
    expect(free.attributes["copilot.application_id"]).toBeUndefined();
    const call = spanNamed(spans, "llm_call");
    expect(parentOf(spans, call)).toBe(free);
    expect(call.attributes["copilot.role"]).toBe("chat_job_queue");
  });

  it("a model failure in the free question marks the span, and the card still comes back", async () => {
    const tracing = installTestTracing();
    const result = await handleChatTurn(applicationTurn(), deps({ answer: [""] }));
    expect(result.ok && result.value.llm.warning?.detail).toBe("LLM returned an empty completion");

    const spans = tracing.spans();
    const free = spanNamed(spans, "pergunta_livre");
    expect(free.attributes["copilot.outcome"]).toBe("falha");
    expect(free.status).toEqual({ code: SpanStatusCode.ERROR, message: "LLM returned an empty completion" });
    const answer = spans.find((span) => span.attributes["copilot.role"] === "chat_application")!;
    expect(answer.attributes["copilot.failure_class"]).toBe("empty");
  });

  it("a failing trace destination changes nothing in the chat", async () => {
    const expected = await handleChatTurn(applicationTurn(), deps());

    resetGlobalTracing();
    const failing: SpanExporter = {
      export: (_spans, done) => done({ code: ExportResultCode.FAILED, error: new Error("ECONNREFUSED") }),
      shutdown: async () => {
        throw new Error("down");
      },
    };
    const telemetry = startTelemetry(
      { ...TELEMETRY_OFF, tracesEndpoint: "http://127.0.0.1:9/v1/traces" },
      { exporter: failing, warn: () => {} },
    );
    expect(trace.getTracer("probe").startSpan("probe").isRecording()).toBe(true);

    const traced = await handleChatTurn(applicationTurn(), deps());
    await telemetry.forceFlush();
    await telemetry.shutdown();

    expect(traced).toEqual(expected);
  });
});
