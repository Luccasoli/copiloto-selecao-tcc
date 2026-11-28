import { randomUUID } from "node:crypto";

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
import {
  completeStoredDraftJob,
  fingerprintFor,
} from "../support/complete-job.js";
import { screeningAnswersForQuestions } from "../support/screening-answers.js";

interface DuplicateJobHarness {
  application: AtsApplication;
  transactions: TransactionManager;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  findAuditEntry(operationId: string): Promise<{
    operationName: string;
    result: "succeeded" | "rejected";
    resourceIds: string[];
  } | null>;
}

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const LATER = new Date("2026-07-18T14:00:00.000Z");

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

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

async function createDraft(
  harness: DuplicateJobHarness,
  recruiter: Actor,
  title: string,
): Promise<JobRepresentation> {
  const created = await harness.application.execute(
    { type: "createJob", title },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ createJob: title, nonce: randomUUID() }),
      },
    },
  );
  expect(created.outcome).toBe("succeeded");
  if (created.outcome !== "succeeded") {
    throw new Error("expected createJob success");
  }
  return asJob(created.value);
}

async function enrichJob(
  harness: DuplicateJobHarness,
  recruiter: Actor,
  job: JobRepresentation,
): Promise<JobRepresentation> {
  let current = job;

  const run = async (
    command: Parameters<AtsApplication["execute"]>[0],
  ): Promise<JobRepresentation> => {
    const result = await harness.application.execute(command, {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ ...command, nonce: randomUUID() }),
      },
    });
    expect(result.outcome).toBe("succeeded");
    if (result.outcome !== "succeeded") {
      throw new Error(`expected ${command.type} success`);
    }
    return asJob(result.value);
  };

  current = await run({
    type: "updateJobBasics",
    jobId: current.id,
    expectedVersion: current.version,
    title: current.title,
    department: "Engineering",
    employmentType: "full_time",
    seniority: "staff",
    headcount: 2,
  });
  current = await run({
    type: "updateJobRoleDetails",
    jobId: current.id,
    expectedVersion: current.version,
    description: "Own hiring systems",
    responsibilities: "Ship ATS features",
    requirements: "TypeScript",
    niceToHaves: "Domain modeling",
  });
  current = await run({
    type: "updateJobLocationWorkMode",
    jobId: current.id,
    expectedVersion: current.version,
    workMode: "hybrid",
    location: "São Paulo",
    timezone: "America/Sao_Paulo",
  });
  current = await run({
    type: "updateJobCompensation",
    jobId: current.id,
    expectedVersion: current.version,
    currency: "BRL",
    salaryMin: 10000,
    salaryMax: 20000,
    payPeriod: "monthly",
    benefitsSummary: "Health + dental",
  });
  current = await run({
    type: "updateJobRequisition",
    jobId: current.id,
    expectedVersion: current.version,
    businessJustification: "Backfill",
    targetHireDate: "2026-09-01",
    costCenter: "ENG-100",
  });
  current = await run({
    type: "updateJobHiringTeam",
    jobId: current.id,
    expectedVersion: current.version,
    hiringManagerName: "Pat Manager",
    backupRecruiterNote: "Ping on Slack",
  });
  current = await run({
    type: "updateJobCandidateForm",
    jobId: current.id,
    expectedVersion: current.version,
    screeningQuestions: [{ prompt: "Why this role?" }],
  });
  const screening = current.hiringProcess.stages.find(
    (stage) => stage.name === "Triagem",
  );
  const interview = current.hiringProcess.stages.find(
    (stage) => stage.name === "Entrevista",
  );
  if (screening === undefined || interview === undefined) {
    throw new Error("expected default Triagem and Entrevista stages");
  }
  current = await run({
    type: "reconfigureHiringProcess",
    jobId: current.id,
    expectedVersion: current.version,
    stages: [
      { id: screening.id, name: "Triagem" },
      { id: interview.id, name: "Entrevista" },
    ],
  });
  const stageId = current.hiringProcess.stages[0]?.id;
  if (stageId === undefined) {
    throw new Error("expected Triagem stage");
  }
  return run({
    type: "reconfigureEvaluationRubric",
    jobId: current.id,
    expectedVersion: current.version,
    stages: [
      {
        stageId,
        criteria: [
          {
            name: "Communication",
            description: "Clear writing",
          },
        ],
      },
    ],
  });
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: DuplicateJobHarness;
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
      harness: DuplicateJobHarness;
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
])("duplicateJob on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("creates a draft Job from an incomplete source with sourcedFromJobId", async () => {
    const { harness, cleanup } = await create({
      now: () => FIXED_NOW,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const source = await createDraft(
        harness,
        recruiter,
        "Staff Engineer — Q3",
      );

      const result = await harness.application.execute(
        {
          type: "duplicateJob",
          jobId: source.id,
          title: "Staff Engineer — Q4",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              duplicateJob: source.id,
              title: "Staff Engineer — Q4",
            }),
          },
        },
      );

      expect(result.outcome).toBe("succeeded");
      if (result.outcome !== "succeeded") {
        throw new Error("expected duplicateJob success");
      }

      const job = asJob(result.value);
      expect(job).toMatchObject({
        title: "Staff Engineer — Q4",
        status: "draft",
        version: 1,
        sourcedFromJobId: source.id,
        sourcedFromTemplateId: null,
        hiringManagerName: null,
        targetHireDate: null,
      });
      expect(job.id).not.toBe(source.id);
      expect(job.title).not.toBe(source.title);

      const audit = await harness.findAuditEntry(result.operationId);
      expect(audit).toMatchObject({
        operationName: "duplicateJob",
        result: "succeeded",
      });
      expect(audit?.resourceIds).toEqual(
        expect.arrayContaining([job.id, source.id]),
      );
    } finally {
      await cleanup();
    }
  });

  run("copies nine sections, remints ids, and strips instance fields", async () => {
    let clock = FIXED_NOW;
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

      const draft = await createDraft(harness, recruiter, "Staff Engineer — Q3");
      clock = LATER;
      const source = await enrichJob(harness, recruiter, draft);

      const sourceQuestionIds = new Set(
        source.screeningQuestions.map((q) => q.id),
      );
      const sourceStageIds = new Set(
        source.hiringProcess.stages.map((s) => s.id),
      );
      const sourceCriterionIds = new Set(
        source.evaluationRubric.stages.flatMap((s) =>
          s.criteria.map((c) => c.id),
        ),
      );

      const result = await harness.application.execute(
        {
          type: "duplicateJob",
          jobId: source.id,
          title: "Staff Engineer — Q4",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              duplicateSections: source.id,
              title: "Staff Engineer — Q4",
            }),
          },
        },
      );

      expect(result.outcome).toBe("succeeded");
      if (result.outcome !== "succeeded") {
        throw new Error("expected duplicateJob success");
      }

      const job = asJob(result.value);
      expect(job).toMatchObject({
        title: "Staff Engineer — Q4",
        status: "draft",
        sourcedFromJobId: source.id,
        department: "Engineering",
        employmentType: "full_time",
        seniority: "staff",
        headcount: 2,
        description: "Own hiring systems",
        responsibilities: "Ship ATS features",
        requirements: "TypeScript",
        niceToHaves: "Domain modeling",
        workMode: "hybrid",
        location: "São Paulo",
        timezone: "America/Sao_Paulo",
        currency: "BRL",
        salaryMin: 10000,
        salaryMax: 20000,
        payPeriod: "monthly",
        benefitsSummary: "Health + dental",
        businessJustification: "Backfill",
        costCenter: "ENG-100",
        backupRecruiterNote: "Ping on Slack",
        hiringManagerName: null,
        targetHireDate: null,
      });
      expect(job.title).not.toBe(source.title);

      expect(job.screeningQuestions).toHaveLength(1);
      expect(job.hiringProcess.stages).toHaveLength(2);
      expect(
        job.evaluationRubric.stages.flatMap((s) => s.criteria),
      ).toHaveLength(1);

      for (const question of job.screeningQuestions) {
        expect(sourceQuestionIds.has(question.id)).toBe(false);
      }
      for (const stage of job.hiringProcess.stages) {
        expect(sourceStageIds.has(stage.id)).toBe(false);
      }
      for (const criterion of job.evaluationRubric.stages.flatMap(
        (s) => s.criteria,
      )) {
        expect(sourceCriterionIds.has(criterion.id)).toBe(false);
      }

      const jobStageIds = new Set(job.hiringProcess.stages.map((s) => s.id));
      for (const group of job.evaluationRubric.stages) {
        expect(jobStageIds.has(group.stageId)).toBe(true);
      }

      const sourceAfter = await harness.application.query(
        { type: "getJob", jobId: source.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(sourceAfter.outcome).toBe("succeeded");
      if (sourceAfter.outcome !== "succeeded") {
        throw new Error("expected getJob success");
      }
      const unchanged = asJob(sourceAfter.value);
      expect(unchanged).toMatchObject({
        id: source.id,
        title: "Staff Engineer — Q3",
        version: source.version,
        hiringManagerName: "Pat Manager",
        targetHireDate: "2026-09-01",
      });
    } finally {
      await cleanup();
    }
  });

  run("accepts open and closed source Jobs", async () => {
    let clock = FIXED_NOW;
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

      const draft = await createDraft(harness, recruiter, "Lifecycle Source");
      clock = LATER;
      const enriched = await enrichJob(harness, recruiter, draft);
      await completeStoredDraftJob({
        transactions: harness.transactions,
        jobId: enriched.id,
      });

      const completed = await harness.transactions.run(async (uow) => {
        const stored = await uow.jobs.getForUpdate(enriched.id);
        if (stored === null) {
          throw new Error("expected stored Job");
        }
        return stored;
      });

      const opened = await harness.application.execute(
        {
          type: "openJob",
          jobId: enriched.id,
          expectedVersion: completed.version,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ open: enriched.id }),
          },
        },
      );
      expect(opened.outcome).toBe("succeeded");
      if (opened.outcome !== "succeeded") {
        throw new Error("expected openJob success");
      }
      const openJobRep = asJob(opened.value);

      const fromOpen = await harness.application.execute(
        {
          type: "duplicateJob",
          jobId: openJobRep.id,
          title: "From Open",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ fromOpen: openJobRep.id }),
          },
        },
      );
      expect(fromOpen.outcome).toBe("succeeded");
      if (fromOpen.outcome !== "succeeded") {
        throw new Error("expected duplicateJob from open");
      }
      expect(asJob(fromOpen.value)).toMatchObject({
        title: "From Open",
        status: "draft",
        sourcedFromJobId: openJobRep.id,
      });

      const closed = await harness.application.execute(
        {
          type: "closeJob",
          jobId: openJobRep.id,
          expectedVersion: openJobRep.version,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ close: openJobRep.id }),
          },
        },
      );
      expect(closed.outcome).toBe("succeeded");
      if (closed.outcome !== "succeeded") {
        throw new Error("expected closeJob success");
      }
      const closedJobRep = asJob(closed.value);

      const fromClosed = await harness.application.execute(
        {
          type: "duplicateJob",
          jobId: closedJobRep.id,
          title: "From Closed",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ fromClosed: closedJobRep.id }),
          },
        },
      );
      expect(fromClosed.outcome).toBe("succeeded");
      if (fromClosed.outcome !== "succeeded") {
        throw new Error("expected duplicateJob from closed");
      }
      expect(asJob(fromClosed.value)).toMatchObject({
        title: "From Closed",
        status: "draft",
        sourcedFromJobId: closedJobRep.id,
      });

      const sourceAfter = await harness.application.query(
        { type: "getJob", jobId: closedJobRep.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(sourceAfter.outcome).toBe("succeeded");
      if (sourceAfter.outcome !== "succeeded") {
        throw new Error("expected getJob success");
      }
      expect(asJob(sourceAfter.value).status).toBe("closed");
      expect(asJob(sourceAfter.value).version).toBe(closedJobRep.version);
    } finally {
      await cleanup();
    }
  });

  run("does not copy Applications from the source Job", async () => {
    let clock = FIXED_NOW;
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

      const draft = await createDraft(harness, recruiter, "With Applications");
      clock = LATER;
      let enriched = await enrichJob(harness, recruiter, draft);
      const withFullRubric = await harness.application.execute(
        {
          type: "reconfigureEvaluationRubric",
          jobId: enriched.id,
          expectedVersion: enriched.version,
          stages: enriched.hiringProcess.stages.map((stage) => ({
            stageId: stage.id,
            criteria: [
              {
                name: `Criterion for ${stage.name}`,
                description: `Evaluate ${stage.name}`,
              },
            ],
          })),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ fullRubric: enriched.id }),
          },
        },
      );
      expect(withFullRubric.outcome).toBe("succeeded");
      if (withFullRubric.outcome !== "succeeded") {
        throw new Error("expected full rubric");
      }
      enriched = asJob(withFullRubric.value);
      await completeStoredDraftJob({
        transactions: harness.transactions,
        jobId: enriched.id,
      });

      const completed = await harness.transactions.run(async (uow) => {
        const stored = await uow.jobs.getForUpdate(enriched.id);
        if (stored === null) {
          throw new Error("expected stored Job");
        }
        return stored;
      });

      const opened = await harness.application.execute(
        {
          type: "openJob",
          jobId: enriched.id,
          expectedVersion: completed.version,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ openForApp: enriched.id }),
          },
        },
      );
      expect(opened.outcome).toBe("succeeded");
      if (opened.outcome !== "succeeded") {
        throw new Error("expected openJob success");
      }
      const openJobRep = asJob(opened.value);

      const candidate = await harness.application.execute(
        {
          type: "createCandidate",
          name: "Ada Lovelace",
          email: "ada@example.com",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ candidate: true }),
          },
        },
      );
      expect(candidate.outcome).toBe("succeeded");
      if (candidate.outcome !== "succeeded") {
        throw new Error("expected createCandidate success");
      }

      const application = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.value.id,
          jobId: openJobRep.id,
          resumeSnapshot: "Resume content",
          screeningAnswers: screeningAnswersForQuestions(
            openJobRep.screeningQuestions,
          ),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ createApplication: openJobRep.id }),
          },
        },
      );
      if (application.outcome !== "succeeded") {
        throw new Error(
          `expected createApplication success: ${JSON.stringify(application)}`,
        );
      }
      const sourceApplication = asApplication(application.value);

      const sourceApps = await harness.application.query(
        { type: "listApplications", jobId: openJobRep.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(sourceApps.outcome).toBe("succeeded");
      if (sourceApps.outcome !== "succeeded") {
        throw new Error("expected listApplications on source");
      }
      if (!("page" in sourceApps.value)) {
        throw new Error("expected Application list page");
      }
      expect(sourceApps.value).toMatchObject({
        data: [
          {
            id: sourceApplication.id,
            status: sourceApplication.status,
            jobId: openJobRep.id,
          },
        ],
      });
      expect(sourceApps.value.data[0]).not.toHaveProperty("screeningAnswers");
      expect(sourceApps.value.data).toHaveLength(1);

      const duplicated = await harness.application.execute(
        {
          type: "duplicateJob",
          jobId: openJobRep.id,
          title: "Staff Engineer — Duplicate",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ duplicateWithApps: openJobRep.id }),
          },
        },
      );
      expect(duplicated.outcome).toBe("succeeded");
      if (duplicated.outcome !== "succeeded") {
        throw new Error("expected duplicateJob success");
      }
      const duplicate = asJob(duplicated.value);
      expect(duplicate).toMatchObject({
        title: "Staff Engineer — Duplicate",
        status: "draft",
        sourcedFromJobId: openJobRep.id,
      });

      const duplicateApps = await harness.application.query(
        { type: "listApplications", jobId: duplicate.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(duplicateApps.outcome).toBe("succeeded");
      if (duplicateApps.outcome !== "succeeded") {
        throw new Error("expected listApplications on duplicate");
      }
      if (!("page" in duplicateApps.value)) {
        throw new Error("expected Application list page");
      }
      expect(duplicateApps.value.data).toHaveLength(0);

      const sourceAppsAfter = await harness.application.query(
        { type: "listApplications", jobId: openJobRep.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(sourceAppsAfter.outcome).toBe("succeeded");
      if (sourceAppsAfter.outcome !== "succeeded") {
        throw new Error("expected listApplications on source after");
      }
      if (!("page" in sourceAppsAfter.value)) {
        throw new Error("expected Application list page");
      }
      expect(sourceAppsAfter.value.data).toHaveLength(1);
    } finally {
      await cleanup();
    }
  });

  run("rejects open on the duplicated draft until mandatory fields are complete", async () => {
    let clock = FIXED_NOW;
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

      const draft = await createDraft(harness, recruiter, "Staff Engineer — Q3");
      clock = LATER;
      const source = await enrichJob(harness, recruiter, draft);

      const created = await harness.application.execute(
        {
          type: "duplicateJob",
          jobId: source.id,
          title: "Staff Engineer — Q4",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ openGate: source.id }),
          },
        },
      );
      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error("expected duplicateJob success");
      }
      const job = asJob(created.value);

      const openWhileIncomplete = await harness.application.execute(
        {
          type: "openJob",
          jobId: job.id,
          expectedVersion: job.version,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ openIncomplete: job.id }),
          },
        },
      );
      expect(openWhileIncomplete).toMatchObject({
        outcome: "rejected",
        code: "job_incomplete",
      });

      await completeStoredDraftJob({
        transactions: harness.transactions,
        jobId: job.id,
      });

      const completed = await harness.transactions.run(async (uow) => {
        const stored = await uow.jobs.getForUpdate(job.id);
        if (stored === null) {
          throw new Error("expected stored Job");
        }
        return stored;
      });

      const opened = await harness.application.execute(
        {
          type: "openJob",
          jobId: job.id,
          expectedVersion: completed.version,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ openComplete: job.id }),
          },
        },
      );
      expect(opened.outcome).toBe("succeeded");
      if (opened.outcome !== "succeeded") {
        throw new Error("expected openJob success");
      }
      expect(asJob(opened.value).status).toBe("open");
    } finally {
      await cleanup();
    }
  });

  run("remints Screening Question and option ids while preserving eliminatory membership", async () => {
    const { harness, cleanup } = await create({
      now: () => FIXED_NOW,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const draft = await createDraft(harness, recruiter, "Knockout Source");
      const yesId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const noId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

      const configured = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: draft.id,
          expectedVersion: draft.version,
          screeningQuestions: [
            { prompt: "Why this role?", kind: "free_text" },
            {
              prompt: "Authorized to work?",
              kind: "single_choice",
              options: [
                { id: yesId, label: "Yes" },
                { id: noId, label: "No" },
              ],
              eliminatory: true,
              passingOptionIds: [yesId],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              jobKnockoutForm: draft.id,
            }),
          },
        },
      );
      expect(configured.outcome).toBe("succeeded");
      if (configured.outcome !== "succeeded") {
        throw new Error("expected updateJobCandidateForm success");
      }
      const source = asJob(configured.value);
      const sourceQuestions = source.screeningQuestions;
      const sourceChoice = sourceQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (sourceChoice?.kind !== "single_choice") {
        throw new Error("expected single_choice on source Job");
      }
      const sourceOptionIds = new Set(
        sourceChoice.options.map((option) => option.id),
      );
      const sourceQuestionIds = new Set(sourceQuestions.map((q) => q.id));

      const result = await harness.application.execute(
        {
          type: "duplicateJob",
          jobId: source.id,
          title: "Knockout Duplicate",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              remintDuplicate: source.id,
            }),
          },
        },
      );
      expect(result.outcome).toBe("succeeded");
      if (result.outcome !== "succeeded") {
        throw new Error("expected duplicateJob success");
      }

      const job = asJob(result.value);
      expect(job.screeningQuestions).toHaveLength(2);
      expect(job.screeningQuestions[0]).toMatchObject({
        prompt: "Why this role?",
        kind: "free_text",
        position: 0,
      });
      expect(job.screeningQuestions[1]).toMatchObject({
        prompt: "Authorized to work?",
        kind: "single_choice",
        position: 1,
        eliminatory: true,
        options: [
          { label: "Yes" },
          { label: "No" },
        ],
      });

      for (const question of job.screeningQuestions) {
        expect(sourceQuestionIds.has(question.id)).toBe(false);
      }

      const jobChoice = job.screeningQuestions[1];
      if (jobChoice?.kind !== "single_choice") {
        throw new Error("expected reminted single_choice on duplicate");
      }
      expect(jobChoice.options).toHaveLength(2);
      for (const option of jobChoice.options) {
        expect(sourceOptionIds.has(option.id)).toBe(false);
      }
      expect(jobChoice.passingOptionIds).toEqual([jobChoice.options[0]?.id]);
      expect(jobChoice.passingOptionIds[0]).not.toBe(yesId);

      const sourceAfter = await harness.application.query(
        { type: "getJob", jobId: source.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(sourceAfter.outcome).toBe("succeeded");
      if (sourceAfter.outcome !== "succeeded") {
        throw new Error("expected getJob success");
      }
      expect(asJob(sourceAfter.value).screeningQuestions).toEqual(
        sourceQuestions,
      );
    } finally {
      await cleanup();
    }
  });

  run("rejects missing Job", async () => {
    const { harness, cleanup } = await create({
      now: () => FIXED_NOW,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const missingId = "99999999-9999-4999-8999-999999999999";
      const result = await harness.application.execute(
        {
          type: "duplicateJob",
          jobId: missingId,
          title: "Staff Engineer — Q4",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ missing: missingId }),
          },
        },
      );

      expect(result).toMatchObject({
        outcome: "rejected",
        code: "job_not_found",
      });
    } finally {
      await cleanup();
    }
  });
});
