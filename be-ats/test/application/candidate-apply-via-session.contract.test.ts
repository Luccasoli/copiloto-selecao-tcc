import { createHash, randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";
import { createPostgresAtsHarness } from "../../src/adapters/postgres/harness.js";
import {
  isJobRepresentation,
  type AtsApplication,
} from "../../src/application/ats-application.js";
import type { ProvisionActorInput } from "../../src/application/actor-credentials.js";
import type {
  CandidateApplicationRepresentation,
  JobRepresentation,
} from "../../src/application/contracts/commands.js";
import type { JobApplyProjection } from "../../src/application/contracts/queries.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";

interface ApplyViaSessionHarness {
  application: AtsApplication;
  transactions: TransactionManager;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  captureLastAccessChallenge(): {
    email: string;
    token: string;
    expiresAt: Date;
  } | null;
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

const PORTAL_OPS = [
  "requestCandidateAccess",
  "verifyCandidateAccess",
  "revokeCandidateAccessSession",
  "getJobApplyProjection",
  "createCandidateApplication",
] as const;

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

function createTokenFactory(tokens: string[]): () => string {
  let next = 0;
  return () => {
    const token = tokens[next];
    if (token === undefined) {
      throw new Error("exhausted deterministic tokens");
    }
    next += 1;
    return token;
  };
}

describe.each([
  {
    name: "memory",
    create: (options?: {
      createId?: () => string;
      now?: () => Date;
      createAccessToken?: () => string;
    }): Promise<{
      harness: ApplyViaSessionHarness;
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
      createAccessToken?: () => string;
    }): Promise<{
      harness: ApplyViaSessionHarness;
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
])("candidate apply via session on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  async function provisionPortal(
    harness: ApplyViaSessionHarness,
  ): Promise<Actor> {
    return harness.provisionActor({
      type: "automation",
      displayName: "Candidate Portal",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [...PORTAL_OPS],
    });
  }

  async function provisionRecruiter(
    harness: ApplyViaSessionHarness,
  ): Promise<Actor> {
    return harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
  }

  async function openSession(
    harness: ApplyViaSessionHarness,
    portal: Actor,
    email: string,
    nameForCandidate: string,
  ): Promise<{ candidateId: string; sessionToken: string }> {
    await harness.application.execute(
      { type: "requestCandidateAccess", email },
      {
        actor: portal,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ email }),
        },
      },
    );
    const challenge = harness.captureLastAccessChallenge();
    if (challenge === null) {
      throw new Error("expected captured access challenge");
    }

    const verified = await harness.application.execute(
      {
        type: "verifyCandidateAccess",
        email,
        token: challenge.token,
        name: nameForCandidate,
      },
      {
        actor: portal,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ verify: email }),
        },
      },
    );
    expect(verified.outcome).toBe("succeeded");
    if (verified.outcome !== "succeeded") {
      throw new Error("expected verifyCandidateAccess");
    }
    const value = verified.value as {
      candidateId: string;
      sessionToken: string;
    };
    return {
      candidateId: value.candidateId,
      sessionToken: value.sessionToken,
    };
  }

  async function prepareOpenJobWithEliminatoryForm(
    harness: ApplyViaSessionHarness,
    recruiter: Actor,
  ): Promise<{
    jobId: string;
    title: string;
    screeningQuestions: JobRepresentation["screeningQuestions"];
  }> {
    const created = await harness.application.execute(
      { type: "createJob", title: "Backend Engineer" },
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
          fingerprint: fingerprintFor({ rubric: true }),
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
          fingerprint: fingerprintFor({ form: true }),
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
          fingerprint: fingerprintFor({ open: true }),
        },
      },
    );
    expect(opened.outcome).toBe("succeeded");
    if (opened.outcome !== "succeeded") {
      throw new Error("expected openJob");
    }
    job = asJob(opened.value);

    return {
      jobId: job.id,
      title: job.title,
      screeningQuestions: job.screeningQuestions,
    };
  }

  run("session-gated get apply projection for open Job returns title and redacted Screening Questions", async () => {
    const { harness, cleanup } = await create({
      now: () => FIXED_NOW,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
      ]),
    });

    try {
      const recruiter = await provisionRecruiter(harness);
      const portal = await provisionPortal(harness);
      const prepared = await prepareOpenJobWithEliminatoryForm(
        harness,
        recruiter,
      );
      const session = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );

      const recruiterView = prepared.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      expect(recruiterView).toMatchObject({
        kind: "single_choice",
        eliminatory: true,
        passingOptionIds: ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
      });

      const projection = await harness.application.query(
        {
          type: "getJobApplyProjection",
          sessionToken: session.sessionToken,
          jobId: prepared.jobId,
        },
        { actor: portal, correlationId: randomUUID() },
      );

      expect(projection.outcome).toBe("succeeded");
      if (projection.outcome !== "succeeded") {
        throw new Error("expected getJobApplyProjection success");
      }

      const value = projection.value as JobApplyProjection;
      expect(value).toEqual({
        jobId: prepared.jobId,
        title: prepared.title,
        screeningQuestions: prepared.screeningQuestions.map((question) => {
          if (question.kind === "free_text") {
            return {
              id: question.id,
              prompt: question.prompt,
              position: question.position,
              kind: "free_text" as const,
            };
          }
          return {
            id: question.id,
            prompt: question.prompt,
            position: question.position,
            kind: "single_choice" as const,
            options: question.options.map((option) => ({
              id: option.id,
              label: option.label,
            })),
          };
        }),
      });

      for (const question of value.screeningQuestions) {
        expect(question).not.toHaveProperty("eliminatory");
        expect(question).not.toHaveProperty("passingOptionIds");
      }
    } finally {
      await cleanup();
    }
  });

  run("apply projection rejects draft, closed, and unknown Jobs with stable codes", async () => {
    const { harness, cleanup } = await create({
      now: () => FIXED_NOW,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
      ]),
    });

    try {
      const recruiter = await provisionRecruiter(harness);
      const portal = await provisionPortal(harness);
      const session = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );

      const draftCreated = await harness.application.execute(
        { type: "createJob", title: "Draft Job" },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ draft: true }),
          },
        },
      );
      expect(draftCreated.outcome).toBe("succeeded");
      if (draftCreated.outcome !== "succeeded") {
        throw new Error("expected createJob");
      }
      const draftJob = asJob(draftCreated.value);

      const draftProjection = await harness.application.query(
        {
          type: "getJobApplyProjection",
          sessionToken: session.sessionToken,
          jobId: draftJob.id,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(draftProjection).toEqual({
        outcome: "rejected",
        code: "job_not_open",
      });

      const prepared = await prepareOpenJobWithEliminatoryForm(
        harness,
        recruiter,
      );
      const openJob = await harness.application.query(
        { type: "getJob", jobId: prepared.jobId },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(openJob.outcome).toBe("succeeded");
      if (openJob.outcome !== "succeeded") {
        throw new Error("expected getJob");
      }
      const openRep = asJob(openJob.value);

      const closed = await harness.application.execute(
        {
          type: "closeJob",
          jobId: openRep.id,
          expectedVersion: openRep.version,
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

      const closedProjection = await harness.application.query(
        {
          type: "getJobApplyProjection",
          sessionToken: session.sessionToken,
          jobId: prepared.jobId,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(closedProjection).toEqual({
        outcome: "rejected",
        code: "job_not_open",
      });

      const unknownProjection = await harness.application.query(
        {
          type: "getJobApplyProjection",
          sessionToken: session.sessionToken,
          jobId: "99999999-9999-4999-8999-999999999999",
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(unknownProjection).toEqual({
        outcome: "rejected",
        code: "job_not_found",
      });
    } finally {
      await cleanup();
    }
  });

  run("session-gated create with full valid answers creates active Application and persists answers plus Resume Snapshot", async () => {
    const { harness, cleanup } = await create({
      now: () => FIXED_NOW,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
      ]),
    });

    try {
      const recruiter = await provisionRecruiter(harness);
      const portal = await provisionPortal(harness);
      const prepared = await prepareOpenJobWithEliminatoryForm(
        harness,
        recruiter,
      );
      const session = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );

      const freeText = prepared.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const choice = prepared.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (freeText === undefined || choice === undefined) {
        throw new Error("expected free_text and single_choice");
      }
      const yesOption = choice.options.find((option) => option.label === "Yes");
      if (yesOption === undefined) {
        throw new Error("expected Yes option");
      }

      const resumeSnapshot = "Ada Lovelace resume text";
      const screeningAnswers = [
        { questionId: freeText.id, text: "I love distributed systems" },
        { questionId: choice.id, optionId: yesOption.id },
      ];

      const created = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: session.sessionToken,
          jobId: prepared.jobId,
          resumeSnapshot,
          screeningAnswers,
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ create: true }),
          },
        },
      );

      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error(`expected success, got ${JSON.stringify(created)}`);
      }

      const application = created.value as CandidateApplicationRepresentation;
      expect(application).toMatchObject({
        candidateId: session.candidateId,
        jobId: prepared.jobId,
        resumeSnapshot,
        status: "active",
        screeningAnswers: [
          {
            questionId: freeText.id,
            prompt: freeText.prompt,
            text: "I love distributed systems",
          },
          {
            questionId: choice.id,
            prompt: choice.prompt,
            optionId: yesOption.id,
            optionLabel: "Yes",
          },
        ],
        screeningKnockout: false,
        version: 1,
      });
      expect(application).not.toHaveProperty("currentStageId");
      expect(application.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );

      const detail = await harness.application.query(
        { type: "getApplication", applicationId: application.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(detail.outcome).toBe("succeeded");
      if (detail.outcome !== "succeeded") {
        throw new Error("expected getApplication");
      }
      expect(detail.value).toMatchObject({
        resumeSnapshot,
        screeningAnswers: [
          {
            questionId: freeText.id,
            prompt: freeText.prompt,
            text: "I love distributed systems",
          },
          {
            questionId: choice.id,
            prompt: choice.prompt,
            optionId: yesOption.id,
            optionLabel: "Yes",
          },
        ],
        status: "active",
      });
    } finally {
      await cleanup();
    }
  });

  run("well-formed eliminatory failure creates rejected Application with screeningKnockout signal", async () => {
    const { harness, cleanup } = await create({
      now: () => FIXED_NOW,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
      ]),
    });

    try {
      const recruiter = await provisionRecruiter(harness);
      const portal = await provisionPortal(harness);
      const prepared = await prepareOpenJobWithEliminatoryForm(
        harness,
        recruiter,
      );
      const session = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );

      const freeText = prepared.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const choice = prepared.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (freeText === undefined || choice === undefined) {
        throw new Error("expected free_text and single_choice");
      }
      const noOption = choice.options.find((option) => option.label === "No");
      if (noOption === undefined) {
        throw new Error("expected No option");
      }

      const failingAnswers = [
        { questionId: freeText.id, text: "Growth" },
        { questionId: choice.id, optionId: noOption.id },
      ];

      const created = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: session.sessionToken,
          jobId: prepared.jobId,
          resumeSnapshot: "resume",
          screeningAnswers: failingAnswers,
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ knockout: true }),
          },
        },
      );

      expect(created.outcome).toBe("succeeded");
      if (created.outcome !== "succeeded") {
        throw new Error("expected knockout create success");
      }

      const application = created.value as CandidateApplicationRepresentation;
      expect(application).toMatchObject({
        status: "rejected",
        screeningAnswers: [
          {
            questionId: freeText.id,
            prompt: freeText.prompt,
            text: "Growth",
          },
          {
            questionId: choice.id,
            prompt: choice.prompt,
            optionId: noOption.id,
            optionLabel: "No",
          },
        ],
        screeningKnockout: true,
      });
      expect(application).not.toHaveProperty("currentStageId");
      expect(JSON.stringify(application)).not.toContain("passingOptionIds");
      expect(JSON.stringify(application)).not.toContain("eliminatory");

      const detail = await harness.application.query(
        { type: "getApplication", applicationId: application.id },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(detail.outcome).toBe("succeeded");
      if (detail.outcome !== "succeeded") {
        throw new Error("expected getApplication");
      }
      expect(detail.value).toMatchObject({
        status: "rejected",
        decisions: [
          expect.objectContaining({
            kind: "screening_knockout",
            actorId: portal.id,
          }),
        ],
      });
    } finally {
      await cleanup();
    }
  });

  run("malformed answers reject create with no Application row; second create conflicts including after knockout", async () => {
    const { harness, cleanup } = await create({
      now: () => FIXED_NOW,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
        "challenge-token-grace",
        "session-token-grace",
      ]),
    });

    try {
      const recruiter = await provisionRecruiter(harness);
      const portal = await provisionPortal(harness);
      const prepared = await prepareOpenJobWithEliminatoryForm(
        harness,
        recruiter,
      );
      const session = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );

      const freeText = prepared.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const choice = prepared.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (freeText === undefined || choice === undefined) {
        throw new Error("expected free_text and single_choice");
      }
      const yesOption = choice.options.find((option) => option.label === "Yes");
      const noOption = choice.options.find((option) => option.label === "No");
      if (yesOption === undefined || noOption === undefined) {
        throw new Error("expected Yes/No options");
      }

      const malformed = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: session.sessionToken,
          jobId: prepared.jobId,
          resumeSnapshot: "resume",
          screeningAnswers: [{ questionId: freeText.id, text: "only one" }],
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ malformed: true }),
          },
        },
      );
      expect(malformed).toMatchObject({
        outcome: "rejected",
        code: "invalid_input",
      });

      const listedAfterMalformed = await harness.application.query(
        {
          type: "listApplications",
          candidateId: session.candidateId,
        },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(listedAfterMalformed.outcome).toBe("succeeded");
      if (listedAfterMalformed.outcome !== "succeeded") {
        throw new Error("expected listApplications");
      }
      if (!("data" in listedAfterMalformed.value)) {
        throw new Error("expected ApplicationListPage");
      }
      expect(listedAfterMalformed.value.data).toEqual([]);

      const knockout = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: session.sessionToken,
          jobId: prepared.jobId,
          resumeSnapshot: "resume",
          screeningAnswers: [
            { questionId: freeText.id, text: "Growth" },
            { questionId: choice.id, optionId: noOption.id },
          ],
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ knockoutThenConflict: true }),
          },
        },
      );
      expect(knockout.outcome).toBe("succeeded");
      if (knockout.outcome !== "succeeded") {
        throw new Error("expected knockout");
      }
      expect(
        (knockout.value as CandidateApplicationRepresentation).screeningKnockout,
      ).toBe(true);

      const second = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: session.sessionToken,
          jobId: prepared.jobId,
          resumeSnapshot: "better resume",
          screeningAnswers: [
            { questionId: freeText.id, text: "Growth" },
            { questionId: choice.id, optionId: yesOption.id },
          ],
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ second: true }),
          },
        },
      );
      expect(second).toMatchObject({
        outcome: "rejected",
        code: "application_conflict",
      });
    } finally {
      await cleanup();
    }
  });

  run("closed Job create fails and audit records portal automation Actor as author", async () => {
    const { harness, cleanup } = await create({
      now: () => FIXED_NOW,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
      ]),
    });

    try {
      const recruiter = await provisionRecruiter(harness);
      const portal = await provisionPortal(harness);
      const prepared = await prepareOpenJobWithEliminatoryForm(
        harness,
        recruiter,
      );
      const session = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );

      const draftCreated = await harness.application.execute(
        { type: "createJob", title: "Still Draft" },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ draftCreate: true }),
          },
        },
      );
      expect(draftCreated.outcome).toBe("succeeded");
      if (draftCreated.outcome !== "succeeded") {
        throw new Error("expected draft createJob");
      }
      const draftJob = asJob(draftCreated.value);
      const draftFreeText = draftJob.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const draftChoice = draftJob.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      const draftAnswers =
        draftFreeText !== undefined &&
        draftChoice !== undefined &&
        draftChoice.options[0] !== undefined
          ? [
              { questionId: draftFreeText.id, text: "yes" },
              {
                questionId: draftChoice.id,
                optionId: draftChoice.options[0].id,
              },
            ]
          : [];

      const draftCreate = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: session.sessionToken,
          jobId: draftJob.id,
          resumeSnapshot: "resume",
          screeningAnswers: draftAnswers,
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ draftCreateReject: true }),
          },
        },
      );
      expect(draftCreate).toMatchObject({
        outcome: "rejected",
        code: "job_not_open",
      });

      const openJob = await harness.application.query(
        { type: "getJob", jobId: prepared.jobId },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(openJob.outcome).toBe("succeeded");
      if (openJob.outcome !== "succeeded") {
        throw new Error("expected getJob");
      }
      const openRep = asJob(openJob.value);

      const closed = await harness.application.execute(
        {
          type: "closeJob",
          jobId: openRep.id,
          expectedVersion: openRep.version,
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ closeForCreate: true }),
          },
        },
      );
      expect(closed.outcome).toBe("succeeded");

      const freeText = prepared.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const choice = prepared.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (freeText === undefined || choice === undefined) {
        throw new Error("expected free_text and single_choice");
      }
      const yesOption = choice.options.find((option) => option.label === "Yes");
      if (yesOption === undefined) {
        throw new Error("expected Yes option");
      }

      const screeningAnswers = [
        { questionId: freeText.id, text: "yes" },
        { questionId: choice.id, optionId: yesOption.id },
      ];

      const rejectedCreate = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: session.sessionToken,
          jobId: prepared.jobId,
          resumeSnapshot: "resume",
          screeningAnswers,
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ closedCreate: true }),
          },
        },
      );
      expect(rejectedCreate).toMatchObject({
        outcome: "rejected",
        code: "job_not_open",
      });
      if (rejectedCreate.outcome !== "rejected") {
        throw new Error("expected rejection");
      }
      expect(rejectedCreate.operationId).toBeDefined();
      if (rejectedCreate.operationId === undefined) {
        throw new Error("expected operationId on rejection");
      }

      const rejectedAudit = await harness.findAuditEntry(
        rejectedCreate.operationId,
      );
      expect(rejectedAudit).toMatchObject({
        operationName: "createCandidateApplication",
        result: "rejected",
        actorId: portal.id,
      });
      expect(portal.type).toBe("automation");

      const openPrepared = await prepareOpenJobWithEliminatoryForm(
        harness,
        recruiter,
      );
      const openFreeText = openPrepared.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const openChoice = openPrepared.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (openFreeText === undefined || openChoice === undefined) {
        throw new Error("expected open job questions");
      }
      const openYes = openChoice.options.find(
        (option) => option.label === "Yes",
      );
      if (openYes === undefined) {
        throw new Error("expected Yes option on open job");
      }

      const succeeded = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: session.sessionToken,
          jobId: openPrepared.jobId,
          resumeSnapshot: "resume",
          screeningAnswers: [
            { questionId: openFreeText.id, text: "yes" },
            { questionId: openChoice.id, optionId: openYes.id },
          ],
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ openCreateAudit: true }),
          },
        },
      );
      expect(succeeded.outcome).toBe("succeeded");
      if (succeeded.outcome !== "succeeded") {
        throw new Error("expected success");
      }

      const successAudit = await harness.findAuditEntry(succeeded.operationId);
      expect(successAudit).toMatchObject({
        operationName: "createCandidateApplication",
        result: "succeeded",
        actorId: portal.id,
      });
    } finally {
      await cleanup();
    }
  });

  run("invalid or expired session rejects apply projection and create", async () => {
    let clock = FIXED_NOW;
    const { harness, cleanup } = await create({
      now: () => clock,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
      ]),
    });

    try {
      const recruiter = await provisionRecruiter(harness);
      const portal = await provisionPortal(harness);
      const prepared = await prepareOpenJobWithEliminatoryForm(
        harness,
        recruiter,
      );
      const session = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );

      const invalidProjection = await harness.application.query(
        {
          type: "getJobApplyProjection",
          sessionToken: "not-a-real-session",
          jobId: prepared.jobId,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(invalidProjection).toEqual({
        outcome: "rejected",
        code: "candidate_access_session_invalid",
      });

      const invalidCreate = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: "not-a-real-session",
          jobId: prepared.jobId,
          resumeSnapshot: "resume",
          screeningAnswers: [],
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ invalidSessionCreate: true }),
          },
        },
      );
      expect(invalidCreate).toMatchObject({
        outcome: "rejected",
        code: "candidate_access_session_invalid",
      });

      clock = new Date("2026-07-19T14:00:00.000Z");

      const expiredProjection = await harness.application.query(
        {
          type: "getJobApplyProjection",
          sessionToken: session.sessionToken,
          jobId: prepared.jobId,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(expiredProjection).toEqual({
        outcome: "rejected",
        code: "candidate_access_session_expired",
      });

      const expiredCreate = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: session.sessionToken,
          jobId: prepared.jobId,
          resumeSnapshot: "resume",
          screeningAnswers: [],
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ expiredSessionCreate: true }),
          },
        },
      );
      expect(expiredCreate).toMatchObject({
        outcome: "rejected",
        code: "candidate_access_session_expired",
      });
    } finally {
      await cleanup();
    }
  });
});
