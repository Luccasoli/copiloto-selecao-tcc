import { randomUUID } from "node:crypto";

import { createAtsApplication } from "../../application/create-ats-application.js";
import type { AtsApplication } from "../../application/ats-application.js";
import type { ProvisionActorInput } from "../../application/actor-credentials.js";
import { hashToken } from "../../application/actor-credentials.js";
import { createCapturingAccessChallengeDelivery } from "../../application/candidate-access/access-challenge-delivery.js";
import type { TransactionManager } from "../../application/persistence/unit-of-work.js";
import type { Actor } from "../../domain/actors/actor.js";
import type { Job } from "../../domain/jobs/job.js";
import {
  auditOperationExists as postgresAuditOperationExists,
  authenticateActorByToken,
  findActorById as postgresFindActorById,
} from "./actor-directory.js";
import type { AtsDatabase } from "./database.js";
import { createPostgresApplicationQueries } from "./application-list.js";
import { createPostgresAuditQueries } from "./audit-list.js";
import { createPostgresCandidateQueries } from "./candidate-list.js";
import { createPostgresJobQueries } from "./job-list.js";
import { createPostgresJobTemplateQueries } from "./job-template-list.js";
import { createPostgresTransactionManager } from "./transaction-manager.js";

export interface PostgresAtsHarnessOptions {
  createId?: () => string;
  now?: () => Date;
  createAccessToken?: () => string;
}

export interface PostgresAtsHarness {
  application: AtsApplication;
  transactions: TransactionManager;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  authenticate(token: string): Promise<Actor | null>;
  findActorById(id: string): Promise<Actor | null>;
  captureLastAccessChallenge(): {
    email: string;
    token: string;
    expiresAt: Date;
  } | null;
  recordAuditOperation(operationId: string, occurredAt?: Date): Promise<void>;
  auditOperationExists(operationId: string): Promise<boolean>;
  countAuditEntries(): Promise<number>;
  renameActor(actorId: string, displayName: string): Promise<void>;
  deactivateActor(actorId: string): Promise<void>;
  findAuditEntry(operationId: string): Promise<{
    operationName: string;
    result: "succeeded" | "rejected";
    actorId: string;
    delegatedRecruiterId: string | null;
    correlationId: string;
    causationId: string | null;
    resourceIds: string[];
  } | null>;
  findAuditPayload(operationId: string): Promise<unknown>;
  withIdempotencyLockHeld(
    input: { actorId: string; key: string; fingerprint: string },
    during: () => Promise<void>,
  ): Promise<void>;
  freezeJobConfiguration(jobId: string, frozenAt: Date): Promise<void>;
  saveJob(job: Job): Promise<void>;
  seedEvaluation(input: {
    evaluationId: string;
    applicationId: string;
    actorId: string;
  }): Promise<void>;
  setApplicationStatus(
    applicationId: string,
    status: "active" | "hired" | "rejected" | "withdrawn",
  ): Promise<void>;
  countStageTransitions(applicationId: string): Promise<number>;
  countApplicationDecisions(applicationId: string): Promise<number>;
  countEvaluations(applicationId: string): Promise<number>;
  countInterviews(applicationId: string): Promise<number>;
  countApplicationNotes(applicationId: string): Promise<number>;
}

class ProbeRollbackError extends Error {
  constructor() {
    super("probe rollback");
    this.name = "ProbeRollbackError";
  }
}

