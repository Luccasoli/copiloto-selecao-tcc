import type { FastifyInstance } from "fastify";

import { buildHttpServer } from "../adapters/http/server.js";
import {
  buildPinoLoggerOptions,
  toFastifyLoggerOptions,
} from "../adapters/http/logging.js";
import {
  auditOperationExists,
  authenticateActorByToken,
  findActorById,
} from "../adapters/postgres/actor-directory.js";
import { createPostgresApplicationQueries } from "../adapters/postgres/application-list.js";
import { createPostgresAuditQueries } from "../adapters/postgres/audit-list.js";
import { createPostgresCandidateQueries } from "../adapters/postgres/candidate-list.js";
import { createPostgresDatabase } from "../adapters/postgres/database.js";
import { createPostgresJobQueries } from "../adapters/postgres/job-list.js";
import { createPostgresJobTemplateQueries } from "../adapters/postgres/job-template-list.js";
import { PostgresReadinessProbe } from "../adapters/postgres/readiness.js";
import { createPostgresTransactionManager } from "../adapters/postgres/transaction-manager.js";
import { createCapturingAndLoggingAccessChallengeDelivery } from "../application/candidate-access/access-challenge-delivery.js";
import { createAtsApplication } from "../application/create-ats-application.js";
import { SEED_PORTAL } from "../demo/seed-constants.js";
import { loadRuntimeConfig } from "./config.js";

async function start(): Promise<void> {
  const config = loadRuntimeConfig(process.env);
  const database = createPostgresDatabase(config.databaseUrl);
  const accessChallengeDelivery = createCapturingAndLoggingAccessChallengeDelivery();
  const application = createAtsApplication({
    jobs: createPostgresJobQueries(database),
    jobTemplates: createPostgresJobTemplateQueries(database),
    candidates: createPostgresCandidateQueries(database),
    applications: createPostgresApplicationQueries(database),
    audit: createPostgresAuditQueries(database),
    transactions: createPostgresTransactionManager(database),
    accessChallengeDelivery,
  });
  const server = buildHttpServer({
    readiness: new PostgresReadinessProbe(database),
    application,
    authenticate: (token) => authenticateActorByToken(database, token),
    findActorById: (id) => findActorById(database, id),
    auditOperationExists: (operationId) =>
      auditOperationExists(database, operationId),
    resolvePortalActor: () => findActorById(database, SEED_PORTAL.id),
    captureLastAccessChallenge: () => accessChallengeDelivery.captureLast(),
    logger: toFastifyLoggerOptions(buildPinoLoggerOptions()),
  });

  server.addHook("onClose", async () => {
    await database.destroy();
  });

  try {
    await server.listen({ host: config.host, port: config.port });
  } catch (error) {
    await database.destroy();
    throw error;
  }

  installShutdownHandlers(server, config.shutdownGraceMs);
}

function installShutdownHandlers(
  server: FastifyInstance,
  gracePeriodMs: number,
): void {
  let shuttingDown = false;

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    server.log.info({ signal }, "Graceful shutdown started");

    const deadline = setTimeout(() => {
      server.log.error("Graceful shutdown deadline exceeded");
      process.exit(1);
    }, gracePeriodMs);

    try {
      await server.close();
      clearTimeout(deadline);
      server.log.info("Graceful shutdown completed");
    } catch (error) {
      clearTimeout(deadline);
      server.log.error({ error }, "Graceful shutdown failed");
      process.exitCode = 1;
    }
  };

  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
}

start().catch((error: unknown) => {
  console.error("Backend startup failed", error);
  process.exitCode = 1;
});
