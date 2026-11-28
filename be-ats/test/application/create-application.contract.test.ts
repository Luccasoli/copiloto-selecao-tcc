import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isApplicationDetailRepresentation,
  isApplicationRepresentation,
  isApplicationStatusChangeRepresentation,
  isJobRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type {
  ApplicationDetailRepresentation,
  ApplicationRepresentation,
  ApplicationStatusChangeRepresentation,
  JobRepresentation,
} from "../../src/application/contracts/commands.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";
import {
  screeningAnswerSnapshotsForQuestions,
  screeningAnswersForQuestions,
} from "../support/screening-answers.js";

interface ApplicationHarness {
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
  findAuditPayload(operationId: string): Promise<unknown>;
}

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const LATER = new Date("2026-07-18T14:00:00.000Z");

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

function asApplicationDetail(value: unknown): ApplicationDetailRepresentation {
  if (
    !isApplicationDetailRepresentation(
      value,
    )
  ) {
    throw new Error("expected ApplicationDetailRepresentation");
  }
  return value;
}

function asStatusChange(
  value: unknown,
): ApplicationStatusChangeRepresentation {
  if (
    !isApplicationStatusChangeRepresentation(
      value as ApplicationStatusChangeRepresentation,
    )
  ) {
    throw new Error("expected ApplicationStatusChangeRepresentation");
  }
  return value as ApplicationStatusChangeRepresentation;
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

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
    }): Promise<{
      harness: ApplicationHarness;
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
      harness: ApplicationHarness;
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
])("createApplication on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  run("creates an active Application, freezes Job, and audits without Resume Snapshot", async () => {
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
      "12121212-1212-4121-8121-121212121212",
      "13131313-1313-4131-8131-131313131313",
      "14141414-1414-4141-8141-141414141414",
      "15151515-1515-4151-8151-151515151515",
      "16161616-1616-4161-8161-161616161616",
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

      const prepared = await prepareOpenJobWithRubric(harness, recruiter);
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
        throw new Error("expected candidate");
      }

      clock = LATER;
      const resumeSnapshot = "SENSITIVE_RESUME_CONTENT_DO_NOT_AUDIT";
      const correlationId = randomUUID();
      const screeningAnswers = screeningAnswersForQuestions(
        prepared.screeningQuestions,
      );
      const created = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.value.id,
          jobId: prepared.jobId,
          resumeSnapshot,
          screeningAnswers,
        },
        {
          actor: recruiter,
          correlationId,
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ createApplication: true }),
          },
        },
      );

      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error(`expected success, got ${JSON.stringify(created)}`);
      }

      const application = asApplication(created.value);
      expect(application).toMatchObject({
        candidateId: candidate.value.id,
        jobId: prepared.jobId,
        resumeSnapshot,
        status: "active",
        currentStageId: prepared.firstStageId,
        screeningAnswers,
        version: 1,
        createdAt: LATER.toISOString(),
        updatedAt: LATER.toISOString(),
      });
      expect(application.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );

      const jobDetail = await harness.application.query(
        { type: "getJob", jobId: prepared.jobId },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(jobDetail.outcome).toBe("succeeded");
      if (jobDetail.outcome !== "succeeded") {
        throw new Error("expected job detail");
      }
      const job = asJob(jobDetail.value);
      expect(job.version).toBe(prepared.versionBeforeCreate + 1);
      expect(job.screeningQuestions.length).toBeGreaterThanOrEqual(1);
      expect(application.screeningAnswers).toEqual(
        screeningAnswerSnapshotsForQuestions(prepared.screeningQuestions),
      );

      const reconfigure = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: prepared.jobId,
          expectedVersion: job.version,
          stages: [{ name: "Only Stage" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ reconfigure: true }),
          },
        },
      );
      expect(reconfigure).toMatchObject({
        outcome: "rejected",
        code: "configuration_frozen",
      });

      const audit = await harness.findAuditEntry(created.operationId);
      expect(audit).toMatchObject({
        operationName: "createApplication",
        result: "succeeded",
        actorId: recruiter.id,
        correlationId,
      });
      expect(audit?.resourceIds).toEqual(
        expect.arrayContaining([application.id, prepared.jobId, candidate.value.id]),
      );
      const payload = await harness.findAuditPayload(created.operationId);
      expect(JSON.stringify(payload)).not.toContain(resumeSnapshot);
    } finally {
      await cleanup();
    }
  });

  run("rejects closed Job, incomplete rubric, and duplicate Candidate–Job", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const prepared = await prepareOpenJobWithRubric(
        harness,
        recruiter,
      );
      const candidate = await createTestCandidate(
        harness.application,
        recruiter,
        "ada@example.com",
      );

      const closed = await harness.application.execute(
        {
          type: "closeJob",
          jobId: prepared.jobId,
          expectedVersion: prepared.versionBeforeCreate,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ close: true }),
          },
        },
      );
      expect(closed.outcome).toBe("succeeded");

      const onClosed = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: prepared.jobId,
          resumeSnapshot: "resume",
          screeningAnswers: screeningAnswersForQuestions(
            prepared.screeningQuestions,
          ),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ closed: true }),
          },
        },
      );
      expect(onClosed).toMatchObject({
        outcome: "rejected",
        code: "job_not_open",
      });

      const incompleteJob = await prepareOpenJobWithoutRubric(
        harness,
        recruiter,
      );
      const incomplete = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: incompleteJob.jobId,
          resumeSnapshot: "resume",
          screeningAnswers: screeningAnswersForQuestions(
            incompleteJob.screeningQuestions,
          ),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ incomplete: true }),
          },
        },
      );
      expect(incomplete).toMatchObject({
        outcome: "rejected",
        code: "incomplete_rubric",
      });

      const incompleteDetail = await harness.application.query(
        { type: "getJob", jobId: incompleteJob.jobId },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(incompleteDetail.outcome).toBe("succeeded");
      if (incompleteDetail.outcome !== "succeeded") {
        throw new Error("expected incomplete job detail");
      }
      expect(asJob(incompleteDetail.value).version).toBe(
        incompleteJob.versionBeforeCreate,
      );

      const incompleteJobDetail = asJob(incompleteDetail.value);
      const reconfigureStillAllowed = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: incompleteJob.jobId,
          expectedVersion: incompleteJob.versionBeforeCreate,
          stages: incompleteJobDetail.hiringProcess.stages.map((stage, index) =>
            index === 0
              ? { id: stage.id, name: "Still Configurable" }
              : { id: stage.id, name: stage.name },
          ),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ stillConfigurable: true }),
          },
        },
      );
      expect(reconfigureStillAllowed.outcome).toBe("succeeded");

      const reopened = await harness.application.execute(
        {
          type: "reopenJob",
          jobId: prepared.jobId,
          expectedVersion: prepared.versionBeforeCreate + 1,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ reopen: true }),
          },
        },
      );
      expect(reopened.outcome).toBe("succeeded");

      const first = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: prepared.jobId,
          resumeSnapshot: "first resume",
          screeningAnswers: screeningAnswersForQuestions(
            prepared.screeningQuestions,
          ),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ first: true }),
          },
        },
      );
      expect(first.outcome).toBe("succeeded");

      const duplicate = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: prepared.jobId,
          resumeSnapshot: "second resume",
          screeningAnswers: screeningAnswersForQuestions(
            prepared.screeningQuestions,
          ),
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ duplicate: true }),
          },
        },
      );
      expect(duplicate).toMatchObject({
        outcome: "rejected",
        code: "application_conflict",
      });
    } finally {
      await cleanup();
    }
  });

  run("serializes concurrent first Applications so only one freezes and duplicates conflict", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const prepared = await prepareOpenJobWithRubric(
        harness,
        recruiter,
      );
      const candidateA = await createTestCandidate(
        harness.application,
        recruiter,
        "a@example.com",
      );
      const candidateB = await createTestCandidate(
        harness.application,
        recruiter,
        "b@example.com",
      );

      const [first, second] = await Promise.all([
        harness.application.execute(
          {
            type: "createApplication",
            candidateId: candidateA.id,
            jobId: prepared.jobId,
            resumeSnapshot: "resume A",
            screeningAnswers: screeningAnswersForQuestions(
              prepared.screeningQuestions,
            ),
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ race: "a" }),
            },
          },
        ),
        harness.application.execute(
          {
            type: "createApplication",
            candidateId: candidateB.id,
            jobId: prepared.jobId,
            resumeSnapshot: "resume B",
            screeningAnswers: screeningAnswersForQuestions(
              prepared.screeningQuestions,
            ),
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ race: "b" }),
            },
          },
        ),
      ]);

      expect(
        [first, second].filter((result) => result.outcome === "succeeded"),
      ).toHaveLength(2);

      const jobDetail = await harness.application.query(
        { type: "getJob", jobId: prepared.jobId },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(jobDetail.outcome).toBe("succeeded");
      if (jobDetail.outcome !== "succeeded") {
        throw new Error("expected job");
      }
      expect(asJob(jobDetail.value).version).toBe(
        prepared.versionBeforeCreate + 1,
      );

      const samePairJob = await prepareOpenJobWithRubric(
        harness,
        recruiter,
      );
      const sameCandidate = await createTestCandidate(
        harness.application,
        recruiter,
        "same@example.com",
      );
      const samePair = await Promise.all([
        harness.application.execute(
          {
            type: "createApplication",
            candidateId: sameCandidate.id,
            jobId: samePairJob.jobId,
            resumeSnapshot: "first attempt",
            screeningAnswers: screeningAnswersForQuestions(
              samePairJob.screeningQuestions,
            ),
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ same: "a" }),
            },
          },
        ),
        harness.application.execute(
          {
            type: "createApplication",
            candidateId: sameCandidate.id,
            jobId: samePairJob.jobId,
            resumeSnapshot: "second attempt",
            screeningAnswers: screeningAnswersForQuestions(
              samePairJob.screeningQuestions,
            ),
          },
          {
            actor: recruiter,
            correlationId: randomUUID(),
            idempotency: {
              key: `key-${randomUUID()}`,
              fingerprint: fingerprintFor({ same: "b" }),
            },
          },
        ),
      ]);
      const sameSuccesses = samePair.filter(
        (result) => result.outcome === "succeeded",
      );
      const sameConflicts = samePair.filter(
        (result) =>
          result.outcome === "rejected" &&
          result.code === "application_conflict",
      );
      expect(sameSuccesses).toHaveLength(1);
      expect(sameConflicts).toHaveLength(1);
    } finally {
      await cleanup();
    }
  });

  run("replays identical createApplication idempotency without a second Audit Entry", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });
      const prepared = await prepareOpenJobWithRubric(
        harness,
        recruiter,
      );
      const candidate = await createTestCandidate(
        harness.application,
        recruiter,
        "ada@example.com",
      );

      const command = {
        type: "createApplication" as const,
        candidateId: candidate.id,
        jobId: prepared.jobId,
        resumeSnapshot: "resume",
        screeningAnswers: screeningAnswersForQuestions(
          prepared.screeningQuestions,
        ),
      };
      const idempotency = {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor(command),
      };

      const first = await harness.application.execute(command, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency,
      });
      expect(first.outcome).toBe("succeeded");
      const auditCount = await harness.countAuditEntries();

      const replay = await harness.application.execute(command, {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency,
      });
      expect(replay.outcome).toBe("replayed");
      if (first.outcome !== "succeeded" || replay.outcome !== "replayed") {
        throw new Error("expected replay");
      }
      expect(replay.operationId).toBe(first.operationId);
      expect(replay.value).toEqual(first.value);
      expect(await harness.countAuditEntries()).toBe(auditCount);
    } finally {
      await cleanup();
    }
  });

  run("requires screening answers matching free_text and single_choice Candidate Form", async () => {
    const { harness, cleanup } = await create();
    try {
      const recruiter = await harness.provisionActor({
        type: "recruiter",
        displayName: "Ada Recruiter",
        active: true,
        token: `token-${randomUUID()}`,
      });

      const created = await harness.application.execute(
        {
          type: "createJob",
          title: "Screening Answers Job",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ createJob: "screening" }),
          },
        },
      );
      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error("expected createJob");
      }
      let job = asJob(created.value);

      const withRubric = await harness.application.execute(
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
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "screening" }),
          },
        },
      );
      expect(withRubric.outcome).toBe("succeeded");
      if (withRubric.outcome !== "succeeded") {
        throw new Error("expected rubric");
      }
      job = asJob(withRubric.value);

      const yesId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const noId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      const form = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: job.id,
          expectedVersion: job.version,
          screeningQuestions: [
            { prompt: "Why this role?", kind: "free_text" },
            {
              prompt: "Authorized to work?",
              kind: "single_choice",
              options: [
                { id: yesId, label: "Yes" },
                { id: noId, label: "No" },
              ],
              eliminatory: false,
              passingOptionIds: [],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ form: "screening" }),
          },
        },
      );
      expect(form.outcome).toBe("succeeded");
      if (form.outcome !== "succeeded") {
        throw new Error("expected updateJobCandidateForm");
      }
      job = asJob(form.value);

      await completeStoredDraftJob({
        transactions: harness.transactions,
        jobId: job.id,
      });

      const opened = await harness.application.execute(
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
            fingerprint: fingerprintFor({ open: "screening" }),
          },
        },
      );
      expect(opened.outcome).toBe("succeeded");
      if (opened.outcome !== "succeeded") {
        throw new Error("expected openJob");
      }
      job = asJob(opened.value);

      const freeText = job.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const choice = job.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (freeText === undefined || choice === undefined) {
        throw new Error("expected free_text and single_choice questions");
      }
      const optionYes = choice.options[0];
      if (optionYes === undefined) {
        throw new Error("expected choice option");
      }

      const candidate = await createTestCandidate(
        harness.application,
        recruiter,
        "screening@example.com",
      );

      const validAnswers = screeningAnswersForQuestions(job.screeningQuestions);
      const validSnapshots = screeningAnswerSnapshotsForQuestions(
        job.screeningQuestions,
      );

      const missing = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: job.id,
          resumeSnapshot: "resume",
          screeningAnswers: [
            { questionId: freeText.id, text: "Growth" },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ missing: true }),
          },
        },
      );
      expect(missing).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const extra = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: job.id,
          resumeSnapshot: "resume",
          screeningAnswers: [
            ...validAnswers,
            {
              questionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
              text: "extra",
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ extra: true }),
          },
        },
      );
      expect(extra).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const duplicate = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: job.id,
          resumeSnapshot: "resume",
          screeningAnswers: [
            { questionId: freeText.id, text: "ok" },
            { questionId: freeText.id, text: "dup" },
            { questionId: choice.id, optionId: optionYes.id },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ duplicateAnswers: true }),
          },
        },
      );
      expect(duplicate).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const blank = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: job.id,
          resumeSnapshot: "resume",
          screeningAnswers: [
            { questionId: freeText.id, text: "   " },
            { questionId: choice.id, optionId: optionYes.id },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ blank: true }),
          },
        },
      );
      expect(blank).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const unknown = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: job.id,
          resumeSnapshot: "resume",
          screeningAnswers: [
            { questionId: freeText.id, text: "ok" },
            {
              questionId: choice.id,
              optionId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ unknown: true }),
          },
        },
      );
      expect(unknown).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const listedAfterReject = await harness.application.query(
        { type: "listApplications", jobId: job.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(listedAfterReject).toMatchObject({
        outcome: "succeeded",
        value: { data: [], page: { nextCursor: null } },
      });

      const createdApp = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: job.id,
          resumeSnapshot: "resume",
          screeningAnswers: validAnswers,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ valid: true }),
          },
        },
      );
      expect(createdApp.outcome).toBe("succeeded");
      if (createdApp.outcome !== "succeeded") {
        throw new Error("expected createApplication success");
      }
      const application = asApplication(createdApp.value);
      expect(application).toMatchObject({
        status: "active",
        screeningAnswers: validSnapshots,
      });

      const detail = await harness.application.query(
        { type: "getApplication", applicationId: application.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(detail.outcome).toBe("succeeded");
      if (detail.outcome !== "succeeded") {
        throw new Error("expected getApplication");
      }
      expect(detail.value).toMatchObject({
        id: application.id,
        status: "active",
        screeningAnswers: validSnapshots,
      });

      const listed = await harness.application.query(
        { type: "listApplications", jobId: job.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(listed).toMatchObject({
        outcome: "succeeded",
        value: {
          data: [
            {
              id: application.id,
              status: "active",
              candidateId: candidate.id,
              jobId: job.id,
            },
          ],
        },
      });
      if (listed.outcome !== "succeeded") {
        throw new Error("expected listApplications success");
      }
      if (!("page" in listed.value)) {
        throw new Error("expected Application list page");
      }
      expect(listed.value.data[0]).not.toHaveProperty("screeningAnswers");
    } finally {
      await cleanup();
    }
  });

  run("knockout create rejects with screening_knockout, freezes, blocks re-apply, and allows reopen", async () => {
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

      const createdJob = await harness.application.execute(
        {
          type: "createJob",
          title: "Knockout Role",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ createJob: "knockout" }),
          },
        },
      );
      expect(createdJob.outcome).toBe("succeeded");
      if (createdJob.outcome !== "succeeded") {
        throw new Error("expected createJob");
      }
      let job = asJob(createdJob.value);

      const withRubric = await harness.application.execute(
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
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ rubric: "knockout" }),
          },
        },
      );
      expect(withRubric.outcome).toBe("succeeded");
      if (withRubric.outcome !== "succeeded") {
        throw new Error("expected rubric");
      }
      job = asJob(withRubric.value);

      const yesId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const noId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      const form = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: job.id,
          expectedVersion: job.version,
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
            fingerprint: fingerprintFor({ form: "knockout" }),
          },
        },
      );
      expect(form.outcome).toBe("succeeded");
      if (form.outcome !== "succeeded") {
        throw new Error("expected updateJobCandidateForm");
      }
      job = asJob(form.value);

      await completeStoredDraftJob({
        transactions: harness.transactions,
        jobId: job.id,
      });

      const opened = await harness.application.execute(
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
            fingerprint: fingerprintFor({ open: "knockout" }),
          },
        },
      );
      expect(opened.outcome).toBe("succeeded");
      if (opened.outcome !== "succeeded") {
        throw new Error("expected openJob");
      }
      job = asJob(opened.value);
      const versionBeforeCreate = job.version;
      const firstStageId = job.hiringProcess.stages[0]?.id;
      if (firstStageId === undefined) {
        throw new Error("expected first stage");
      }

      const freeText = job.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const choice = job.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (freeText === undefined || choice === undefined) {
        throw new Error("expected free_text and single_choice questions");
      }
      const optionNo = choice.options.find((option) => option.label === "No");
      const optionYes = choice.options.find((option) => option.label === "Yes");
      if (optionNo === undefined || optionYes === undefined) {
        throw new Error("expected Yes/No options");
      }

      const candidate = await createTestCandidate(
        harness.application,
        recruiter,
        "knockout@example.com",
      );

      const failingAnswers = [
        { questionId: freeText.id, text: "Growth" },
        { questionId: choice.id, optionId: optionNo.id },
      ];

      clock = LATER;
      const created = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: job.id,
          resumeSnapshot: "resume",
          screeningAnswers: failingAnswers,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ knockout: true }),
          },
        },
      );
      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error("expected knockout createApplication success");
      }
      const application = asApplication(created.value);
      expect(application).toMatchObject({
        status: "rejected",
        currentStageId: firstStageId,
        screeningAnswers: [
          {
            questionId: freeText.id,
            prompt: freeText.prompt,
            text: "Growth",
          },
          {
            questionId: choice.id,
            prompt: choice.prompt,
            optionId: optionNo.id,
            optionLabel: "No",
          },
        ],
        version: 1,
      });

      const detailResult = await harness.application.query(
        { type: "getApplication", applicationId: application.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(detailResult.outcome).toBe("succeeded");
      if (detailResult.outcome !== "succeeded") {
        throw new Error("expected getApplication");
      }
      const detail = asApplicationDetail(detailResult.value);
      expect(detail.stageTransitions).toEqual([]);
      expect(detail.decisions).toHaveLength(1);
      const decision = detail.decisions[0];
      expect(decision).toMatchObject({
        applicationId: application.id,
        kind: "screening_knockout",
        justification:
          "Screening knockout: eliminatory answer outside the passing set.",
        actorId: recruiter.id,
        occurredAt: LATER.toISOString(),
        citedEvaluationIds: [],
        stageTransitionId: null,
      });
      expect(decision?.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );

      const jobDetail = await harness.application.query(
        { type: "getJob", jobId: job.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(jobDetail.outcome).toBe("succeeded");
      if (jobDetail.outcome !== "succeeded") {
        throw new Error("expected getJob");
      }
      const frozenJob = asJob(jobDetail.value);
      expect(frozenJob.version).toBe(versionBeforeCreate + 1);

      const reconfigure = await harness.application.execute(
        {
          type: "reconfigureHiringProcess",
          jobId: job.id,
          expectedVersion: frozenJob.version,
          stages: [{ name: "Only Stage" }],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ reconfigure: "knockout" }),
          },
        },
      );
      expect(reconfigure).toMatchObject({
        outcome: "rejected",
        code: "configuration_frozen",
      });

      const secondCreate = await harness.application.execute(
        {
          type: "createApplication",
          candidateId: candidate.id,
          jobId: job.id,
          resumeSnapshot: "better resume",
          screeningAnswers: [
            { questionId: freeText.id, text: "Growth" },
            { questionId: choice.id, optionId: optionYes.id },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ second: true }),
          },
        },
      );
      expect(secondCreate).toMatchObject({
        outcome: "rejected",
        code: "application_conflict",
      });

      const reopened = await harness.application.execute(
        {
          type: "reopenApplication",
          applicationId: application.id,
          expectedVersion: 1,
          justification: "Reconsider after screening knockout",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ reopen: "knockout" }),
          },
        },
      );
      expect(reopened.outcome).toBe("succeeded");
      if (reopened.outcome !== "succeeded") {
        throw new Error("expected reopenApplication");
      }
      const reopenedValue = asStatusChange(reopened.value);
      expect(reopenedValue.application).toMatchObject({
        status: "active",
        currentStageId: firstStageId,
        version: 2,
      });
      expect(reopenedValue.decision.kind).toBe("reopen");
    } finally {
      await cleanup();
    }
  });
});

