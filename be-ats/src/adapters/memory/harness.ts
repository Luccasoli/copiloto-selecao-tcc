import { randomUUID } from "node:crypto";

import {
  hashToken,
  type ProvisionActorInput,
} from "../../application/actor-credentials.js";
import { createCapturingAccessChallengeDelivery } from "../../application/candidate-access/access-challenge-delivery.js";
import { createAtsApplication } from "../../application/create-ats-application.js";
import type { AtsApplication } from "../../application/ats-application.js";
import type { Actor } from "../../domain/actors/actor.js";
import type { Job } from "../../domain/jobs/job.js";
import type { TransactionManager } from "../../application/persistence/unit-of-work.js";
import { createMemoryApplicationQueries } from "./application-list.js";
import { createMemoryAuditQueries } from "./audit-list.js";
import { createMemoryCandidateQueries } from "./candidate-list.js";
import { createMemoryJobQueries } from "./job-list.js";
import { createMemoryJobTemplateQueries } from "./job-template-list.js";
import {
  createEmptyMemoryState,
  createMemoryTransactionManager,
  type MemoryState,
} from "./transaction-manager.js";

export type { ProvisionActorInput };

export interface MemoryAtsHarnessOptions {
  createId?: () => string;
  now?: () => Date;
  createAccessToken?: () => string;
}

