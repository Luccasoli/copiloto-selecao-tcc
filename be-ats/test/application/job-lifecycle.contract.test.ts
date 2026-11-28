import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isJobRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type { JobRepresentation } from "../../src/application/contracts/commands.js";

function asJob(value: unknown): JobRepresentation {
  if (!isJobRepresentation(value as JobRepresentation)) {
    throw new Error("expected JobRepresentation");
  }
  return value as JobRepresentation;
}
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";
import { screeningAnswersForQuestions } from "../support/screening-answers.js";

interface LifecycleHarness {
  application: AtsApplication;
  transactions: TransactionManager;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  countAuditEntries(): Promise<number>;
  findAuditEntry(operationId: string): Promise<{
    operationName: string;
    result: "succeeded" | "rejected";
    actorId: string;
    delegatedRecruiterId: string | null;
    correlationId: string;
    causationId: string | null;
    resourceIds: string[];
  } | null>;
}

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const LATER = new Date("2026-07-18T14:00:00.000Z");

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function fingerprintFor(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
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

async function createDraftJob(
  harness: LifecycleHarness,
  recruiter: Actor,
): Promise<{
  id: string;
  version: number;
  hiringProcess: { stages: Array<{ id: string; name: string; position: number }> };
}> {
  const created = await harness.application.execute(
    {
      type: "createJob",
      title: "Staff Engineer",
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ create: randomUUID() }),
      },
    },
  );
  if (created.outcome !== "succeeded") {
    throw new Error(`expected createJob success, got ${JSON.stringify(created)}`);
  }
  if (!isJobRepresentation(created.value)) {
    throw new Error("expected JobRepresentation");
  }
  return created.value;
}

