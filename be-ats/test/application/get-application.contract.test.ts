import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isApplicationDetailRepresentation,
  isApplicationNoteRepresentation,
  isApplicationRepresentation,
  isApplicationStatusChangeRepresentation,
  isEvaluationRepresentation,
  isInterviewRepresentation,
  isJobRepresentation,
  isMoveApplicationRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type {
  ApplicationDetailRepresentation,
  ApplicationNoteRepresentation,
  ApplicationRepresentation,
  ApplicationStatusChangeRepresentation,
  EvaluationRepresentation,
  InterviewRepresentation,
  JobRepresentation,
  MoveApplicationRepresentation,
} from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";
import { screeningAnswersForQuestions } from "../support/screening-answers.js";

interface DetailHarness {
  application: AtsApplication;
  transactions: TransactionManager;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  countAuditEntries(): Promise<number>;
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function fingerprintFor(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

function asJob(value: unknown): JobRepresentation {
  if (!isJobRepresentation(value as JobRepresentation)) {
    throw new Error("expected JobRepresentation");
  }
  return value as JobRepresentation;
}

function asApplication(value: unknown): ApplicationRepresentation {
  if (!isApplicationRepresentation(value as ApplicationRepresentation)) {
    throw new Error("expected ApplicationRepresentation");
  }
  return value as ApplicationRepresentation;
}

function asMove(value: unknown): MoveApplicationRepresentation {
  if (!isMoveApplicationRepresentation(value as MoveApplicationRepresentation)) {
    throw new Error("expected MoveApplicationRepresentation");
  }
  return value as MoveApplicationRepresentation;
}

function asEvaluation(value: unknown): EvaluationRepresentation {
  if (!isEvaluationRepresentation(value as EvaluationRepresentation)) {
    throw new Error("expected EvaluationRepresentation");
  }
  return value as EvaluationRepresentation;
}

function asInterview(value: unknown): InterviewRepresentation {
  if (!isInterviewRepresentation(value as InterviewRepresentation)) {
    throw new Error("expected InterviewRepresentation");
  }
  return value as InterviewRepresentation;
}

function asNote(value: unknown): ApplicationNoteRepresentation {
  if (!isApplicationNoteRepresentation(value as ApplicationNoteRepresentation)) {
    throw new Error("expected ApplicationNoteRepresentation");
  }
  return value as ApplicationNoteRepresentation;
}

function asStatusChange(value: unknown): ApplicationStatusChangeRepresentation {
  if (
    !isApplicationStatusChangeRepresentation(
      value as ApplicationStatusChangeRepresentation,
    )
  ) {
    throw new Error("expected ApplicationStatusChangeRepresentation");
  }
  return value as ApplicationStatusChangeRepresentation;
}

function asDetail(value: unknown): ApplicationDetailRepresentation {
  if (!isApplicationDetailRepresentation(value)) {
    throw new Error("expected ApplicationDetailRepresentation");
  }
  return value;
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: DetailHarness;
      cleanup: () => Promise<void>;
    }> =>
      Promise.resolve({
        harness: createMemoryAtsHarness(options ?? {}),
        cleanup: () => Promise.resolve(),
      }),
  },
  {
    name: "postgres",
    create: async (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: DetailHarness;
      cleanup: () => Promise<void>;
    }> => {
      if (testDatabaseUrl === undefined) {
        throw new Error("TEST_DATABASE_URL is required for postgres suite");
      }

      const isolated = await createIsolatedPostgres(testDatabaseUrl);
      return {
        harness: createPostgresAtsHarness(isolated.database, options ?? {}),
        cleanup: () => isolated.cleanup(),
      };
    },
  },
])("getApplication query on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("returns composite detail with deterministic history and creates no audit", async () => {
    let clock = new Date("2026-07-18T10:00:00.000Z");
    const { harness, cleanup } = await create({
      now: () => clock,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      async function execute(command: Parameters<AtsApplication["execute"]>[0]) {
        const result = await harness.application.execute(command, {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor(command),
          },
        });
        if (result.outcome !== "succeeded") {
          throw new Error(
            `expected success for ${command.type}, got ${JSON.stringify(result)}`,
          );
        }
        return result.value;
      }

      clock = new Date("2026-07-18T10:00:00.000Z");
      const draft = asJob(
        await execute({
          type: "createJob",
          title: "Backend Engineer",
        }),
      );
      const withRubric = asJob(
        await execute({
          type: "reconfigureEvaluationRubric",
          jobId: draft.id,
          expectedVersion: draft.version,
          stages: draft.hiringProcess.stages.map((stage) => ({
            stageId: stage.id,
            criteria: [
              {
                name: `Criterion for ${stage.name}`,
                description: `Evaluate ${stage.name}`,
              },
            ],
          })),
        }),
      );
      await completeStoredDraftJob({
        transactions: harness.transactions,
        jobId: withRubric.id,
      });
      const job = asJob(
        await execute({
          type: "openJob",
          jobId: withRubric.id,
          expectedVersion: withRubric.version,
        }),
      );
      const candidate = await execute({
        type: "createCandidate",
        name: "Grace Hopper",
        email: "grace@example.com",
      });

      const screening = job.hiringProcess.stages[0];
      const interviewStage = job.hiringProcess.stages[1];
      const interviewRubric = job.evaluationRubric.stages.find(
        (stage) => stage.stageId === interviewStage?.id,
      );
      const interviewCriterion = interviewRubric?.criteria[0];
      if (
        screening === undefined ||
        interviewStage === undefined ||
        interviewCriterion === undefined
      ) {
        throw new Error("expected stages and criteria");
      }

      clock = new Date("2026-07-18T11:00:00.000Z");
      const application = asApplication(
        await execute({
          type: "createApplication",
          candidateId: candidate.id,
          jobId: job.id,
          resumeSnapshot: "Grace resume text",
          screeningAnswers: screeningAnswersForQuestions(job.screeningQuestions),
        }),
      );

      clock = new Date("2026-07-18T12:00:00.000Z");
      const moved = asMove(
        await execute({
          type: "moveApplication",
          applicationId: application.id,
          expectedVersion: 1,
          stageId: interviewStage.id,
          justification: "Passed screening",
        }),
      );

      clock = new Date("2026-07-18T13:00:00.000Z");
      const evaluation = asEvaluation(
        await execute({
          type: "submitEvaluation",
          applicationId: application.id,
          expectedVersion: 2,
          recommendation: "yes",
          responses: [
            {
              criterionId: interviewCriterion.id,
              score: 4,
              evidence: "Strong systems thinking",
            },
          ],
        }),
      );

      clock = new Date("2026-07-18T14:00:00.000Z");
      const correction = asEvaluation(
        await execute({
          type: "submitEvaluation",
          applicationId: application.id,
          expectedVersion: 2,
          recommendation: "strong_yes",
          responses: [
            {
              criterionId: interviewCriterion.id,
              score: 5,
              evidence: "Corrected: exceptional",
            },
          ],
          supersedesEvaluationId: evaluation.id,
        }),
      );

      clock = new Date("2026-07-18T15:00:00.000Z");
      const interview = asInterview(
        await execute({
          type: "recordInterview",
          applicationId: application.id,
          expectedVersion: 2,
          stageId: interviewStage.id,
          summary: "Panel interview notes",
          occurredAt: "2026-07-18T14:30:00.000Z",
          participants: [
            { name: "Grace Hopper", role: "candidate" },
            {
              name: "Ada Recruiter",
              role: "interviewer",
              actorId: recruiter.id,
            },
          ],
        }),
      );

      clock = new Date("2026-07-18T16:00:00.000Z");
      const note = asNote(
        await execute({
          type: "addApplicationNote",
          applicationId: application.id,
          expectedVersion: 2,
          text: "Candidate relocating next month",
          stageId: interviewStage.id,
        }),
      );

      clock = new Date("2026-07-18T17:00:00.000Z");
      const hired = asStatusChange(
        await execute({
          type: "hireApplication",
          applicationId: application.id,
          expectedVersion: 2,
          justification: "Offer accepted",
          citedEvaluationIds: [correction.id],
        }),
      );

      const auditsBefore = await harness.countAuditEntries();

      const detailResult = await harness.application.query(
        { type: "getApplication", applicationId: application.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(detailResult.outcome).toBe("succeeded");
      if (detailResult.outcome !== "succeeded") {
        throw new Error("expected getApplication success");
      }
      const detail = asDetail(detailResult.value);

      expect(detail).toMatchObject({
        id: application.id,
        candidateId: candidate.id,
        jobId: job.id,
        resumeSnapshot: "Grace resume text",
        status: "hired",
        currentStageId: interviewStage.id,
        version: 3,
        createdAt: "2026-07-18T11:00:00.000Z",
        updatedAt: "2026-07-18T17:00:00.000Z",
      });
      expect(detail.candidate).toMatchObject({
        id: candidate.id,
        name: "Grace Hopper",
        email: "grace@example.com",
      });
      expect(detail.job).toMatchObject({
        id: job.id,
        title: "Backend Engineer",
      });
      expect(detail.job.hiringProcess.stages).toHaveLength(3);
      expect(detail.job.evaluationRubric.stages.length).toBeGreaterThan(0);

      expect(detail.stageTransitions).toEqual([
        {
          id: moved.stageTransition.id,
          applicationId: application.id,
          fromStageId: screening.id,
          toStageId: interviewStage.id,
          actorId: recruiter.id,
          occurredAt: "2026-07-18T12:00:00.000Z",
        },
      ]);

      expect(detail.decisions).toEqual([
        {
          id: moved.decision.id,
          applicationId: application.id,
          kind: "stage_move",
          justification: "Passed screening",
          actorId: recruiter.id,
          occurredAt: "2026-07-18T12:00:00.000Z",
          citedEvaluationIds: [],
          stageTransitionId: moved.stageTransition.id,
        },
        {
          id: hired.decision.id,
          applicationId: application.id,
          kind: "hire",
          justification: "Offer accepted",
          actorId: recruiter.id,
          occurredAt: "2026-07-18T17:00:00.000Z",
          citedEvaluationIds: [correction.id],
          stageTransitionId: null,
        },
      ]);

      expect(detail.evaluations).toEqual([
        {
          id: evaluation.id,
          applicationId: application.id,
          stageId: interviewStage.id,
          actorId: recruiter.id,
          recommendation: "yes",
          responses: [
            {
              criterionId: interviewCriterion.id,
              score: 4,
              evidence: "Strong systems thinking",
            },
          ],
          supersedesEvaluationId: null,
          recordedAt: "2026-07-18T13:00:00.000Z",
        },
        {
          id: correction.id,
          applicationId: application.id,
          stageId: interviewStage.id,
          actorId: recruiter.id,
          recommendation: "strong_yes",
          responses: [
            {
              criterionId: interviewCriterion.id,
              score: 5,
              evidence: "Corrected: exceptional",
            },
          ],
          supersedesEvaluationId: evaluation.id,
          recordedAt: "2026-07-18T14:00:00.000Z",
        },
      ]);

      expect(detail.interviews).toEqual([
        {
          id: interview.id,
          applicationId: application.id,
          stageId: interviewStage.id,
          actorId: recruiter.id,
          summary: "Panel interview notes",
          occurredAt: "2026-07-18T14:30:00.000Z",
          recordedAt: "2026-07-18T15:00:00.000Z",
          participants: [
            { name: "Grace Hopper", role: "candidate", actorId: null },
            {
              name: "Ada Recruiter",
              role: "interviewer",
              actorId: recruiter.id,
            },
          ],
        },
      ]);

      expect(detail.notes).toEqual([
        {
          id: note.id,
          applicationId: application.id,
          stageId: interviewStage.id,
          actorId: recruiter.id,
          text: "Candidate relocating next month",
          recordedAt: "2026-07-18T16:00:00.000Z",
        },
      ]);

      expect(await harness.countAuditEntries()).toBe(auditsBefore);

      expect(
        await harness.application.query(
          {
            type: "getApplication",
            applicationId: "00000000-0000-4000-8000-000000000099",
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toEqual({
        outcome: "rejected",
        code: "application_not_found",
      });

      const automation = await harness.provisionActor({
        type: "automation",
        displayName: "Detail Bot",
        active: true,
        token: `token-${randomUUID()}`,
        allowedOperations: [],
      });
      expect(
        await harness.application.query(
          { type: "getApplication", applicationId: application.id },
          { actor: automation, correlationId: randomUUID() },
        ),
      ).toEqual({
        outcome: "rejected",
        code: "operation_not_allowed",
      });
    } finally {
      await cleanup();
    }
  });
});