async function createTestCandidate(
  application: AtsApplication,
  recruiter: Actor,
  email: string,
): Promise<{ id: string }> {
  const created = await application.execute(
    {
      type: "createCandidate",
      name: "Candidate",
      email,
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ email }),
      },
    },
  );
  expect(created.outcome).toBe("succeeded");
  if (created.outcome !== "succeeded") {
    throw new Error("expected candidate");
  }
  return { id: created.value.id };
}

async function prepareOpenJobWithoutRubric(
  harness: { application: AtsApplication; transactions: TransactionManager },
  recruiter: Actor,
): Promise<{
  jobId: string;
  versionBeforeCreate: number;
  screeningQuestions: JobRepresentation["screeningQuestions"];
}> {
  const created = await harness.application.execute(
    {
      type: "createJob",
      title: "Incomplete Rubric Job",
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ incompleteJob: true }),
      },
    },
  );
  expect(created.outcome).toBe("succeeded");
  if (created.outcome !== "succeeded") {
    throw new Error("expected createJob");
  }
  const job = asJob(created.value);

  await completeStoredDraftJob({
    transactions: harness.transactions,
    jobId: job.id,
  });

  const opened = await harness.application.execute(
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
        fingerprint: fingerprintFor({ openIncomplete: true }),
      },
    },
  );
  expect(opened.outcome).toBe("succeeded");
  if (opened.outcome !== "succeeded") {
    throw new Error("expected openJob");
  }
  const openJobRep = asJob(opened.value);
  return {
    jobId: job.id,
    versionBeforeCreate: openJobRep.version,
    screeningQuestions: openJobRep.screeningQuestions,
  };
}

