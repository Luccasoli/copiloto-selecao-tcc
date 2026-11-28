import { pathToFileURL } from "node:url";

import { Pool } from "pg";

import { createAtsSelectionMcp } from "../ats-mcp-adapter.js";
import { createAtsEvaluationWriter } from "../ats-evaluation-writer.js";
import { loadSelectionRuntimeConfig } from "../config.js";
import {
  createEvaluationGraph,
  createEvaluationGraphPlaceholder,
  type EvaluationGraph,
} from "../graph/evaluation-graph.js";
import { createAuditGraph, type AuditGraph } from "../graph/audit-graph.js";
import { createOpenAiEvaluationGraphLlm } from "../graph/openai-evaluation-llm.js";
import {
  createMemoryAuditStore,
  createPostgresAuditStore,
  migrateAuditSchema,
} from "../audits/store.js";
import type { AuditStore } from "../audits/types.js";
import {
  createMemoryInsightStore,
  createPostgresInsightStore,
  migrateInsightSchema,
} from "../insights/store.js";
import type { InsightStore } from "../insights/types.js";
import { createLlmIntentClassifier, createSimpleLlmResponder } from "../llm/simple-completion.js";
import { createSelectionHttpApp } from "../http-app.js";
import { startTelemetry } from "../telemetry/telemetry.js";
import type { AtsSelectionMcp } from "../ats-mcp-adapter.js";
import type { SelectionRuntimeConfig } from "../config.js";
import type { FastifyInstance } from "fastify";

export type SelectionRuntime = {
  app: FastifyInstance;
  config: SelectionRuntimeConfig;
  mcp: AtsSelectionMcp;
  insights: InsightStore;
  graph: EvaluationGraph | { readonly ready: false };
  audits: AuditStore;
  auditGraph: AuditGraph | null;
};

async function createStores(
  config: SelectionRuntimeConfig,
): Promise<{ insights: InsightStore; audits: AuditStore }> {
  if (config.databaseUrl === null) {
    return { insights: createMemoryInsightStore(), audits: createMemoryAuditStore() };
  }
  const pool = new Pool({ connectionString: config.databaseUrl });
  await migrateInsightSchema(pool);
  await migrateAuditSchema(pool);
  return { insights: createPostgresInsightStore(pool), audits: createPostgresAuditStore(pool) };
}

export async function buildSelectionServer(
  env: NodeJS.ProcessEnv = process.env,
): Promise<SelectionRuntime> {
  const config = loadSelectionRuntimeConfig(env);
  // Before any graph runs; a no-op without OTLP endpoint (ticket 33).
  const telemetry = startTelemetry(config.telemetry);
  const mcp = await createAtsSelectionMcp({
    mcpUrl: config.atsMcpUrl,
    automationBearer: config.automationBearer,
    probeDelegatedRecruiterId: config.probeDelegatedRecruiterId,
  });

  const { insights, audits } = await createStores(config);
  // Audits left running by a previous process cannot resume (ticket 30).
  await audits.failStale("Interrompida: o serviço reiniciou durante a auditoria.");
  // A Confirm cut between claim and mark leaves `confirmando` forever.
  // Back to `pronto`: the idempotency key makes a reconfirmation return the
  // evaluation the ATS may already have written.
  await insights.releaseStaleConfirmClaims();
  const graphLlm = createOpenAiEvaluationGraphLlm(config.llm);
  const graph =
    graphLlm !== null
      ? createEvaluationGraph({ llm: graphLlm })
      : createEvaluationGraphPlaceholder();
  const auditGraph =
    graphLlm !== null && graph.ready
      ? createAuditGraph({
          originalGraph: createEvaluationGraph({ llm: graphLlm, mode: "original" }),
          blindGraph: graph,
        })
      : null;

  const llm = createSimpleLlmResponder(config.llm);
  const intentClassifier = createLlmIntentClassifier(config.llm);

  const evaluationWriter = createAtsEvaluationWriter({ client: mcp.client });

  const app = createSelectionHttpApp({
    readers: mcp.readers,
    probeDelegatedRecruiterId: config.probeDelegatedRecruiterId,
    probeJobId: config.probeJobId,
    debugProbeEnabled: config.debugProbeEnabled,
    jobApplicationListLimit: config.jobApplicationListLimit,
    llm,
    intentClassifier,
    insights,
    graph: graph.ready ? graph : null,
    evaluationWriter,
    audits,
    auditGraph,
  });
  app.addHook("onClose", () => telemetry.shutdown());

  return { app, config, mcp, insights, graph, audits, auditGraph };
}

async function main() {
  const { app, config } = await buildSelectionServer();
  // Close (and flush pending traces) on container stop / watch restart.
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => {
      void app.close().finally(() => process.exit(0));
    });
  }
  await app.listen({ host: config.host, port: config.port });
  console.log(
    `selection-copilot listening on http://${config.host}:${config.port}`,
  );
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