export interface MemoryAtsHarness {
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

export function createMemoryAtsHarness(
  options: MemoryAtsHarnessOptions = {},
): MemoryAtsHarness {
  const actorsById = new Map<string, Actor>();
  const actorIdByTokenHash = new Map<string, string>();
  const state: MemoryState = createEmptyMemoryState();
  const transactions = createMemoryTransactionManager(state, actorsById, {
    ...(options.now === undefined ? {} : { now: options.now }),
  });
  const accessChallengeDelivery = createCapturingAccessChallengeDelivery();

  const application = createAtsApplication({
    jobs: createMemoryJobQueries(state),
    jobTemplates: createMemoryJobTemplateQueries(state),
    candidates: createMemoryCandidateQueries(state),
    applications: createMemoryApplicationQueries(state),
    audit: createMemoryAuditQueries(state, actorsById),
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
    provisionActor(input) {
      const actor: Actor = {
        id: input.id ?? randomUUID(),
        type: input.type,
        displayName: input.displayName,
        active: input.active,
        allowedOperations:
          input.type === "automation" ? (input.allowedOperations ?? []) : [],
      };

      actorsById.set(actor.id, actor);
      actorIdByTokenHash.set(hashToken(input.token), actor.id);
      return Promise.resolve(actor);
    },
    authenticate(token) {
      const actorId = actorIdByTokenHash.get(hashToken(token));
      if (actorId === undefined) {
        return Promise.resolve(null);
      }

      const actor = actorsById.get(actorId);
      if (actor === undefined || !actor.active) {
        return Promise.resolve(null);
      }

      return Promise.resolve(actor);
    },
    findActorById(id) {
      return Promise.resolve(actorsById.get(id) ?? null);
    },
    captureLastAccessChallenge() {
      return accessChallengeDelivery.captureLast();
    },
    recordAuditOperation(operationId, occurredAt = new Date()) {
      state.auditEntries.set(operationId, {
        operationId,
        operationName: "seed",
        operationVersion: 1,
        actorId: "00000000-0000-4000-8000-000000000000",
        delegatedRecruiterId: null,
        correlationId: "00000000-0000-4000-8000-000000000001",
        causationId: null,
        occurredAt,
        result: "succeeded",
        rejectionCode: null,
        resources: [],
        payload: {},
      });
      return Promise.resolve();
    },
    auditOperationExists(operationId) {
      return Promise.resolve(state.auditEntries.has(operationId));
    },
    countAuditEntries() {
      return Promise.resolve(state.auditEntries.size);
    },
    renameActor(actorId, displayName) {
      const actor = actorsById.get(actorId);
      if (actor === undefined) {
        return Promise.reject(new Error(`Actor not found: ${actorId}`));
      }
      actorsById.set(actorId, { ...actor, displayName });
      return Promise.resolve();
    },
    deactivateActor(actorId) {
      const actor = actorsById.get(actorId);
      if (actor === undefined) {
        return Promise.reject(new Error(`Actor not found: ${actorId}`));
      }
      actorsById.set(actorId, { ...actor, active: false });
      return Promise.resolve();
    },
    findAuditEntry(operationId) {
      const entry = state.auditEntries.get(operationId);
      if (entry === undefined) {
        return Promise.resolve(null);
      }

      return Promise.resolve({
        operationName: entry.operationName,
        result: entry.result,
        actorId: entry.actorId,
        delegatedRecruiterId: entry.delegatedRecruiterId,
        correlationId: entry.correlationId,
        causationId: entry.causationId,
        resourceIds: entry.resources.map((resource) => resource.resourceId),
      });
    },
    findAuditPayload(operationId) {
      const entry = state.auditEntries.get(operationId);
      if (entry === undefined) {
        return Promise.resolve(null);
      }
      return Promise.resolve(entry.payload);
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
    freezeJobConfiguration(jobId, frozenAt) {
      const job = state.jobs.get(jobId);
      if (job === undefined) {
        return Promise.reject(new Error(`Job not found: ${jobId}`));
      }
      state.jobs.set(jobId, {
        ...job,
        configurationFrozenAt: frozenAt,
        stages: job.stages.map((stage) => ({ ...stage })),
        criteria: job.criteria.map((criterion) => ({ ...criterion })),
        screeningQuestions: job.screeningQuestions.map((question) => ({
          ...question,
        })),
      });
      return Promise.resolve();
    },
    async saveJob(job) {
      await transactions.run(async (uow) => {
        await uow.jobs.save(job);
      });
    },
    seedEvaluation(input) {
      const application = state.applications.get(input.applicationId);
      if (application === undefined) {
        return Promise.reject(
          new Error(`Application not found: ${input.applicationId}`),
        );
      }
      state.evaluations.set(input.evaluationId, {
        id: input.evaluationId,
        applicationId: input.applicationId,
        stageId: application.currentStageId,
        actorId: input.actorId,
        recommendation: "yes",
        responses: [],
        supersedesEvaluationId: null,
        recordedAt: new Date("2026-07-18T12:00:00.000Z"),
      });
      return Promise.resolve();
    },
    setApplicationStatus(applicationId, status) {
      const application = state.applications.get(applicationId);
      if (application === undefined) {
        return Promise.reject(
          new Error(`Application not found: ${applicationId}`),
        );
      }
      state.applications.set(applicationId, { ...application, status });
      return Promise.resolve();
    },
    countStageTransitions(applicationId) {
      let count = 0;
      for (const entry of state.stageTransitions.values()) {
        if (entry.transition.applicationId === applicationId) {
          count += 1;
        }
      }
      return Promise.resolve(count);
    },
    countApplicationDecisions(applicationId) {
      let count = 0;
      for (const decision of state.applicationDecisions.values()) {
        if (decision.applicationId === applicationId) {
          count += 1;
        }
      }
      return Promise.resolve(count);
    },
    countEvaluations(applicationId) {
      let count = 0;
      for (const evaluation of state.evaluations.values()) {
        if (evaluation.applicationId === applicationId) {
          count += 1;
        }
      }
      return Promise.resolve(count);
    },
    countInterviews(applicationId) {
      let count = 0;
      for (const interview of state.interviews.values()) {
        if (interview.applicationId === applicationId) {
          count += 1;
        }
      }
      return Promise.resolve(count);
    },
    countApplicationNotes(applicationId) {
      let count = 0;
      for (const note of state.applicationNotes.values()) {
        if (note.applicationId === applicationId) {
          count += 1;
        }
      }
      return Promise.resolve(count);
    },
  };
}

export { hashToken };