export function createPostgresAtsHarness(
  database: AtsDatabase,
  options: PostgresAtsHarnessOptions = {},
): PostgresAtsHarness {
  const transactions = createPostgresTransactionManager(database, {
    ...(options.now === undefined ? {} : { now: options.now }),
  });
  const accessChallengeDelivery = createCapturingAccessChallengeDelivery();
  const application = createAtsApplication({
    jobs: createPostgresJobQueries(database),
    jobTemplates: createPostgresJobTemplateQueries(database),
    candidates: createPostgresCandidateQueries(database),
    applications: createPostgresApplicationQueries(database),
    audit: createPostgresAuditQueries(database),
    transactions,
    ...(options.createId === undefined ? {} : { createId: options.createId }),
    ...(options.now === undefined ? {} : { now: options.now }),
    ...(options.createAccessToken === undefined
      ? {}
      : { createAccessToken: options.createAccessToken }),
    accessChallengeDelivery,
  });

  return {
    application,
    transactions,
    async provisionActor(input) {
      const actor: Actor = {
        id: input.id ?? randomUUID(),
        type: input.type,
        displayName: input.displayName,
        active: input.active,
        allowedOperations:
          input.type === "automation" ? (input.allowedOperations ?? []) : [],
      };

      await database
        .insertInto("actors")
        .values({
          id: actor.id,
          type: actor.type,
          display_name: actor.displayName,
          active: actor.active,
          created_at: new Date(),
        })
        .execute();

      await database
        .insertInto("actor_token_hashes")
        .values({
          token_hash: hashToken(input.token),
          actor_id: actor.id,
        })
        .execute();

      if (actor.allowedOperations.length > 0) {
        await database
          .insertInto("automation_allowed_operations")
          .values(
            actor.allowedOperations.map((operation_name) => ({
              actor_id: actor.id,
              operation_name,
            })),
          )
          .execute();
      }

      return actor;
    },
    authenticate: (token) => authenticateActorByToken(database, token),
    findActorById: (id) => postgresFindActorById(database, id),
    captureLastAccessChallenge() {
      return accessChallengeDelivery.captureLast();
    },
    async recordAuditOperation(operationId, occurredAt = new Date()) {
      let actorId = (
        await database.selectFrom("actors").select("id").executeTakeFirst()
      )?.id;

      if (actorId === undefined) {
        actorId = randomUUID();
        await database
          .insertInto("actors")
          .values({
            id: actorId,
            type: "recruiter",
            display_name: "Seed Actor",
            active: true,
            created_at: occurredAt,
          })
          .execute();
      }

      await database
        .insertInto("audit_entries")
        .values({
          operation_id: operationId,
          occurred_at: occurredAt,
          operation_name: "seed",
          operation_version: 1,
          actor_id: actorId,
          delegated_recruiter_id: null,
          correlation_id: randomUUID(),
          causation_id: null,
          result: "succeeded",
          rejection_code: null,
          payload: {},
        })
        .execute();
    },
    auditOperationExists: (operationId) =>
      postgresAuditOperationExists(database, operationId),
    async countAuditEntries() {
      const row = await database
        .selectFrom("audit_entries")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .executeTakeFirstOrThrow();
      return Number(row.count);
    },
    async renameActor(actorId, displayName) {
      const result = await database
        .updateTable("actors")
        .set({ display_name: displayName })
        .where("id", "=", actorId)
        .executeTakeFirst();
      if (Number(result.numUpdatedRows) === 0) {
        throw new Error(`Actor not found: ${actorId}`);
      }
    },
    async deactivateActor(actorId) {
      const result = await database
        .updateTable("actors")
        .set({ active: false })
        .where("id", "=", actorId)
        .executeTakeFirst();
      if (Number(result.numUpdatedRows) === 0) {
        throw new Error(`Actor not found: ${actorId}`);
      }
    },
    async findAuditEntry(operationId) {
      const entry = await database
        .selectFrom("audit_entries")
        .select([
          "operation_name",
          "result",
          "actor_id",
          "delegated_recruiter_id",
          "correlation_id",
          "causation_id",
        ])
        .where("operation_id", "=", operationId)
        .executeTakeFirst();

      if (entry === undefined) {
        return null;
      }

      const resources = await database
        .selectFrom("audit_entry_resources")
        .select("resource_id")
        .where("operation_id", "=", operationId)
        .execute();

      return {
        operationName: entry.operation_name,
        result: entry.result,
        actorId: entry.actor_id,
        delegatedRecruiterId: entry.delegated_recruiter_id,
        correlationId: entry.correlation_id,
        causationId: entry.causation_id,
        resourceIds: resources.map((resource) => resource.resource_id),
      };
    },
    async findAuditPayload(operationId) {
      const entry = await database
        .selectFrom("audit_entries")
        .select("payload")
        .where("operation_id", "=", operationId)
        .executeTakeFirst();
      if (entry === undefined) {
        return null;
      }
      return entry.payload;
    },
    async withIdempotencyLockHeld(input, during) {
      try {
        await transactions.run(async (uow) => {
          const begin = await uow.idempotency.begin(input);
          if (begin.kind !== "acquired") {
            throw new Error(`expected acquired lock, got ${begin.kind}`);
          }
          await during();
          throw new ProbeRollbackError();
        });
      } catch (error) {
        if (!(error instanceof ProbeRollbackError)) {
          throw error;
        }
      }
    },
    async freezeJobConfiguration(jobId, frozenAt) {
      const updated = await database
        .updateTable("jobs")
        .set({ configuration_frozen_at: frozenAt })
        .where("id", "=", jobId)
        .executeTakeFirst();
      if (Number(updated.numUpdatedRows) === 0) {
        throw new Error(`Job not found: ${jobId}`);
      }
    },
    async saveJob(job) {
      await transactions.run(async (uow) => {
        await uow.jobs.save(job);
      });
    },
    async seedEvaluation(input) {
      const application = await database
        .selectFrom("applications")
        .selectAll()
        .where("id", "=", input.applicationId)
        .executeTakeFirst();
      if (application === undefined) {
        throw new Error(`Application not found: ${input.applicationId}`);
      }

      await database
        .insertInto("evaluations")
        .values({
          id: input.evaluationId,
          application_id: input.applicationId,
          job_id: application.job_id,
          stage_id: application.current_stage_id,
          actor_id: input.actorId,
          recommendation: "yes",
          supersedes_evaluation_id: null,
          recorded_at: new Date("2026-07-18T12:00:00.000Z"),
        })
        .execute();
    },
    async setApplicationStatus(applicationId, status) {
      const updated = await database
        .updateTable("applications")
        .set({ status })
        .where("id", "=", applicationId)
        .executeTakeFirst();
      if (Number(updated.numUpdatedRows) === 0) {
        throw new Error(`Application not found: ${applicationId}`);
      }
    },
    async countStageTransitions(applicationId) {
      const row = await database
        .selectFrom("stage_transitions")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("application_id", "=", applicationId)
        .executeTakeFirstOrThrow();
      return Number(row.count);
    },
    async countApplicationDecisions(applicationId) {
      const row = await database
        .selectFrom("application_decisions")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("application_id", "=", applicationId)
        .executeTakeFirstOrThrow();
      return Number(row.count);
    },
    async countEvaluations(applicationId) {
      const row = await database
        .selectFrom("evaluations")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("application_id", "=", applicationId)
        .executeTakeFirstOrThrow();
      return Number(row.count);
    },
    async countInterviews(applicationId) {
      const row = await database
        .selectFrom("interview_records")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("application_id", "=", applicationId)
        .executeTakeFirstOrThrow();
      return Number(row.count);
    },
    async countApplicationNotes(applicationId) {
      const row = await database
        .selectFrom("application_notes")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("application_id", "=", applicationId)
        .executeTakeFirstOrThrow();
      return Number(row.count);
    },
  };
}
