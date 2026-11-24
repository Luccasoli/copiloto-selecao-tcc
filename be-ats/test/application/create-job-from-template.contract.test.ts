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

interface CreateFromTemplateHarness {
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

function sequentialIds(ids: string[]): () => string {
  let next = 0;
  return () => {
    const id = ids[next];
    if (id === undefined) {
      throw new Error("exhausted deterministic ids");
    }
    next += 1;
    return id;
  };
}

async function createTemplate(
  harness: CreateFromTemplateHarness,
  recruiter: Actor,
  name: string,
): Promise<JobTemplateRepresentation> {
  const created = await harness.application.execute(
    { type: "createJobTemplate", name },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ createTemplate: name, nonce: randomUUID() }),
      },
    },
  );
  expect(created.outcome).toBe("succeeded");
  if (created.outcome !== "succeeded") {
    throw new Error("expected createJobTemplate success");
  }
  return asTemplate(created.value);
}

async function enrichTemplate(
  harness: CreateFromTemplateHarness,
  recruiter: Actor,
  template: JobTemplateRepresentation,
): Promise<JobTemplateRepresentation> {
  let current = template;

  const run = async (
    command: Parameters<AtsApplication["execute"]>[0],
  ): Promise<JobTemplateRepresentation> => {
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
    return asTemplate(result.value);
  };

  current = await run({
    type: "updateJobTemplateBasics",
    templateId: current.id,
    expectedVersion: current.version,
    title: "Ignored Basics Title",
    department: "Engineering",
    employmentType: "full_time",
    seniority: "staff",
    headcount: 2,
  });
  current = await run({
    type: "updateJobTemplateRoleDetails",
    templateId: current.id,
    expectedVersion: current.version,
    description: "Own hiring systems",
    responsibilities: "Ship ATS features",
    requirements: "TypeScript",
    niceToHaves: "Domain modeling",
  });
  current = await run({
    type: "updateJobTemplateLocationWorkMode",
    templateId: current.id,
    expectedVersion: current.version,
    workMode: "hybrid",
    location: "São Paulo",
    timezone: "America/Sao_Paulo",
  });
  current = await run({
    type: "updateJobTemplateCompensation",
    templateId: current.id,
    expectedVersion: current.version,
    currency: "BRL",
    salaryMin: 10000,
    salaryMax: 20000,
    payPeriod: "monthly",
    benefitsSummary: "Health + dental",
  });
  current = await run({
    type: "updateJobTemplateRequisition",
    templateId: current.id,
    expectedVersion: current.version,
    businessJustification: "Backfill",
    targetHireDate: "2026-09-01",
    costCenter: "ENG-100",
  });
  current = await run({
    type: "updateJobTemplateHiringTeam",
    templateId: current.id,
    expectedVersion: current.version,
    hiringManagerName: "Pat Manager",
    backupRecruiterNote: "Ping on Slack",
  });
  current = await run({
    type: "updateJobTemplateCandidateForm",
    templateId: current.id,
    expectedVersion: current.version,
    screeningQuestions: [{ prompt: "Why this role?" }],
  });
  current = await run({
    type: "reconfigureJobTemplateHiringProcess",
    templateId: current.id,
    expectedVersion: current.version,
    stages: [{ name: "Screening" }, { name: "Interview" }],
  });
  const stageId = current.hiringProcess.stages[0]?.id;
  if (stageId === undefined) {
    throw new Error("expected Screening stage");
  }
  return run({
    type: "reconfigureJobTemplateEvaluationRubric",
    templateId: current.id,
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
      harness: CreateFromTemplateHarness;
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
      harness: CreateFromTemplateHarness;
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
])("createJobFromTemplate on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("creates a draft Job from an incomplete template with provenance", async () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
    ]);
    const { harness, cleanup } = await create({
      createId,
      now: () => FIXED_NOW,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const template = await createTemplate(
        harness,
        recruiter,
        "Staff Engineer Blueprint",
      );

      const result = await harness.application.execute(
        {
          type: "createJobFromTemplate",
          templateId: template.id,
          title: "Staff Engineer — Q3",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              createJobFromTemplate: template.id,
              title: "Staff Engineer — Q3",
            }),
          },
        },
      );

      expect(result.outcome).toBe("succeeded");
      if (result.outcome !== "succeeded") {
        throw new Error("expected createJobFromTemplate success");
      }

      const job = asJob(result.value);
      expect(job).toMatchObject({
        id: "33333333-3333-4333-8333-333333333333",
        title: "Staff Engineer — Q3",
        status: "draft",
        version: 1,
        sourcedFromTemplateId: template.id,
        hiringManagerName: null,
        targetHireDate: null,
        screeningQuestions: [],
        hiringProcess: { stages: [] },
        evaluationRubric: { stages: [] },
      });
      expect(template.id).toBe("11111111-1111-4111-8111-111111111111");
      expect(job.title).not.toBe(template.name);

      const audit = await harness.findAuditEntry(result.operationId);
      expect(audit).toMatchObject({
        operationName: "createJobFromTemplate",
        result: "succeeded",
      });
      expect(audit?.resourceIds).toEqual(
        expect.arrayContaining([job.id, template.id]),
      );
    } finally {
      await cleanup();
    }
  });

  run("copies all nine sections, remints ids, and strips instance fields", async () => {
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

      const empty = await createTemplate(
        harness,
        recruiter,
        "Staff Engineer Blueprint",
      );
      clock = LATER;
      const template = await enrichTemplate(harness, recruiter, empty);

      const templateQuestionIds = new Set(
        template.screeningQuestions.map((q) => q.id),
      );
      const templateStageIds = new Set(
        template.hiringProcess.stages.map((s) => s.id),
      );
      const templateCriterionIds = new Set(
        template.evaluationRubric.stages.flatMap((s) =>
          s.criteria.map((c) => c.id),
        ),
      );

      const result = await harness.application.execute(
        {
          type: "createJobFromTemplate",
          templateId: template.id,
          title: "Staff Engineer — Q3",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              fromTemplate: template.id,
              title: "Staff Engineer — Q3",
            }),
          },
        },
      );

      expect(result.outcome).toBe("succeeded");
      if (result.outcome !== "succeeded") {
        throw new Error("expected createJobFromTemplate success");
      }

      const job = asJob(result.value);
      expect(job).toMatchObject({
        title: "Staff Engineer — Q3",
        status: "draft",
        sourcedFromTemplateId: template.id,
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
      expect(job.title).not.toBe(template.name);
      expect(job.title).not.toBe(template.title);

      expect(job.screeningQuestions).toHaveLength(1);
      expect(job.hiringProcess.stages).toHaveLength(2);
      expect(
        job.evaluationRubric.stages.flatMap((s) => s.criteria),
      ).toHaveLength(1);

      for (const question of job.screeningQuestions) {
        expect(templateQuestionIds.has(question.id)).toBe(false);
      }
      for (const stage of job.hiringProcess.stages) {
        expect(templateStageIds.has(stage.id)).toBe(false);
      }
      for (const criterion of job.evaluationRubric.stages.flatMap(
        (s) => s.criteria,
      )) {
        expect(templateCriterionIds.has(criterion.id)).toBe(false);
      }

      const jobStageIds = new Set(job.hiringProcess.stages.map((s) => s.id));
      for (const group of job.evaluationRubric.stages) {
        expect(jobStageIds.has(group.stageId)).toBe(true);
      }
    } finally {
      await cleanup();
    }
  });

  run("rejects open on the materialized draft until mandatory fields are complete", async () => {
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

      const empty = await createTemplate(
        harness,
        recruiter,
        "Staff Engineer Blueprint",
      );
      clock = LATER;
      const template = await enrichTemplate(harness, recruiter, empty);

      const created = await harness.application.execute(
        {
          type: "createJobFromTemplate",
          templateId: template.id,
          title: "Staff Engineer — Q3",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              openGate: template.id,
            }),
          },
        },
      );
      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJobFromTemplate success");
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

      const template = await createTemplate(
        harness,
        recruiter,
        "Knockout Blueprint",
      );
      const yesId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const noId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

      const configured = await harness.application.execute(
        {
          type: "updateJobTemplateCandidateForm",
          templateId: template.id,
          expectedVersion: template.version,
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
              templateKnockoutForm: template.id,
            }),
          },
        },
      );
      expect(configured.outcome).toBe("succeeded");
      if (configured.outcome !== "succeeded") {
        throw new Error("expected updateJobTemplateCandidateForm success");
      }
      const source = asTemplate(configured.value);
      const sourceQuestions = source.screeningQuestions;
      const sourceChoice = sourceQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (sourceChoice?.kind !== "single_choice") {
        throw new Error("expected single_choice on template");
      }
      const sourceOptionIds = new Set(
        sourceChoice.options.map((option) => option.id),
      );
      const sourceQuestionIds = new Set(sourceQuestions.map((q) => q.id));

      const result = await harness.application.execute(
        {
          type: "createJobFromTemplate",
          templateId: source.id,
          title: "Knockout Opening",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({
              remintFromTemplate: source.id,
            }),
          },
        },
      );
      expect(result.outcome).toBe("succeeded");
      if (result.outcome !== "succeeded") {
        throw new Error("expected createJobFromTemplate success");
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
        throw new Error("expected reminted single_choice on Job");
      }
      expect(jobChoice.options).toHaveLength(2);
      for (const option of jobChoice.options) {
        expect(sourceOptionIds.has(option.id)).toBe(false);
      }
      expect(jobChoice.passingOptionIds).toEqual([jobChoice.options[0]?.id]);
      expect(jobChoice.passingOptionIds[0]).not.toBe(yesId);

      const templateAfter = await harness.application.query(
        { type: "getJobTemplate", templateId: source.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(templateAfter.outcome).toBe("succeeded");
      if (templateAfter.outcome !== "succeeded") {
        throw new Error("expected getJobTemplate success");
      }
      expect(asTemplate(templateAfter.value).screeningQuestions).toEqual(
        sourceQuestions,
      );
    } finally {
      await cleanup();
    }
  });

  run("rejects missing template", async () => {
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
          type: "createJobFromTemplate",
          templateId: missingId,
          title: "Staff Engineer — Q3",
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
        code: "job_template_not_found",
      });
    } finally {
      await cleanup();
    }
  });
});
