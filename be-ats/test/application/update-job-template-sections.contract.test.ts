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
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { fingerprintFor } from "../support/complete-job.js";

interface TemplateSectionsHarness {
  application: AtsApplication;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  findAuditEntry(operationId: string): Promise<{
    operationName: string;
    result: "succeeded" | "rejected";
    actorId: string;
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
  harness: TemplateSectionsHarness,
  recruiter: Actor,
  name = "Staff Engineer Blueprint",
): Promise<JobTemplateRepresentation> {
  const created = await harness.application.execute(
    { type: "createJobTemplate", name },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ createTemplate: name }),
      },
    },
  );
  expect(created.outcome).toBe("succeeded");
  if (created.outcome !== "succeeded") {
    throw new Error("expected createJobTemplate success");
  }
  return asTemplate(created.value);
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: TemplateSectionsHarness;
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
      harness: TemplateSectionsHarness;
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
])("update Job Template Sections on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("updates Basics and Role details with completeness, audit, and concurrency", async () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      "55555555-5555-4555-8555-555555555555",
      "66666666-6666-4666-8666-666666666666",
      "77777777-7777-4777-8777-777777777777",
      "88888888-8888-4888-8888-888888888888",
      "99999999-9999-4999-8999-999999999999",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    ]);
    let clock = FIXED_NOW;
    const { harness, cleanup } = await create({
      createId,
      now: () => clock,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const template = await createTemplate(harness, recruiter);

      clock = LATER;
      const basics = await harness.application.execute(
        {
          type: "updateJobTemplateBasics",
          templateId: template.id,
          expectedVersion: 1,
          title: "Principal Engineer",
          department: "Engineering",
          employmentType: "full_time",
          seniority: "principal",
          headcount: 2,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ basics: 1 }),
          },
        },
      );

      expect(basics).toMatchObject({
        outcome: "succeeded",
        operationId: "33333333-3333-4333-8333-333333333333",
        value: {
          id: template.id,
          name: "Staff Engineer Blueprint",
          title: "Principal Engineer",
          department: "Engineering",
          employmentType: "full_time",
          seniority: "principal",
          headcount: 2,
          version: 2,
          updatedAt: "2026-07-18T14:00:00.000Z",
          jobSections: {
            basics: { status: "complete", missingFields: [] },
          },
        },
      });
      if (basics.outcome !== "succeeded") {
        throw new Error("expected updateJobTemplateBasics success");
      }
      expect(asTemplate(basics.value)).not.toHaveProperty("status");

      const basicsAudit = await harness.findAuditEntry(basics.operationId);
      expect(basicsAudit).toMatchObject({
        operationName: "updateJobTemplateBasics",
        result: "succeeded",
        actorId: recruiter.id,
        resourceIds: [template.id],
      });

      const roleDetails = await harness.application.execute(
        {
          type: "updateJobTemplateRoleDetails",
          templateId: template.id,
          expectedVersion: 2,
          description: "Build the ATS backend.",
          responsibilities: "Own the API.",
          requirements: "TypeScript.",
          niceToHaves: "GraphQL experience",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ role: 1 }),
          },
        },
      );

      expect(roleDetails).toMatchObject({
        outcome: "succeeded",
        value: {
          name: "Staff Engineer Blueprint",
          description: "Build the ATS backend.",
          responsibilities: "Own the API.",
          requirements: "TypeScript.",
          niceToHaves: "GraphQL experience",
          version: 3,
          jobSections: {
            role_details: { status: "complete", missingFields: [] },
            basics: { status: "complete", missingFields: [] },
          },
        },
      });

      const conflict = await harness.application.execute(
        {
          type: "updateJobTemplateBasics",
          templateId: template.id,
          expectedVersion: 2,
          title: "Staff Engineer",
          department: "Engineering",
          employmentType: "full_time",
          seniority: "senior",
          headcount: 1,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ basics: "conflict" }),
          },
        },
      );
      expect(conflict).toMatchObject({
        outcome: "rejected",
        code: "version_conflict",
      });

      const missing = await harness.application.execute(
        {
          type: "updateJobTemplateRoleDetails",
          templateId: "99999999-9999-4999-8999-999999999999",
          expectedVersion: 1,
          description: "Build the ATS backend.",
          responsibilities: "Own the API.",
          requirements: "TypeScript.",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ role: "missing" }),
          },
        },
      );
      expect(missing).toMatchObject({
        outcome: "rejected",
        code: "job_template_not_found",
      });
    } finally {
      await cleanup();
    }
  });

  run("updates remaining sections in arbitrary order and leaves incomplete sections incomplete", async () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      "55555555-5555-4555-8555-555555555555",
      "66666666-6666-4666-8666-666666666666",
      "77777777-7777-4777-8777-777777777777",
      "88888888-8888-4888-8888-888888888888",
      "99999999-9999-4999-8999-999999999999",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      "ffffffff-ffff-4fff-8fff-ffffffffffff",
    ]);
    let clock = FIXED_NOW;
    const { harness, cleanup } = await create({
      createId,
      now: () => clock,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const template = await createTemplate(harness, recruiter);
      clock = LATER;

      const candidateForm = await harness.application.execute(
        {
          type: "updateJobTemplateCandidateForm",
          templateId: template.id,
          expectedVersion: 1,
          screeningQuestions: [
            { prompt: " Are you authorized to work? " },
            { prompt: "Years of TypeScript experience?" },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ candidateForm: 1 }),
          },
        },
      );
      expect(candidateForm).toMatchObject({
        outcome: "succeeded",
        value: {
          screeningQuestions: [
            {
              id: "33333333-3333-4333-8333-333333333333",
              prompt: "Are you authorized to work?",
              position: 0,
              kind: "free_text",
            },
            {
              id: "44444444-4444-4444-8444-444444444444",
              prompt: "Years of TypeScript experience?",
              position: 1,
              kind: "free_text",
            },
          ],
          version: 2,
          jobSections: {
            candidate_form: { status: "complete", missingFields: [] },
            basics: { status: "incomplete" },
          },
        },
      });

      const compensation = await harness.application.execute(
        {
          type: "updateJobTemplateCompensation",
          templateId: template.id,
          expectedVersion: 2,
          currency: "brl",
          salaryMin: 12000,
          salaryMax: 18000,
          payPeriod: "monthly",
          benefitsSummary: "Health and dental",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ compensation: 1 }),
          },
        },
      );
      expect(compensation).toMatchObject({
        outcome: "succeeded",
        value: {
          currency: "BRL",
          salaryMin: 12000,
          salaryMax: 18000,
          payPeriod: "monthly",
          benefitsSummary: "Health and dental",
          version: 3,
          jobSections: {
            compensation: { status: "complete", missingFields: [] },
          },
        },
      });

      const location = await harness.application.execute(
        {
          type: "updateJobTemplateLocationWorkMode",
          templateId: template.id,
          expectedVersion: 3,
          workMode: "hybrid",
          location: "São Paulo",
          timezone: "America/Sao_Paulo",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ location: 1 }),
          },
        },
      );
      expect(location).toMatchObject({
        outcome: "succeeded",
        value: {
          workMode: "hybrid",
          location: "São Paulo",
          timezone: "America/Sao_Paulo",
          version: 4,
          jobSections: {
            location_work_mode: { status: "complete", missingFields: [] },
          },
        },
      });

      const requisition = await harness.application.execute(
        {
          type: "updateJobTemplateRequisition",
          templateId: template.id,
          expectedVersion: 4,
          businessJustification: "Backfill for attrition.",
          targetHireDate: "2026-09-01",
          costCenter: "ENG-200",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ requisition: 1 }),
          },
        },
      );
      expect(requisition).toMatchObject({
        outcome: "succeeded",
        value: {
          businessJustification: "Backfill for attrition.",
          targetHireDate: "2026-09-01",
          costCenter: "ENG-200",
          version: 5,
        },
      });

      const hiringTeam = await harness.application.execute(
        {
          type: "updateJobTemplateHiringTeam",
          templateId: template.id,
          expectedVersion: 5,
          hiringManagerName: "Alex Hiring",
          backupRecruiterNote: "Covered by Sam.",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ hiringTeam: 1 }),
          },
        },
      );
      expect(hiringTeam).toMatchObject({
        outcome: "succeeded",
        value: {
          hiringManagerName: "Alex Hiring",
          backupRecruiterNote: "Covered by Sam.",
          version: 6,
          jobSections: {
            hiring_team: { status: "complete", missingFields: [] },
            requisition: { status: "complete", missingFields: [] },
            basics: { status: "incomplete" },
            role_details: { status: "incomplete" },
            hiring_process: { status: "incomplete" },
            evaluation_rubric: { status: "incomplete" },
          },
        },
      });

      const got = await harness.application.query(
        { type: "getJobTemplate", templateId: template.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(got.outcome).toBe("succeeded");
      if (got.outcome !== "succeeded") {
        throw new Error("expected getJobTemplate success");
      }
      expect(asTemplate(got.value)).toMatchObject({
        version: 6,
        currency: "BRL",
        hiringManagerName: "Alex Hiring",
        jobSections: {
          basics: { status: "incomplete" },
        },
      });
    } finally {
      await cleanup();
    }
  });

  run("reconfigures Hiring Process and Evaluation Rubric without Application freeze rules", async () => {
    const createId = sequentialIds([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      "55555555-5555-4555-8555-555555555555",
      "66666666-6666-4666-8666-666666666666",
      "77777777-7777-4777-8777-777777777777",
      "88888888-8888-4888-8888-888888888888",
      "99999999-9999-4999-8999-999999999999",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    ]);
    let clock = FIXED_NOW;
    const { harness, cleanup } = await create({
      createId,
      now: () => clock,
    });

    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const template = await createTemplate(harness, recruiter);
      clock = LATER;

      const process = await harness.application.execute(
        {
          type: "reconfigureJobTemplateHiringProcess",
          templateId: template.id,
          expectedVersion: 1,
          stages: [{ name: "Phone Screen" }, { name: "Onsite" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ process: 1 }),
          },
        },
      );
      expect(process).toMatchObject({
        outcome: "succeeded",
        value: {
          hiringProcess: {
            stages: [
              {
                id: "33333333-3333-4333-8333-333333333333",
                name: "Phone Screen",
                position: 0,
              },
              {
                id: "44444444-4444-4444-8444-444444444444",
                name: "Onsite",
                position: 1,
              },
            ],
          },
          version: 2,
          jobSections: {
            hiring_process: { status: "complete", missingFields: [] },
          },
        },
      });
      if (process.outcome !== "succeeded") {
        throw new Error("expected reconfigureJobTemplateHiringProcess success");
      }

      const processAudit = await harness.findAuditEntry(process.operationId);
      expect(processAudit).toMatchObject({
        operationName: "reconfigureJobTemplateHiringProcess",
        result: "succeeded",
        resourceIds: [template.id],
      });

      const phoneScreenId = asTemplate(process.value).hiringProcess.stages[0]
        ?.id;
      const onsiteId = asTemplate(process.value).hiringProcess.stages[1]?.id;
      if (phoneScreenId === undefined || onsiteId === undefined) {
        throw new Error("expected Stages");
      }

      const rubric = await harness.application.execute(
        {
          type: "reconfigureJobTemplateEvaluationRubric",
          templateId: template.id,
          expectedVersion: 2,
          stages: [
            {
              stageId: phoneScreenId,
              criteria: [
                {
                  name: "Communication",
                  description: "Clear answers",
                },
              ],
            },
            {
              stageId: onsiteId,
              criteria: [
                {
                  name: "System design",
                  description: "Trade-off reasoning",
                },
              ],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: 1 }),
          },
        },
      );
      expect(rubric).toMatchObject({
        outcome: "succeeded",
        value: {
          evaluationRubric: {
            stages: [
              {
                stageId: phoneScreenId,
                criteria: [
                  {
                    id: "66666666-6666-4666-8666-666666666666",
                    name: "Communication",
                    description: "Clear answers",
                    position: 0,
                  },
                ],
              },
              {
                stageId: onsiteId,
                criteria: [
                  {
                    id: "77777777-7777-4777-8777-777777777777",
                    name: "System design",
                    description: "Trade-off reasoning",
                    position: 0,
                  },
                ],
              },
            ],
          },
          version: 3,
          jobSections: {
            evaluation_rubric: { status: "complete", missingFields: [] },
          },
        },
      });
      if (rubric.outcome !== "succeeded") {
        throw new Error(
          "expected reconfigureJobTemplateEvaluationRubric success",
        );
      }

      const reconfigureAgain = await harness.application.execute(
        {
          type: "reconfigureJobTemplateHiringProcess",
          templateId: template.id,
          expectedVersion: 3,
          stages: [
            { id: onsiteId, name: "Deep Onsite" },
            { name: "Offer" },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ process: 2 }),
          },
        },
      );
      expect(reconfigureAgain).toMatchObject({
        outcome: "rejected",
        code: "stage_has_criteria",
      });

      const dropCriteria = await harness.application.execute(
        {
          type: "reconfigureJobTemplateEvaluationRubric",
          templateId: template.id,
          expectedVersion: 3,
          stages: [
            { stageId: phoneScreenId, criteria: [] },
            { stageId: onsiteId, criteria: [] },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "clear" }),
          },
        },
      );
      expect(dropCriteria).toMatchObject({
        outcome: "succeeded",
        value: {
          evaluationRubric: { stages: [] },
          version: 4,
        },
      });

      const reorder = await harness.application.execute(
        {
          type: "reconfigureJobTemplateHiringProcess",
          templateId: template.id,
          expectedVersion: 4,
          stages: [
            { id: onsiteId, name: "Deep Onsite" },
            { id: phoneScreenId, name: "Phone Screen" },
            { name: "Offer" },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ process: 3 }),
          },
        },
      );
      expect(reorder).toMatchObject({
        outcome: "succeeded",
        value: {
          hiringProcess: {
            stages: [
              { id: onsiteId, name: "Deep Onsite", position: 0 },
              { id: phoneScreenId, name: "Phone Screen", position: 1 },
              { name: "Offer", position: 2 },
            ],
          },
          version: 5,
        },
      });
      if (reorder.outcome !== "succeeded") {
        throw new Error("expected reorder success");
      }
      expect(asTemplate(reorder.value).hiringProcess.stages[2]?.id).toEqual(
        expect.any(String),
      );
    } finally {
      await cleanup();
    }
  });

  run("does not mutate Jobs when a Job Template section is edited", async () => {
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

      const jobCreated = await harness.application.execute(
        { type: "createJob", title: "Live Opening" },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ createJob: 1 }),
          },
        },
      );
      expect(jobCreated.outcome).toBe("succeeded");
      if (jobCreated.outcome !== "succeeded") {
        throw new Error("expected createJob success");
      }
      const job = asJob(jobCreated.value);

      const template = await createTemplate(harness, recruiter, "Catalog item");
      const basics = await harness.application.execute(
        {
          type: "updateJobTemplateBasics",
          templateId: template.id,
          expectedVersion: 1,
          title: "Template Title",
          department: "Engineering",
          employmentType: "full_time",
          seniority: "senior",
          headcount: 1,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ templateBasics: 1 }),
          },
        },
      );
      expect(basics.outcome).toBe("succeeded");

      const jobAgain = await harness.application.query(
        { type: "getJob", jobId: job.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(jobAgain.outcome).toBe("succeeded");
      if (jobAgain.outcome !== "succeeded") {
        throw new Error("expected getJob success");
      }
      expect(asJob(jobAgain.value)).toMatchObject({
        id: job.id,
        title: "Live Opening",
        version: 1,
        department: null,
      });
    } finally {
      await cleanup();
    }
  });

  run("accepts enriched Screening Questions on Job Template Candidate Form and rejects invalid eliminatory config", async () => {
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
      const template = await createTemplate(harness, recruiter);
      const yesId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const noId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

      const enriched = await harness.application.execute(
        {
          type: "updateJobTemplateCandidateForm",
          templateId: template.id,
          expectedVersion: 1,
          screeningQuestions: [
            { prompt: "Tell us about yourself", kind: "free_text" },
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
            fingerprint: fingerprintFor({ templateCandidateForm: "enriched" }),
          },
        },
      );
      expect(enriched).toMatchObject({
        outcome: "succeeded",
        value: {
          screeningQuestions: [
            {
              prompt: "Tell us about yourself",
              position: 0,
              kind: "free_text",
            },
            {
              prompt: "Authorized to work?",
              position: 1,
              kind: "single_choice",
              options: [
                { id: yesId, label: "Yes" },
                { id: noId, label: "No" },
              ],
              eliminatory: true,
              passingOptionIds: [yesId],
            },
          ],
          version: 2,
          jobSections: {
            candidate_form: { status: "complete", missingFields: [] },
          },
        },
      });
      if (enriched.outcome !== "succeeded") {
        throw new Error("expected updateJobTemplateCandidateForm success");
      }

      const audit = await harness.findAuditEntry(enriched.operationId);
      expect(audit).toMatchObject({
        operationName: "updateJobTemplateCandidateForm",
        result: "succeeded",
        actorId: recruiter.id,
        resourceIds: [template.id],
      });

      const got = await harness.application.query(
        { type: "getJobTemplate", templateId: template.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(got).toMatchObject({
        outcome: "succeeded",
        value: {
          screeningQuestions: [
            {
              prompt: "Tell us about yourself",
              kind: "free_text",
            },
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
      });

      const invalidEliminatory = await harness.application.execute(
        {
          type: "updateJobTemplateCandidateForm",
          templateId: template.id,
          expectedVersion: 2,
          screeningQuestions: [
            {
              prompt: "Authorized to work?",
              kind: "single_choice",
              options: [
                { id: yesId, label: "Yes" },
                { id: noId, label: "No" },
              ],
              eliminatory: true,
              passingOptionIds: [],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ templateCandidateForm: "invalid" }),
          },
        },
      );
      expect(invalidEliminatory).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });
    } finally {
      await cleanup();
    }
  });

  run("replays an exact idempotent Job Template section update", async () => {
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
      const template = await createTemplate(harness, recruiter);
      const key = `key-${randomUUID()}`;
      const fingerprint = fingerprintFor({ basics: "replay" });
      const command = {
        type: "updateJobTemplateBasics" as const,
        templateId: template.id,
        expectedVersion: 1,
        title: "Staff Engineer",
        department: "Platform",
        employmentType: "contract" as const,
        seniority: "staff" as const,
        headcount: 1,
      };

      const first = await harness.application.execute(command, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency: { key, fingerprint },
      });
      expect(first).toMatchObject({
        outcome: "succeeded",
        value: { version: 2, department: "Platform" },
      });
      if (first.outcome !== "succeeded") {
        throw new Error("expected first update success");
      }

      const replay = await harness.application.execute(command, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency: { key, fingerprint },
      });
      expect(replay).toMatchObject({
        outcome: "replayed",
        operationId: first.operationId,
        value: { version: 2, department: "Platform" },
      });
    } finally {
      await cleanup();
    }
  });
});
