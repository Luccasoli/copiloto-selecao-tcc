import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isJobRepresentation,
  isJobTemplateRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type {
  JobRepresentation,
  JobTemplateRepresentation,
} from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import {
  completeStoredDraftJob,
  fingerprintFor,
} from "../support/complete-job.js";

interface CreateTemplateFromJobHarness {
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

function asTemplate(value: unknown): JobTemplateRepresentation {
  if (!isJobTemplateRepresentation(value as JobTemplateRepresentation)) {
    throw new Error("expected JobTemplateRepresentation");
  }
  return value as JobTemplateRepresentation;
}

function asJob(value: unknown): JobRepresentation {
  if (!isJobRepresentation(value as JobRepresentation)) {
    throw new Error("expected JobRepresentation");
  }
  return value as JobRepresentation;
}

async function createDraft(
  harness: CreateTemplateFromJobHarness,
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
  harness: CreateTemplateFromJobHarness,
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
      harness: CreateTemplateFromJobHarness;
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
      harness: CreateTemplateFromJobHarness;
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
])("createJobTemplateFromJob on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("creates a template from an incomplete draft, defaulting name from Job title", async () => {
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

      const job = await createDraft(harness, recruiter, "Staff Engineer — Q3");

      const result = await harness.application.execute(
        {
          type: "createJobTemplateFromJob",
          jobId: job.id,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              createJobTemplateFromJob: job.id,
            }),
          },
        },
      );

      expect(result.outcome).toBe("succeeded");
      if (result.outcome !== "succeeded") {
        throw new Error("expected createJobTemplateFromJob success");
      }

      const template = asTemplate(result.value);
      expect(template).toMatchObject({
        name: "Staff Engineer — Q3",
        version: 1,
        title: null,
        hiringManagerName: null,
        targetHireDate: null,
        screeningQuestions: [],
      });
      expect(template.hiringProcess.stages.map((s) => s.name)).toEqual([
        "Triagem",
        "Entrevista",
        "Oferta",
      ]);
      const jobStageIds = new Set(job.hiringProcess.stages.map((s) => s.id));
      for (const stage of template.hiringProcess.stages) {
        expect(jobStageIds.has(stage.id)).toBe(false);
      }

      const sourceAfter = await harness.application.query(
        { type: "getJob", jobId: job.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(sourceAfter.outcome).toBe("succeeded");
      if (sourceAfter.outcome !== "succeeded") {
        throw new Error("expected getJob success");
      }
      expect(asJob(sourceAfter.value)).toMatchObject({
        id: job.id,
        title: "Staff Engineer — Q3",
        status: "draft",
        version: job.version,
      });

      const audit = await harness.findAuditEntry(result.operationId);
      expect(audit).toMatchObject({
        operationName: "createJobTemplateFromJob",
        result: "succeeded",
      });
      expect(audit?.resourceIds).toEqual(
        expect.arrayContaining([template.id, job.id]),
      );
    } finally {
      await cleanup();
    }
  });

  run("copies nine sections from a rich Job, remints ids, strips instance fields, and accepts name override", async () => {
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
      const job = await enrichJob(harness, recruiter, draft);

      const jobQuestionIds = new Set(job.screeningQuestions.map((q) => q.id));
      const jobStageIds = new Set(job.hiringProcess.stages.map((s) => s.id));
      const jobCriterionIds = new Set(
        job.evaluationRubric.stages.flatMap((s) => s.criteria.map((c) => c.id)),
      );

      const result = await harness.application.execute(
        {
          type: "createJobTemplateFromJob",
          jobId: job.id,
          name: "Staff Engineer Blueprint",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              fromJob: job.id,
              name: "Staff Engineer Blueprint",
            }),
          },
        },
      );

      expect(result.outcome).toBe("succeeded");
      if (result.outcome !== "succeeded") {
        throw new Error("expected createJobTemplateFromJob success");
      }

      const template = asTemplate(result.value);
      expect(template).toMatchObject({
        name: "Staff Engineer Blueprint",
        title: null,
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
      expect(template.name).not.toBe(job.title);

      expect(template.screeningQuestions).toHaveLength(1);
      expect(template.hiringProcess.stages).toHaveLength(2);
      expect(
        template.evaluationRubric.stages.flatMap((s) => s.criteria),
      ).toHaveLength(1);

      for (const question of template.screeningQuestions) {
        expect(jobQuestionIds.has(question.id)).toBe(false);
      }
      for (const stage of template.hiringProcess.stages) {
        expect(jobStageIds.has(stage.id)).toBe(false);
      }
      for (const criterion of template.evaluationRubric.stages.flatMap(
        (s) => s.criteria,
      )) {
        expect(jobCriterionIds.has(criterion.id)).toBe(false);
      }

      const templateStageIds = new Set(
        template.hiringProcess.stages.map((s) => s.id),
      );
      for (const group of template.evaluationRubric.stages) {
        expect(templateStageIds.has(group.stageId)).toBe(true);
      }

      const sourceAfter = await harness.application.query(
        { type: "getJob", jobId: job.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(sourceAfter.outcome).toBe("succeeded");
      if (sourceAfter.outcome !== "succeeded") {
        throw new Error("expected getJob success");
      }
      const unchanged = asJob(sourceAfter.value);
      expect(unchanged).toMatchObject({
        id: job.id,
        title: "Staff Engineer — Q3",
        version: job.version,
        hiringManagerName: "Pat Manager",
        targetHireDate: "2026-09-01",
      });
      expect(unchanged.screeningQuestions.map((q) => q.id)).toEqual(
        job.screeningQuestions.map((q) => q.id),
      );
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
          type: "createJobTemplateFromJob",
          jobId: openJobRep.id,
          name: "From Open",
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
        throw new Error("expected createJobTemplateFromJob from open");
      }
      expect(asTemplate(fromOpen.value).name).toBe("From Open");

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
          type: "createJobTemplateFromJob",
          jobId: closedJobRep.id,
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
        throw new Error("expected createJobTemplateFromJob from closed");
      }
      expect(asTemplate(fromClosed.value).name).toBe("Lifecycle Source");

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
          type: "createJobTemplateFromJob",
          jobId: missingId,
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
