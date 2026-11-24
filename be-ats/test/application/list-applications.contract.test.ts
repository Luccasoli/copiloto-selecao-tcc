import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isApplicationRepresentation,
  isJobRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type {
  ApplicationRepresentation,
  JobRepresentation,
} from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";
import {
  screeningAnswersForQuestions,
} from "../support/screening-answers.js";

interface ListHarness {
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

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: ListHarness;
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
      harness: ListHarness;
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
])("listApplications query on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("filters by job, candidate, status and stage; paginates by creation and id descending; binds cursors; creates no audit", async () => {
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
          throw new Error(`expected success for ${command.type}`);
        }
        return result.value;
      }

      async function createOpenJob(title: string): Promise<JobRepresentation> {
        const draft = asJob(
          await execute({
            type: "createJob",
            title,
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
        return asJob(
          await execute({
            type: "openJob",
            jobId: withRubric.id,
            expectedVersion: withRubric.version,
          }),
        );
      }

      clock = new Date("2026-07-18T10:00:00.000Z");
      const jobA = await createOpenJob("Job A");
      clock = new Date("2026-07-18T10:01:00.000Z");
      const jobB = await createOpenJob("Job B");

      const candidate1 = await execute({
        type: "createCandidate",
        name: "Candidate One",
        email: "one@example.com",
      });
      const candidate2 = await execute({
        type: "createCandidate",
        name: "Candidate Two",
        email: "two@example.com",
      });
      const candidate3 = await execute({
        type: "createCandidate",
        name: "Candidate Three",
        email: "three@example.com",
      });
      const candidate4 = await execute({
        type: "createCandidate",
        name: "Candidate Four",
        email: "four@example.com",
      });

      const screeningA = jobA.hiringProcess.stages[0];
      const interviewA = jobA.hiringProcess.stages[1];
      if (screeningA === undefined || interviewA === undefined) {
        throw new Error("expected stages");
      }

      const answersA = screeningAnswersForQuestions(jobA.screeningQuestions);
      const answersB = screeningAnswersForQuestions(jobB.screeningQuestions);

      clock = new Date("2026-07-18T11:00:00.000Z");
      const app1 = asApplication(
        await execute({
          type: "createApplication",
          candidateId: candidate1.id,
          jobId: jobA.id,
          resumeSnapshot: "Resume 1",
          screeningAnswers: answersA,
        }),
      );
      clock = new Date("2026-07-18T12:00:00.000Z");
      const app2 = asApplication(
        await execute({
          type: "createApplication",
          candidateId: candidate2.id,
          jobId: jobA.id,
          resumeSnapshot: "Resume 2",
          screeningAnswers: answersA,
        }),
      );
      clock = new Date("2026-07-18T13:00:00.000Z");
      const app3 = asApplication(
        await execute({
          type: "createApplication",
          candidateId: candidate3.id,
          jobId: jobA.id,
          resumeSnapshot: "Resume 3",
          screeningAnswers: answersA,
        }),
      );
      clock = new Date("2026-07-18T14:00:00.000Z");
      const app4 = asApplication(
        await execute({
          type: "createApplication",
          candidateId: candidate4.id,
          jobId: jobB.id,
          resumeSnapshot: "Resume 4",
          screeningAnswers: answersB,
        }),
      );

      await execute({
        type: "moveApplication",
        applicationId: app2.id,
        expectedVersion: 1,
        stageId: interviewA.id,
        justification: "Advance to interview",
      });
      await execute({
        type: "hireApplication",
        applicationId: app3.id,
        expectedVersion: 1,
        justification: "Hired",
      });

      const auditsBefore = await harness.countAuditEntries();

      const firstPage = await harness.application.query(
        { type: "listApplications", jobId: jobA.id, limit: 2 },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(firstPage).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: app3.id,
              status: "hired",
            },
            {
              id: app2.id,
              status: "active",
            },
          ],
        },
      });
      if (firstPage.outcome !== "succeeded") {
        throw new Error("expected listApplications success");
      }
      if (!("page" in firstPage.value)) {
        throw new Error("expected Application list page");
      }
      expect(firstPage.value.page.nextCursor).not.toBeNull();
      expect(firstPage.value).not.toHaveProperty("total");
      const nextCursor = firstPage.value.page.nextCursor;
      if (nextCursor === null) {
        throw new Error("expected next cursor");
      }

      const secondPage = await harness.application.query(
        {
          type: "listApplications",
          jobId: jobA.id,
          limit: 2,
          cursor: nextCursor,
        },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(secondPage).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: app1.id,
              status: "active",
            },
          ],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listApplications",
            candidateId: candidate4.id,
            limit: 10,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: app4.id,
              status: "active",
            },
          ],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listApplications",
            status: "hired",
            limit: 10,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: app3.id,
              status: "hired",
            },
          ],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listApplications",
            currentStageId: interviewA.id,
            limit: 10,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: app2.id,
              status: "active",
            },
          ],
          page: { nextCursor: null },
        },
      });

      expect(
        await harness.application.query(
          {
            type: "listApplications",
            jobId: jobB.id,
            limit: 2,
            cursor: nextCursor,
          },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toEqual({
        outcome: "rejected",
        code: "invalid_cursor",
      });

      expect(
        await harness.application.query(
          { type: "listApplications", limit: 0 },
          { actor: recruiter, correlationId: randomUUID() },
        ),
      ).toEqual({
        outcome: "rejected",
        code: "invalid_input",
      });

      expect(await harness.countAuditEntries()).toBe(auditsBefore);

      const automation = await harness.provisionActor({
        type: "automation",
        displayName: "Lister Bot",
        active: true,
        token: `token-${randomUUID()}`,
        allowedOperations: [],
      });
      expect(
        await harness.application.query(
          { type: "listApplications" },
          { actor: automation, correlationId: randomUUID() },
        ),
      ).toEqual({
        outcome: "rejected",
        code: "operation_not_allowed",
      });

      const allowed = await harness.provisionActor({
        type: "automation",
        displayName: "Allowed Lister",
        active: true,
        token: `token-${randomUUID()}`,
        allowedOperations: ["listApplications"],
      });
      expect(
        await harness.application.query(
          { type: "listApplications", jobId: jobB.id },
          { actor: allowed, correlationId: randomUUID() },
        ),
      ).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: app4.id,
              status: "active",
            },
          ],
          page: { nextCursor: null },
        },
      });
    } finally {
      await cleanup();
    }
  });

  run("returns a catalog projection with candidate, job, and stage fields", async () => {
    const { harness, cleanup } = await create({
      now: () => new Date("2026-07-18T10:00:00.000Z"),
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
          throw new Error(`expected success for ${command.type}`);
        }
        return result.value;
      }

      const draft = asJob(
        await execute({
          type: "createJob",
          title: "Catalog Job",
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
      const firstStage = job.hiringProcess.stages[0];
      if (firstStage === undefined) {
        throw new Error("expected first stage");
      }

      const candidate = await execute({
        type: "createCandidate",
        name: "Ada Candidate",
        email: "ada@example.com",
      });
      const application = asApplication(
        await execute({
          type: "createApplication",
          candidateId: candidate.id,
          jobId: job.id,
          resumeSnapshot: "Resume",
          screeningAnswers: screeningAnswersForQuestions(job.screeningQuestions),
        }),
      );

      const listed = await harness.application.query(
        { type: "listApplications", limit: 10 },
        { actor: recruiter, correlationId: randomUUID() },
      );

      expect(listed).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: application.id,
              candidateId: candidate.id,
              jobId: job.id,
              status: "active",
              currentStageId: firstStage.id,
              currentStageName: firstStage.name,
              candidateName: "Ada Candidate",
              candidateEmail: "ada@example.com",
              jobTitle: "Catalog Job",
            },
          ],
          page: { nextCursor: null },
        },
      });
      if (listed.outcome !== "succeeded") {
        throw new Error("expected listApplications success");
      }
      if (!("page" in listed.value)) {
        throw new Error("expected Application list page");
      }
      const item = listed.value.data[0];
      if (item === undefined) {
        throw new Error("expected Application catalog item");
      }
      expect(item).not.toHaveProperty("screeningAnswers");
      expect(item).not.toHaveProperty("resumeSnapshot");
      expect(item).not.toHaveProperty("decisions");
    } finally {
      await cleanup();
    }
  });
});
