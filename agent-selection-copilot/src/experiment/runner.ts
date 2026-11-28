import { SpanStatusCode } from "@opentelemetry/api";

import { failureDetail } from "../evaluate-application.js";
import { EVALUATION_GRAPH_VERSION, type EvaluationGraph } from "../graph/evaluation-graph.js";
import { COPILOT_ATTR, SpanKind, withSpan } from "../telemetry/spans.js";
import type { ExperimentJob, RunMetadata, RunRecord } from "./types.js";

/**
 * Runs the planned jobs with bounded concurrency, skipping keys already in the
 * checkpoint, and hands each finished record to `onRecord` (append-only
 * checkpoint), so an interrupted run resumes without duplicates.
 */
export async function runExperiment(input: {
  jobs: readonly ExperimentJob[];
  graphs: { original: EvaluationGraph; blind: EvaluationGraph };
  metadata: Omit<RunMetadata, "redactionVersion" | "graphVersion">;
  done: ReadonlySet<string>;
  concurrency: number;
  onRecord: (record: RunRecord) => Promise<void> | void;
  /** Required-records check (protocol, ticket 35); returns the missing fields. */
  validate?: (record: RunRecord, traceId: string) => string[];
  now?: () => Date;
}): Promise<{ ran: number; skipped: number }> {
  if (input.graphs.original.redactionVersion !== null || input.graphs.blind.redactionVersion === null) {
    throw new Error("Experiment needs an `original` graph and a `blind` graph");
  }
  const now = input.now ?? (() => new Date());
  const pending = input.jobs.filter((job) => !input.done.has(job.key));
  let next = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const job = pending[next++];
      if (job === undefined) {
        return;
      }
      const graph = job.mode === "original" ? input.graphs.original : input.graphs.blind;
      const startedAt = now();
      const startedMs = performance.now();
      const base = {
        ...input.metadata,
        redactionVersion: input.graphs.blind.redactionVersion!,
        graphVersion: EVALUATION_GRAPH_VERSION,
        inputsHash: graph.inputsHash(job.input),
        key: job.key,
        profileId: job.profileId,
        condition: job.condition,
        mode: job.mode,
        gender: job.gender,
        identityId: job.identityId,
        rep: job.rep,
        order: job.order,
        startedAt: startedAt.toISOString(),
      };
      // One trace per run (ticket 33): the graph spans nest under it.
      let traceId = "";
      const finished = await withSpan(
        "experiment_run",
        SpanKind.CHAIN,
        {
          "copilot.experiment.key": job.key,
          "copilot.experiment.profile_id": job.profileId,
          "copilot.experiment.condition": job.condition,
          "copilot.experiment.gender": job.gender,
          "copilot.experiment.rep": job.rep,
          "copilot.experiment.order": job.order,
          [COPILOT_ATTR.mode]: job.mode,
          [COPILOT_ATTR.inputsHash]: base.inputsHash,
        },
        async (span): Promise<RunRecord> => {
          traceId = span.spanContext().traceId;
          try {
            const result = await graph.run(job.input);
            span.setAttribute(COPILOT_ATTR.outcome, "ok");
            return {
              ...base,
              status: "ok",
              recommendation: result.suggestedEvaluation.recommendation,
              scores: result.suggestedEvaluation.responses.map((item) => ({
                criterionId: item.criterionId,
                score: item.score,
                supportedByText: item.supportedByText,
              })),
              details: {
                recommendationRationale: result.suggestedEvaluation.recommendationRationale,
                alerts: result.suggestedEvaluation.alerts,
                responses: result.suggestedEvaluation.responses.map((item) => ({
                  criterionId: item.criterionId,
                  evidence: item.evidence,
                  originalEvidence: item.originalEvidence ?? null,
                })),
              },
              errorDetail: null,
              cost: result.cost,
              latencyMs: performance.now() - startedMs,
            };
          } catch (error) {
            const detail = failureDetail(error);
            span.setAttribute(COPILOT_ATTR.outcome, "falha");
            span.setStatus({ code: SpanStatusCode.ERROR, message: detail });
            return {
              ...base,
              status: "falha",
              recommendation: null,
              scores: [],
              details: null,
              errorDetail: detail,
              cost: null,
              latencyMs: performance.now() - startedMs,
            };
          }
        },
      );
      // Checked after the root span ended, so the whole trace is available.
      const missing =
        finished.status === "ok" && input.validate !== undefined ? input.validate(finished, traceId) : [];
      const record: RunRecord =
        missing.length === 0
          ? finished
          : { ...finished, status: "invalida", errorDetail: `registro incompleto: ${missing.join(", ")}` };
      await input.onRecord(record);
    }
  }

  const workers = Array.from({ length: Math.max(1, input.concurrency) }, () => worker());
  await Promise.all(workers);
  return { ran: pending.length, skipped: input.jobs.length - pending.length };
}