async function prepareOpenJobWithRubric(
  harness: { application: AtsApplication; transactions: TransactionManager },
  recruiter: Actor,
): Promise<{
  jobId: string;
  firstStageId: string;
  versionBeforeCreate: number;
  screeningQuestions: JobRepresentation["screeningQuestions"];
}> {
  const created = await harness.application.execute(
    {
      type: "createJob",
      title: "Backend Engineer",
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ createJob: true }),
      },
    },
  );
  expect(created.outcome).toBe("succeeded");
  if (created.outcome !== "succeeded") {
    throw new Error("expected createJob");
  }
  const job = asJob(created.value);

  const withRubric = await harness.application.execute(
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
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ rubric: true }),
      },
    },
  );
  expect(withRubric.outcome).toBe("succeeded");
  if (withRubric.outcome !== "succeeded") {
    throw new Error("expected rubric");
  }
  const rubricJob = asJob(withRubric.value);

  await completeStoredDraftJob({
    transactions: harness.transactions,
    jobId: rubricJob.id,
  });

  const opened = await harness.application.execute(
    {
      type: "openJob",
      jobId: job.id,
      expectedVersion: rubricJob.version,
    },
    {
      actor: recruiter,
      correlationId: randomUUID(),
      idempotency: {
        key: `key-${randomUUID()}`,
        fingerprint: fingerprintFor({ open: true }),
      },
    },
  );
  expect(opened.outcome).toBe("succeeded");
  if (opened.outcome !== "succeeded") {
    throw new Error("expected openJob");
  }
  const openJobRep = asJob(opened.value);
  const firstStageId = openJobRep.hiringProcess.stages[0]?.id;
  if (firstStageId === undefined) {
    throw new Error("expected first stage");
  }

  return {
    jobId: job.id,
    firstStageId,
    versionBeforeCreate: openJobRep.version,
    screeningQuestions: openJobRep.screeningQuestions,
  };
}