async function fillMandatorySectionsViaCommands(input: {
  harness: LifecycleHarness;
  recruiter: Actor;
  job: JobRepresentation;
  targetHireDate?: string;
}): Promise<JobRepresentation> {
  const { harness, recruiter } = input;
  let job = input.job;
  const targetHireDate = input.targetHireDate ?? "2026-08-01";

  const execute = async (
    command: Parameters<AtsApplication["execute"]>[0],
    fingerprint: unknown,
  ): Promise<JobRepresentation> => {
    const result = await harness.application.execute(command, {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor(fingerprint),
      },
    });
    if (result.outcome !== "succeeded") {
      throw new Error(
        `expected ${command.type} success, got ${JSON.stringify(result)}`,
      );
    }
    return asJob(result.value);
  };

  job = await execute(
    {
      type: "updateJobBasics",
      jobId: job.id,
      expectedVersion: job.version,
      title: job.title,
      department: "Engineering",
      employmentType: "full_time",
      seniority: "senior",
      headcount: 1,
    },
    { section: "basics", jobId: job.id },
  );
  job = await execute(
    {
      type: "updateJobRoleDetails",
      jobId: job.id,
      expectedVersion: job.version,
      description: "Build the ATS backend.",
      responsibilities: "Own the API.",
      requirements: "TypeScript.",
    },
    { section: "role", jobId: job.id },
  );
  job = await execute(
    {
      type: "updateJobLocationWorkMode",
      jobId: job.id,
      expectedVersion: job.version,
      workMode: "remote",
    },
    { section: "location", jobId: job.id },
  );
  job = await execute(
    {
      type: "updateJobCompensation",
      jobId: job.id,
      expectedVersion: job.version,
      currency: "BRL",
      salaryMin: 10000,
      salaryMax: 20000,
      payPeriod: "monthly",
    },
    { section: "compensation", jobId: job.id },
  );
  job = await execute(
    {
      type: "updateJobRequisition",
      jobId: job.id,
      expectedVersion: job.version,
      businessJustification: "Backfill.",
      targetHireDate,
      costCenter: "ENG-100",
    },
    { section: "requisition", jobId: job.id },
  );
  job = await execute(
    {
      type: "updateJobHiringTeam",
      jobId: job.id,
      expectedVersion: job.version,
      hiringManagerName: "Ada Recruiter",
    },
    { section: "hiringTeam", jobId: job.id },
  );
  job = await execute(
    {
      type: "updateJobCandidateForm",
      jobId: job.id,
      expectedVersion: job.version,
      screeningQuestions: [{ prompt: "Are you eligible to work remotely?" }],
    },
    { section: "candidateForm", jobId: job.id },
  );
  job = await execute(
    {
      type: "reconfigureEvaluationRubric",
      jobId: job.id,
      expectedVersion: job.version,
      stages: job.hiringProcess.stages.map((stage) => ({
        stageId: stage.id,
        criteria: [
          {
            name: `Criterion for ${stage.name}`,
            description: `Evaluate ${stage.name}`,
          },
        ],
      })),
    },
    { section: "rubric", jobId: job.id },
  );

  return job;
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: LifecycleHarness;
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
      harness: LifecycleHarness;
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
])("job lifecycle commands on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("updates details, opens, closes, and reopens with audit and version bumps", async () => {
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
      const draft = await createDraftJob(harness, recruiter);
      const stageIds = draft.hiringProcess.stages.map((stage) => stage.id);

      clock = LATER;
      const updated = await harness.application.execute(
        {
          type: "updateJobDetails",
          jobId: draft.id,
          expectedVersion: 1,
          title: "Principal Engineer",
          description: "Lead the ATS backend.",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ update: 1 }),
          },
        },
      );
      expect(updated).toMatchObject({
        outcome: "succeeded",
        value: {
          id: draft.id,
          title: "Principal Engineer",
          description: "Lead the ATS backend.",
          status: "draft",
          version: 2,
          updatedAt: "2026-07-18T14:00:00.000Z",
        },
      });
      if (updated.outcome !== "succeeded") {
        throw new Error("expected updateJobDetails success");
      }
      expect(asJob(updated.value).hiringProcess.stages.map((s: { id: string }) => s.id)).toEqual(
        stageIds,
      );

      const incompleteOpen = await harness.application.execute(
        {
          type: "openJob",
          jobId: draft.id,
          expectedVersion: 2,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ open: "incomplete" }),
          },
        },
      );
      expect(incompleteOpen).toMatchObject({
        outcome: "rejected",
        code: "job_incomplete",
      });

      await completeStoredDraftJob({
        transactions: harness.transactions,
        jobId: draft.id,
      });

      const opened = await harness.application.execute(
        {
          type: "openJob",
          jobId: draft.id,
          expectedVersion: 2,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ open: 1 }),
          },
        },
      );
      expect(opened).toMatchObject({
        outcome: "succeeded",
        value: { status: "open", version: 3 },
      });

      const closed = await harness.application.execute(
        {
          type: "closeJob",
          jobId: draft.id,
          expectedVersion: 3,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ close: 1 }),
          },
        },
      );
      expect(closed).toMatchObject({
        outcome: "succeeded",
        value: { status: "closed", version: 4 },
      });

      const reopened = await harness.application.execute(
        {
          type: "reopenJob",
          jobId: draft.id,
          expectedVersion: 4,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ reopen: 1 }),
          },
        },
      );
      expect(reopened).toMatchObject({
        outcome: "succeeded",
        value: { status: "open", version: 5 },
      });
      if (reopened.outcome !== "succeeded") {
        throw new Error("expected reopenJob success");
      }

      const audit = await harness.findAuditEntry(reopened.operationId);
      expect(audit).toMatchObject({
        operationName: "reopenJob",
        result: "succeeded",
        actorId: recruiter.id,
        resourceIds: [draft.id],
      });

      const detail = await harness.application.query(
        { type: "getJob", jobId: draft.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(detail).toMatchObject({
        outcome: "succeeded",
        value: {
          title: "Principal Engineer",
          status: "open",
          version: 5,
        },
      });
    } finally {
      await cleanup();
    }
  });

  run("rejects invalid transitions, version conflicts, and replays idempotently", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const draft = await createDraftJob(harness, recruiter);

      const invalidClose = await harness.application.execute(
        {
          type: "closeJob",
          jobId: draft.id,
          expectedVersion: 1,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ close: "draft" }),
          },
        },
      );
      expect(invalidClose).toMatchObject({
        outcome: "rejected",
        code: "invalid_status_transition",
      });
      expect(await harness.countAuditEntries()).toBe(2);

      const staleOpen = await harness.application.execute(
        {
          type: "openJob",
          jobId: draft.id,
          expectedVersion: 99,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ open: "stale" }),
          },
        },
      );
      expect(staleOpen).toMatchObject({
        outcome: "rejected",
        code: "version_conflict",
      });

      const key = `key-${randomUUID()}`;
      const fingerprint = fingerprintFor({ open: "once" });
      await completeStoredDraftJob({
        transactions: harness.transactions,
        jobId: draft.id,
      });
      const first = await harness.application.execute(
        {
          type: "openJob",
          jobId: draft.id,
          expectedVersion: 1,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: { key, fingerprint },
        },
      );
      expect(first.outcome).toBe("succeeded");
      if (first.outcome !== "succeeded") {
        throw new Error("expected open");
      }
      const auditsAfterOpen = await harness.countAuditEntries();

      const replay = await harness.application.execute(
        {
          type: "openJob",
          jobId: draft.id,
          expectedVersion: 1,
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
      expect(await harness.countAuditEntries()).toBe(auditsAfterOpen);

      const repeatedOpen = await harness.application.execute(
        {
          type: "openJob",
          jobId: draft.id,
          expectedVersion: 2,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ open: "again" }),
          },
        },
      );
      expect(repeatedOpen).toMatchObject({
        outcome: "rejected",
        code: "invalid_status_transition",
      });
    } finally {
      await cleanup();
    }
  });

  run("fills all Job Sections via commands, opens, and guards post-open edits", async () => {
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
      const draft = asJob(await createDraftJob(harness, recruiter));

      clock = LATER;
      const pastHire = await fillMandatorySectionsViaCommands({
        harness,
        recruiter,
        job: draft,
        targetHireDate: "2026-07-17",
      });
      const rejectedPast = await harness.application.execute(
        {
          type: "openJob",
          jobId: pastHire.id,
          expectedVersion: pastHire.version,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ open: "past" }),
          },
        },
      );
      expect(rejectedPast).toMatchObject({
        outcome: "rejected",
        code: "past_target_hire_date",
      });

      const completeResult = await harness.application.execute(
        {
          type: "updateJobRequisition",
          jobId: pastHire.id,
          expectedVersion: pastHire.version,
          businessJustification: "Backfill.",
          targetHireDate: "2026-08-01",
          costCenter: "ENG-100",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ requisition: "fixed" }),
          },
        },
      );
      expect(completeResult.outcome).toBe("succeeded");
      if (completeResult.outcome !== "succeeded") {
        throw new Error("expected requisition fix");
      }
      const complete = asJob(completeResult.value);
      expect(complete.jobSections).toMatchObject({
        basics: { status: "complete", missingFields: [] },
        role_details: { status: "complete", missingFields: [] },
        location_work_mode: { status: "complete", missingFields: [] },
        compensation: { status: "complete", missingFields: [] },
        requisition: { status: "complete", missingFields: [] },
        hiring_team: { status: "complete", missingFields: [] },
        candidate_form: { status: "complete", missingFields: [] },
        hiring_process: { status: "complete", missingFields: [] },
        evaluation_rubric: { status: "complete", missingFields: [] },
      });

      const opened = await harness.application.execute(
        {
          type: "openJob",
          jobId: complete.id,
          expectedVersion: complete.version,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ open: "complete" }),
          },
        },
      );
      expect(opened).toMatchObject({
        outcome: "succeeded",
        value: { status: "open" },
      });
      if (opened.outcome !== "succeeded") {
        throw new Error("expected openJob success");
      }
      const openJobRep = asJob(opened.value);
      expect(openJobRep.jobSections).toMatchObject({
        basics: { status: "complete", missingFields: [] },
        evaluation_rubric: { status: "complete", missingFields: [] },
      });

      const postOpenBasics = await harness.application.execute(
        {
          type: "updateJobBasics",
          jobId: openJobRep.id,
          expectedVersion: openJobRep.version,
          title: "Principal Engineer",
          department: "Platform",
          employmentType: "full_time",
          seniority: "principal",
          headcount: 2,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ postOpen: "basics" }),
          },
        },
      );
      expect(postOpenBasics).toMatchObject({
        outcome: "succeeded",
        value: {
          status: "open",
          title: "Principal Engineer",
          department: "Platform",
          jobSections: {
            basics: { status: "complete", missingFields: [] },
          },
        },
      });
      if (postOpenBasics.outcome !== "succeeded") {
        throw new Error("expected post-open basics update");
      }
      const afterEdit = asJob(postOpenBasics.value);

      const clearMandatory = await harness.application.execute(
        {
          type: "updateJobBasics",
          jobId: afterEdit.id,
          expectedVersion: afterEdit.version,
          title: "Principal Engineer",
          department: "   ",
          employmentType: "full_time",
          seniority: "principal",
          headcount: 2,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ postOpen: "clear" }),
          },
        },
      );
      expect(clearMandatory).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const breakCompensation = await harness.application.execute(
        {
          type: "updateJobCompensation",
          jobId: afterEdit.id,
          expectedVersion: afterEdit.version,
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
            fingerprint: fingerprintFor({ postOpen: "range" }),
          },
        },
      );
      expect(breakCompensation).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const getAfterReject = await harness.application.query(
        { type: "getJob", jobId: afterEdit.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(getAfterReject).toMatchObject({
        outcome: "succeeded",
        value: {
          version: afterEdit.version,
          salaryMin: 10000,
          salaryMax: 20000,
          jobSections: {
            compensation: { status: "complete", missingFields: [] },
          },
        },
      });

      const candidate = await harness.application.execute(
        {
          type: "createCandidate",
          name: "Ada Lovelace",
          email: `ada-${randomUUID()}@example.com`,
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
        throw new Error("expected createCandidate");
      }

      const application = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: (candidate.value as { id: string }).id,
          jobId: afterEdit.id,
          resumeSnapshot: "resume",
          screeningAnswers: screeningAnswersForQuestions(
            afterEdit.screeningQuestions,
          ),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ application: true }),
          },
        },
      );
      expect(application.outcome).toBe("succeeded");
      if (application.outcome !== "succeeded") {
        throw new Error("expected createApplication");
      }

      const frozenJob = await harness.application.query(
        { type: "getJob", jobId: afterEdit.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(frozenJob.outcome).toBe("succeeded");
      if (frozenJob.outcome !== "succeeded") {
        throw new Error("expected getJob");
      }
      const frozen = asJob(frozenJob.value);

      const reconfigureProcess = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: frozen.id,
          expectedVersion: frozen.version,
          stages: [{ name: "Only Stage" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ freeze: "process" }),
          },
        },
      );
      expect(reconfigureProcess).toMatchObject({
        outcome: "rejected",
        code: "configuration_frozen",
      });

      const reconfigureRubric = await harness.application.execute(
        {
          type: "reconfigureEvaluationRubric",
          jobId: frozen.id,
          expectedVersion: frozen.version,
          stages: frozen.hiringProcess.stages.map((stage) => ({
            stageId: stage.id,
            criteria: [{ name: "New", description: "New criterion" }],
          })),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ freeze: "rubric" }),
          },
        },
      );
      expect(reconfigureRubric).toMatchObject({
        outcome: "rejected",
        code: "configuration_frozen",
      });
    } finally {
      await cleanup();
    }
  });
});
