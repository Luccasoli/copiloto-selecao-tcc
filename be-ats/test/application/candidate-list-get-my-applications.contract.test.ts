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
import type { CandidateApplicationListPage } from "../../src/application/contracts/queries.js";
import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import type { Actor } from "../../src/domain/actors/actor.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";
import { completeStoredDraftJob } from "../support/complete-job.js";

interface ListGetHarness {
  application: AtsApplication;
  transactions: TransactionManager;
  provisionActor(input: ProvisionActorInput): Promise<Actor>;
  captureLastAccessChallenge(): {
    email: string;
    token: string;
    expiresAt: Date;
  } | null;
}

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");

const PORTAL_OPS = [
  "requestCandidateAccess",
  "verifyCandidateAccess",
  "revokeCandidateAccessSession",
  "getJobApplyProjection",
  "createCandidateApplication",
  "listMyApplications",
  "getMyApplication",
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
      harness: ListGetHarness;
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
      harness: ListGetHarness;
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
])("candidate list and get my applications on $name", ({ name, create }) => {
  const run =
    name === "postgres" && testDatabaseUrl === undefined ? it.skip : it;

  async function provisionPortal(harness: ListGetHarness): Promise<Actor> {
    return harness.provisionActor({
      type: "automation",
      displayName: "Candidate Portal",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [...PORTAL_OPS],
    });
  }

  async function provisionRecruiter(harness: ListGetHarness): Promise<Actor> {
    return harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: `token-${randomUUID()}`,
    });
  }

  async function openSession(
    harness: ListGetHarness,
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

  async function prepareOpenJob(
    harness: ListGetHarness,
    recruiter: Actor,
    title: string,
  ): Promise<{
    jobId: string;
    title: string;
    screeningQuestions: JobRepresentation["screeningQuestions"];
  }> {
    const created = await harness.application.execute(
      { type: "createJob", title },
      {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ createJob: title }),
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
          fingerprint: fingerprintFor({ rubric: title }),
        },
      },
    );
    expect(withRubric.outcome).toBe("succeeded");
    if (withRubric.outcome !== "succeeded") {
      throw new Error("expected rubric");
    }
    job = asJob(withRubric.value);

    const yesId = randomUUID();
    const noId = randomUUID();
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
          fingerprint: fingerprintFor({ form: title }),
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
          fingerprint: fingerprintFor({ open: title }),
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

  async function applyPassing(
    harness: ListGetHarness,
    portal: Actor,
    sessionToken: string,
    prepared: {
      jobId: string;
      screeningQuestions: JobRepresentation["screeningQuestions"];
    },
    resumeSnapshot: string,
  ): Promise<CandidateApplicationRepresentation> {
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

    const created = await harness.application.execute(
      {
        type: "createCandidateApplication",
        sessionToken,
        jobId: prepared.jobId,
        resumeSnapshot,
        screeningAnswers: [
          { questionId: freeText.id, text: "I am interested" },
          { questionId: choice.id, optionId: yesOption.id },
        ],
      },
      {
        actor: portal,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ apply: prepared.jobId, resumeSnapshot }),
        },
      },
    );
    expect(created.outcome).toBe("succeeded");
    if (created.outcome !== "succeeded") {
      throw new Error("expected createCandidateApplication");
    }
    return created.value as CandidateApplicationRepresentation;
  }

  run("session-gated list returns only own Applications with status label and Job identity/title", async () => {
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
      const jobA = await prepareOpenJob(harness, recruiter, "Backend Engineer");
      const jobB = await prepareOpenJob(harness, recruiter, "Platform Engineer");

      const ada = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );
      const grace = await openSession(
        harness,
        portal,
        "grace@example.com",
        "Grace Hopper",
      );

      const adaApp = await applyPassing(
        harness,
        portal,
        ada.sessionToken,
        jobA,
        "Ada resume",
      );
      await applyPassing(
        harness,
        portal,
        grace.sessionToken,
        jobB,
        "Grace resume",
      );

      const listed = await harness.application.query(
        {
          type: "listMyApplications",
          sessionToken: ada.sessionToken,
        },
        { actor: portal, correlationId: randomUUID() },
      );

      expect(listed.outcome).toBe("succeeded");
      if (listed.outcome !== "succeeded") {
        throw new Error("expected listMyApplications success");
      }

      const page = listed.value as CandidateApplicationListPage;
      expect(page.data).toEqual([
        {
          id: adaApp.id,
          jobId: jobA.jobId,
          jobTitle: "Backend Engineer",
          status: "active",
          statusLabel: "Active",
          screeningKnockout: false,
        },
      ]);
      expect(page.page.nextCursor).toBeNull();
      expect(page.data[0]).not.toHaveProperty("currentStageId");
      expect(page.data[0]).not.toHaveProperty("stageTransitions");
      expect(page.data[0]).not.toHaveProperty("decisions");
      expect(page.data[0]).not.toHaveProperty("evaluations");
      expect(page.data[0]).not.toHaveProperty("notes");
    } finally {
      await cleanup();
    }
  });

  run("session-gated get returns detail with Resume Snapshot, answers, status label, and omits Recruiter-only fields", async () => {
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
      const job = await prepareOpenJob(harness, recruiter, "Backend Engineer");
      const ada = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );
      const application = await applyPassing(
        harness,
        portal,
        ada.sessionToken,
        job,
        "Ada Lovelace resume text",
      );

      const detail = await harness.application.query(
        {
          type: "getMyApplication",
          sessionToken: ada.sessionToken,
          applicationId: application.id,
        },
        { actor: portal, correlationId: randomUUID() },
      );

      expect(detail.outcome).toBe("succeeded");
      if (detail.outcome !== "succeeded") {
        throw new Error("expected getMyApplication success");
      }

      expect(detail.value).toEqual({
        id: application.id,
        candidateId: ada.candidateId,
        jobId: job.jobId,
        jobTitle: "Backend Engineer",
        resumeSnapshot: "Ada Lovelace resume text",
        status: "active",
        statusLabel: "Active",
        screeningAnswers: application.screeningAnswers,
        screeningKnockout: false,
        version: 1,
        createdAt: application.createdAt,
        updatedAt: application.updatedAt,
      });
      expect(detail.value).not.toHaveProperty("currentStageId");
      expect(detail.value).not.toHaveProperty("stageTransitions");
      expect(detail.value).not.toHaveProperty("decisions");
      expect(detail.value).not.toHaveProperty("evaluations");
      expect(detail.value).not.toHaveProperty("interviews");
      expect(detail.value).not.toHaveProperty("notes");
      expect(detail.value).not.toHaveProperty("candidate");
      expect(detail.value).not.toHaveProperty("job");
    } finally {
      await cleanup();
    }
  });

  run("get and list distinguish screening knockout from generic rejected", async () => {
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
      const knockoutJob = await prepareOpenJob(
        harness,
        recruiter,
        "Backend Engineer",
      );
      const genericJob = await prepareOpenJob(
        harness,
        recruiter,
        "Platform Engineer",
      );
      const ada = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );
      const grace = await openSession(
        harness,
        portal,
        "grace@example.com",
        "Grace Hopper",
      );

      const freeText = knockoutJob.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const choice = knockoutJob.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (freeText === undefined || choice === undefined) {
        throw new Error("expected free_text and single_choice");
      }
      const noOption = choice.options.find((option) => option.label === "No");
      if (noOption === undefined) {
        throw new Error("expected No option");
      }

      const knockoutCreated = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: ada.sessionToken,
          jobId: knockoutJob.jobId,
          resumeSnapshot: "knockout resume",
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
            fingerprint: fingerprintFor({ knockout: true }),
          },
        },
      );
      expect(knockoutCreated.outcome).toBe("succeeded");
      if (knockoutCreated.outcome !== "succeeded") {
        throw new Error("expected knockout create");
      }
      const knockoutApp =
        knockoutCreated.value as CandidateApplicationRepresentation;
      expect(knockoutApp.screeningKnockout).toBe(true);
      expect(knockoutApp.status).toBe("rejected");
      expect(knockoutApp.statusLabel).toBe("Screening knockout");

      const genericApp = await applyPassing(
        harness,
        portal,
        grace.sessionToken,
        genericJob,
        "grace resume",
      );
      const rejected = await harness.application.execute(
        {
          type: "rejectApplication",
          applicationId: genericApp.id,
          expectedVersion: genericApp.version,
          justification: "Not a fit for the role",
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ reject: true }),
          },
        },
      );
      expect(rejected.outcome).toBe("succeeded");

      const knockoutDetail = await harness.application.query(
        {
          type: "getMyApplication",
          sessionToken: ada.sessionToken,
          applicationId: knockoutApp.id,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(knockoutDetail.outcome).toBe("succeeded");
      if (knockoutDetail.outcome !== "succeeded") {
        throw new Error("expected getMyApplication knockout");
      }
      expect(knockoutDetail.value).toMatchObject({
        status: "rejected",
        statusLabel: "Screening knockout",
        screeningKnockout: true,
        resumeSnapshot: "knockout resume",
        jobTitle: "Backend Engineer",
      });

      const genericDetail = await harness.application.query(
        {
          type: "getMyApplication",
          sessionToken: grace.sessionToken,
          applicationId: genericApp.id,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(genericDetail.outcome).toBe("succeeded");
      if (genericDetail.outcome !== "succeeded") {
        throw new Error("expected getMyApplication generic reject");
      }
      expect(genericDetail.value).toMatchObject({
        status: "rejected",
        statusLabel: "Rejected",
        screeningKnockout: false,
        jobTitle: "Platform Engineer",
      });

      const adaListed = await harness.application.query(
        {
          type: "listMyApplications",
          sessionToken: ada.sessionToken,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(adaListed.outcome).toBe("succeeded");
      if (adaListed.outcome !== "succeeded") {
        throw new Error("expected listMyApplications");
      }
      expect((adaListed.value as CandidateApplicationListPage).data).toEqual([
        {
          id: knockoutApp.id,
          jobId: knockoutJob.jobId,
          jobTitle: "Backend Engineer",
          status: "rejected",
          statusLabel: "Screening knockout",
          screeningKnockout: true,
        },
      ]);

      const graceListed = await harness.application.query(
        {
          type: "listMyApplications",
          sessionToken: grace.sessionToken,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(graceListed.outcome).toBe("succeeded");
      if (graceListed.outcome !== "succeeded") {
        throw new Error("expected listMyApplications grace");
      }
      expect((graceListed.value as CandidateApplicationListPage).data).toEqual([
        {
          id: genericApp.id,
          jobId: genericJob.jobId,
          jobTitle: "Platform Engineer",
          status: "rejected",
          statusLabel: "Rejected",
          screeningKnockout: false,
        },
      ]);
    } finally {
      await cleanup();
    }
  });

  run("get for another Candidate Application id is not found", async () => {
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
      const job = await prepareOpenJob(harness, recruiter, "Backend Engineer");
      const ada = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );
      const grace = await openSession(
        harness,
        portal,
        "grace@example.com",
        "Grace Hopper",
      );
      const graceApp = await applyPassing(
        harness,
        portal,
        grace.sessionToken,
        job,
        "Grace resume",
      );

      const detail = await harness.application.query(
        {
          type: "getMyApplication",
          sessionToken: ada.sessionToken,
          applicationId: graceApp.id,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(detail).toEqual({
        outcome: "rejected",
        code: "application_not_found",
      });
    } finally {
      await cleanup();
    }
  });

  run("expired session rejects list and get", async () => {
    let currentNow = FIXED_NOW;
    const { harness, cleanup } = await create({
      now: () => currentNow,
      createAccessToken: createTokenFactory([
        "challenge-token-ada",
        "session-token-ada",
      ]),
    });

    try {
      const recruiter = await provisionRecruiter(harness);
      const portal = await provisionPortal(harness);
      const job = await prepareOpenJob(harness, recruiter, "Backend Engineer");
      const ada = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );
      const application = await applyPassing(
        harness,
        portal,
        ada.sessionToken,
        job,
        "Ada resume",
      );

      currentNow = new Date(FIXED_NOW.getTime() + 8 * 24 * 60 * 60 * 1000);

      const listed = await harness.application.query(
        {
          type: "listMyApplications",
          sessionToken: ada.sessionToken,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(listed).toEqual({
        outcome: "rejected",
        code: "candidate_access_session_expired",
      });

      const detail = await harness.application.query(
        {
          type: "getMyApplication",
          sessionToken: ada.sessionToken,
          applicationId: application.id,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(detail).toEqual({
        outcome: "rejected",
        code: "candidate_access_session_expired",
      });
    } finally {
      await cleanup();
    }
  });

  run("after application_conflict on apply, get of the existing Application succeeds for session owner", async () => {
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
      const job = await prepareOpenJob(harness, recruiter, "Backend Engineer");
      const ada = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );
      const existing = await applyPassing(
        harness,
        portal,
        ada.sessionToken,
        job,
        "first resume",
      );

      const freeText = job.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const choice = job.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (freeText === undefined || choice === undefined) {
        throw new Error("expected free_text and single_choice");
      }
      const yesOption = choice.options.find((option) => option.label === "Yes");
      if (yesOption === undefined) {
        throw new Error("expected Yes option");
      }

      const conflict = await harness.application.execute(
        {
          type: "createCandidateApplication",
          sessionToken: ada.sessionToken,
          jobId: job.jobId,
          resumeSnapshot: "second resume",
          screeningAnswers: [
            { questionId: freeText.id, text: "again" },
            { questionId: choice.id, optionId: yesOption.id },
          ],
        },
        {
          actor: portal,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ conflict: true }),
          },
        },
      );
      expect(conflict).toMatchObject({
        outcome: "rejected",
        code: "application_conflict",
      });

      const detail = await harness.application.query(
        {
          type: "getMyApplication",
          sessionToken: ada.sessionToken,
          applicationId: existing.id,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(detail.outcome).toBe("succeeded");
      if (detail.outcome !== "succeeded") {
        throw new Error("expected getMyApplication after conflict");
      }
      expect(detail.value).toMatchObject({
        id: existing.id,
        resumeSnapshot: "first resume",
        status: "active",
        statusLabel: "Active",
        screeningKnockout: false,
        jobTitle: "Backend Engineer",
      });
    } finally {
      await cleanup();
    }
  });

  run("getMyApplication keeps screening prompt and option labels after Candidate Form remint", async () => {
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
      const job = await prepareOpenJob(harness, recruiter, "Backend Engineer");
      const ada = await openSession(
        harness,
        portal,
        "ada@example.com",
        "Ada Lovelace",
      );

      const freeText = job.screeningQuestions.find(
        (question) => question.kind === "free_text",
      );
      const choice = job.screeningQuestions.find(
        (question) => question.kind === "single_choice",
      );
      if (freeText === undefined || choice === undefined) {
        throw new Error("expected free_text and single_choice");
      }
      const yesOption = choice.options.find((option) => option.label === "Yes");
      if (yesOption === undefined) {
        throw new Error("expected Yes option");
      }

      const created = await applyPassing(
        harness,
        portal,
        ada.sessionToken,
        job,
        "Ada resume",
      );

      const currentJobQuery = await harness.application.query(
        { type: "getJob", jobId: job.jobId },
        { actor: recruiter, correlationId: randomUUID() },
      );
      expect(currentJobQuery.outcome).toBe("succeeded");
      if (currentJobQuery.outcome !== "succeeded") {
        throw new Error("expected getJob before remint");
      }
      const currentJob = asJob(currentJobQuery.value);

      const remintedYes = randomUUID();
      const remintedNo = randomUUID();
      const remint = await harness.application.execute(
        {
          type: "updateJobCandidateForm",
          jobId: job.jobId,
          expectedVersion: currentJob.version,
          screeningQuestions: [
            { prompt: "Why this role? (edited)", kind: "free_text" },
            {
              prompt: "Work auth rewritten?",
              kind: "single_choice",
              options: [
                { id: remintedYes, label: "Absolutely" },
                { id: remintedNo, label: "Nope" },
              ],
              eliminatory: true,
              passingOptionIds: [remintedYes],
            },
          ],
        },
        {
          actor: recruiter,
          correlationId: randomUUID(),
          idempotency: {
            key: `key-${randomUUID()}`,
            fingerprint: fingerprintFor({ remint: job.jobId }),
          },
        },
      );
      expect(remint.outcome).toBe("succeeded");
      if (remint.outcome !== "succeeded") {
        throw new Error("expected remint Candidate Form");
      }
      const remintedJob = asJob(remint.value);
      expect(remintedJob.screeningQuestions[0]?.id).not.toBe(freeText.id);
      expect(remintedJob.screeningQuestions[1]?.id).not.toBe(choice.id);

      const detail = await harness.application.query(
        {
          type: "getMyApplication",
          sessionToken: ada.sessionToken,
          applicationId: created.id,
        },
        { actor: portal, correlationId: randomUUID() },
      );
      expect(detail.outcome).toBe("succeeded");
      if (detail.outcome !== "succeeded") {
        throw new Error("expected getMyApplication after remint");
      }

      expect(detail.value).toMatchObject({
        id: created.id,
        screeningAnswers: [
          {
            questionId: freeText.id,
            prompt: "Why this role?",
            text: "I am interested",
          },
          {
            questionId: choice.id,
            prompt: "Authorized to work?",
            optionId: yesOption.id,
            optionLabel: "Yes",
          },
        ],
      });
    } finally {
      await cleanup();
    }
  });
});
