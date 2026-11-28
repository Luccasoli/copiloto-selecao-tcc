import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isJobRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type { JobRepresentation } from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { fingerprintFor } from "../support/complete-job.js";

interface SectionsHarness {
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

async function createDraft(
  harness: SectionsHarness,
  recruiter: Actor,
): Promise<JobRepresentation> {
  const created = await harness.application.execute(
    { type: "createJob", title: "Staff Engineer" },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ create: "draft" }),
      },
    },
  );
  expect(created.outcome).toBe("succeeded");
  if (created.outcome !== "succeeded") {
    throw new Error("expected createJob success");
  }
  return asJob(created.value);
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: SectionsHarness;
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
      harness: SectionsHarness;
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
])("update Job Sections on $name", ({ name, create }) => {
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
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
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
      const draft = await createDraft(harness, recruiter);

      clock = LATER;
      const basics = await harness.application.execute(
        {
          type: "updateJobBasics",
          jobId: draft.id,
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
        operationId: "66666666-6666-4666-8666-666666666666",
        value: {
          id: draft.id,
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
        throw new Error("expected updateJobBasics success");
      }

      const basicsAudit = await harness.findAuditEntry(basics.operationId);
      expect(basicsAudit).toMatchObject({
        operationName: "updateJobBasics",
        result: "succeeded",
        actorId: recruiter.id,
        resourceIds: [draft.id],
      });

      const roleDetails = await harness.application.execute(
        {
          type: "updateJobRoleDetails",
          jobId: draft.id,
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
        operationId: "77777777-7777-4777-8777-777777777777",
        value: {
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
      if (roleDetails.outcome !== "succeeded") {
        throw new Error("expected updateJobRoleDetails success");
      }

      const roleAudit = await harness.findAuditEntry(roleDetails.operationId);
      expect(roleAudit).toMatchObject({
        operationName: "updateJobRoleDetails",
        result: "succeeded",
        actorId: recruiter.id,
        resourceIds: [draft.id],
      });

      const conflict = await harness.application.execute(
        {
          type: "updateJobBasics",
          jobId: draft.id,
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
          type: "updateJobRoleDetails",
          jobId: "99999999-9999-4999-8999-999999999999",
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
        code: "job_not_found",
      });

      const key = `key-${randomUUID()}`;
      const fingerprint = fingerprintFor({ basics: "replay" });
      const first = await harness.application.execute(
        {
          type: "updateJobBasics",
          jobId: draft.id,
          expectedVersion: 3,
          title: "Staff Engineer",
          department: "Platform",
          employmentType: "contract",
          seniority: "staff",
          headcount: 1,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: { key, fingerprint },
        },
      );
      expect(first).toMatchObject({
        outcome: "succeeded",
        value: {
          department: "Platform",
          employmentType: "contract",
          seniority: "staff",
          headcount: 1,
          version: 4,
        },
      });
      if (first.outcome !== "succeeded") {
        throw new Error("expected replay source success");
      }

      const replay = await harness.application.execute(
        {
          type: "updateJobBasics",
          jobId: draft.id,
          expectedVersion: 3,
          title: "Staff Engineer",
          department: "Platform",
          employmentType: "contract",
          seniority: "staff",
          headcount: 1,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: { key, fingerprint },
        },
      );
      expect(replay).toEqual({
        outcome: "replayed",
        operationId: first.operationId,
        value: first.value,
      });
    } finally {
      await cleanup();
    }
  });

  run("updates Location & work mode and Compensation with completeness, audit, and concurrency", async () => {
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
      const draft = await createDraft(harness, recruiter);

      clock = LATER;
      const location = await harness.application.execute(
        {
          type: "updateJobLocationWorkMode",
          jobId: draft.id,
          expectedVersion: 1,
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
        operationId: "66666666-6666-4666-8666-666666666666",
        value: {
          id: draft.id,
          workMode: "hybrid",
          location: "São Paulo",
          timezone: "America/Sao_Paulo",
          version: 2,
          updatedAt: "2026-07-18T14:00:00.000Z",
          jobSections: {
            location_work_mode: { status: "complete", missingFields: [] },
          },
        },
      });
      if (location.outcome !== "succeeded") {
        throw new Error("expected updateJobLocationWorkMode success");
      }

      const locationAudit = await harness.findAuditEntry(location.operationId);
      expect(locationAudit).toMatchObject({
        operationName: "updateJobLocationWorkMode",
        result: "succeeded",
        actorId: recruiter.id,
        resourceIds: [draft.id],
      });

      const compensation = await harness.application.execute(
        {
          type: "updateJobCompensation",
          jobId: draft.id,
          expectedVersion: 2,
          currency: "BRL",
          salaryMin: 10000,
          salaryMax: 20000,
          payPeriod: "monthly",
          benefitsSummary: "Health plan",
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
        operationId: "77777777-7777-4777-8777-777777777777",
        value: {
          currency: "BRL",
          salaryMin: 10000,
          salaryMax: 20000,
          payPeriod: "monthly",
          benefitsSummary: "Health plan",
          version: 3,
          jobSections: {
            compensation: { status: "complete", missingFields: [] },
            location_work_mode: { status: "complete", missingFields: [] },
          },
        },
      });
      if (compensation.outcome !== "succeeded") {
        throw new Error("expected updateJobCompensation success");
      }

      const compensationAudit = await harness.findAuditEntry(
        compensation.operationId,
      );
      expect(compensationAudit).toMatchObject({
        operationName: "updateJobCompensation",
        result: "succeeded",
        actorId: recruiter.id,
        resourceIds: [draft.id],
      });

      const invalidLocation = await harness.application.execute(
        {
          type: "updateJobLocationWorkMode",
          jobId: draft.id,
          expectedVersion: 3,
          workMode: "onsite",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ location: "invalid" }),
          },
        },
      );
      expect(invalidLocation).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const conflict = await harness.application.execute(
        {
          type: "updateJobCompensation",
          jobId: draft.id,
          expectedVersion: 2,
          currency: "USD",
          salaryMin: 1,
          salaryMax: 2,
          payPeriod: "yearly",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ compensation: "conflict" }),
          },
        },
      );
      expect(conflict).toMatchObject({
        outcome: "rejected",
        code: "version_conflict",
      });

      const invalidRange = await harness.application.execute(
        {
          type: "updateJobCompensation",
          jobId: draft.id,
          expectedVersion: 3,
          currency: "BRL",
          salaryMin: 20000,
          salaryMax: 10000,
          payPeriod: "monthly",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ compensation: "range" }),
          },
        },
      );
      expect(invalidRange).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const stillComplete = await harness.application.execute(
        {
          type: "updateJobLocationWorkMode",
          jobId: draft.id,
          expectedVersion: 3,
          workMode: "remote",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ location: "remote" }),
          },
        },
      );
      expect(stillComplete).toMatchObject({
        outcome: "succeeded",
        value: {
          workMode: "remote",
          location: "São Paulo",
          timezone: "America/Sao_Paulo",
          version: 4,
          currency: "BRL",
          salaryMin: 10000,
          salaryMax: 20000,
          jobSections: {
            location_work_mode: { status: "complete", missingFields: [] },
            compensation: { status: "complete", missingFields: [] },
          },
        },
      });
    } finally {
      await cleanup();
    }
  });

  run("updates Requisition and Hiring team with completeness, audit, and concurrency", async () => {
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
      const draft = await createDraft(harness, recruiter);

      clock = LATER;
      const requisition = await harness.application.execute(
        {
          type: "updateJobRequisition",
          jobId: draft.id,
          expectedVersion: 1,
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
        operationId: "66666666-6666-4666-8666-666666666666",
        value: {
          id: draft.id,
          businessJustification: "Backfill for attrition.",
          targetHireDate: "2026-09-01",
          costCenter: "ENG-200",
          version: 2,
          updatedAt: "2026-07-18T14:00:00.000Z",
          jobSections: {
            requisition: { status: "complete", missingFields: [] },
          },
        },
      });
      if (requisition.outcome !== "succeeded") {
        throw new Error("expected updateJobRequisition success");
      }

      const requisitionAudit = await harness.findAuditEntry(
        requisition.operationId,
      );
      expect(requisitionAudit).toMatchObject({
        operationName: "updateJobRequisition",
        result: "succeeded",
        actorId: recruiter.id,
        resourceIds: [draft.id],
      });

      const hiringTeam = await harness.application.execute(
        {
          type: "updateJobHiringTeam",
          jobId: draft.id,
          expectedVersion: 2,
          hiringManagerName: "Jordan Manager",
          backupRecruiterNote: "Covered by Sam while Jordan is OOO.",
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
        operationId: "77777777-7777-4777-8777-777777777777",
        value: {
          hiringManagerName: "Jordan Manager",
          backupRecruiterNote: "Covered by Sam while Jordan is OOO.",
          version: 3,
          jobSections: {
            hiring_team: { status: "complete", missingFields: [] },
            requisition: { status: "complete", missingFields: [] },
          },
        },
      });
      if (hiringTeam.outcome !== "succeeded") {
        throw new Error("expected updateJobHiringTeam success");
      }

      const hiringTeamAudit = await harness.findAuditEntry(
        hiringTeam.operationId,
      );
      expect(hiringTeamAudit).toMatchObject({
        operationName: "updateJobHiringTeam",
        result: "succeeded",
        actorId: recruiter.id,
        resourceIds: [draft.id],
      });

      const emptyRequisition = await harness.application.execute(
        {
          type: "updateJobRequisition",
          jobId: draft.id,
          expectedVersion: 3,
          businessJustification: "   ",
          targetHireDate: "2026-09-01",
          costCenter: "ENG-200",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ requisition: "empty" }),
          },
        },
      );
      expect(emptyRequisition).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const conflict = await harness.application.execute(
        {
          type: "updateJobHiringTeam",
          jobId: draft.id,
          expectedVersion: 2,
          hiringManagerName: "Someone Else",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ hiringTeam: "conflict" }),
          },
        },
      );
      expect(conflict).toMatchObject({
        outcome: "rejected",
        code: "version_conflict",
      });

      const hiringTeamWithoutNote = await harness.application.execute(
        {
          type: "updateJobHiringTeam",
          jobId: draft.id,
          expectedVersion: 3,
          hiringManagerName: "Alex Hiring",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ hiringTeam: "no-note" }),
          },
        },
      );
      expect(hiringTeamWithoutNote).toMatchObject({
        outcome: "succeeded",
        value: {
          hiringManagerName: "Alex Hiring",
          backupRecruiterNote: "Covered by Sam while Jordan is OOO.",
          version: 4,
          businessJustification: "Backfill for attrition.",
          jobSections: {
            hiring_team: { status: "complete", missingFields: [] },
            requisition: { status: "complete", missingFields: [] },
          },
        },
      });
    } finally {
      await cleanup();
    }
  });

  run("updates Candidate form with Screening Questions, audit, and concurrency", async () => {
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
      "10101010-1010-4101-8101-101010101010",
      "12121212-1212-4121-8121-121212121212",
      "13131313-1313-4131-8131-131313131313",
      "14141414-1414-4141-8141-141414141414",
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
      const draft = await createDraft(harness, recruiter);

      clock = LATER;
      const candidateForm = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: draft.id,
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
        operationId: "88888888-8888-4888-8888-888888888888",
        value: {
          id: draft.id,
          screeningQuestions: [
            {
              id: "66666666-6666-4666-8666-666666666666",
              prompt: "Are you authorized to work?",
              position: 0,
              kind: "free_text",
            },
            {
              id: "77777777-7777-4777-8777-777777777777",
              prompt: "Years of TypeScript experience?",
              position: 1,
              kind: "free_text",
            },
          ],
          version: 2,
          updatedAt: "2026-07-18T14:00:00.000Z",
          jobSections: {
            candidate_form: { status: "complete", missingFields: [] },
          },
        },
      });
      if (candidateForm.outcome !== "succeeded") {
        throw new Error("expected updateJobCandidateForm success");
      }

      const audit = await harness.findAuditEntry(candidateForm.operationId);
      expect(audit).toMatchObject({
        operationName: "updateJobCandidateForm",
        result: "succeeded",
        actorId: recruiter.id,
        resourceIds: [draft.id],
      });

      const empty = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: draft.id,
          expectedVersion: 2,
          screeningQuestions: [],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ candidateForm: "empty" }),
          },
        },
      );
      expect(empty).toMatchObject({
        outcome: "succeeded",
        value: {
          screeningQuestions: [],
          version: 3,
          jobSections: {
            candidate_form: { status: "complete", missingFields: [] },
          },
        },
      });

      const blank = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: draft.id,
          expectedVersion: 3,
          screeningQuestions: [{ prompt: "   " }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ candidateForm: "blank" }),
          },
        },
      );
      expect(blank).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const conflict = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: draft.id,
          expectedVersion: 1,
          screeningQuestions: [{ prompt: "Stale" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ candidateForm: "conflict" }),
          },
        },
      );
      expect(conflict).toMatchObject({
        outcome: "rejected",
        code: "version_conflict",
      });

      const yesId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const noId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      const enriched = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: draft.id,
          expectedVersion: 3,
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
            fingerprint: fingerprintFor({ candidateForm: "enriched" }),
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
          version: 4,
          jobSections: {
            candidate_form: { status: "complete", missingFields: [] },
          },
        },
      });

      const invalidEliminatory = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: draft.id,
          expectedVersion: 4,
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
            fingerprint: fingerprintFor({ candidateForm: "invalid" }),
          },
        },
      );
      expect(invalidEliminatory).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const replaced = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: draft.id,
          expectedVersion: 4,
          screeningQuestions: [{ prompt: "Only question left" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ candidateForm: "replace" }),
          },
        },
      );
      expect(replaced).toMatchObject({
        outcome: "succeeded",
        value: {
          screeningQuestions: [
            {
              prompt: "Only question left",
              position: 0,
              kind: "free_text",
            },
          ],
          version: 5,
          jobSections: {
            candidate_form: { status: "complete", missingFields: [] },
          },
        },
      });
    } finally {
      await cleanup();
    }
  });
});
