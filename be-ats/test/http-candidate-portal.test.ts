import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildApplicationEtag } from "../src/adapters/http/application-etag.js";
import { buildOpenApiDocument } from "../src/adapters/http/openapi.js";
import type { JobRepresentation } from "../src/application/contracts/commands.js";
import { completeStoredDraftJob } from "./support/complete-job.js";

const PORTAL_OPS = [
  "requestCandidateAccess",
  "verifyCandidateAccess",
  "revokeCandidateAccessSession",
  "getJobApplyProjection",
  "createCandidateApplication",
  "listMyApplications",
  "getMyApplication",
] as const;

interface ChallengeBody {
  email: string;
  token: string;
  expiresAt: string;
}

interface SessionBody {
  candidateId: string;
  sessionToken: string;
}

describe("Candidate Portal HTTP [ATS-HTTP-candidate-portal]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("exposes the Candidate Portal paths and security scheme in the OpenAPI document", () => {
    const document = buildOpenApiDocument() as {
      components: { securitySchemes: Record<string, unknown> };
      paths: Record<string, unknown>;
    };
    expect(document.components.securitySchemes.candidateAccessSession).toBeTruthy();
    for (const path of [
      "/v1/candidate-access/request",
      "/v1/candidate-access/verify",
      "/v1/candidate-access/revoke",
      "/v1/candidate-access/last-challenge",
      "/v1/jobs/{jobId}/apply",
      "/v1/candidate-applications",
      "/v1/me/applications",
      "/v1/me/applications/{applicationId}",
    ]) {
      expect(document.paths[path]).toBeTruthy();
    }
  });

  it("exercises the full candidate portal flow: request access, verify, apply projection, create, list/get, and conflict", async () => {
    const harness = createMemoryAtsHarness({
      now: () => new Date("2026-07-18T13:00:00.000Z"),
    });
    const recruiterToken = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token: recruiterToken,
    });
    const portal = await harness.provisionActor({
      type: "automation",
      displayName: "Candidate Portal Automation",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [...PORTAL_OPS],
    });

    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      authenticate: (token) => harness.authenticate(token),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: (id) => harness.auditOperationExists(id),
      resolvePortalActor: () => Promise.resolve(portal),
      captureLastAccessChallenge: () => harness.captureLastAccessChallenge(),
      logger: false,
    });
    servers.push(server);

    const openJob = await createOpenJobWithEliminatoryForm(
      harness,
      server,
      recruiterToken,
    );
    const freeText = openJob.screeningQuestions.find(
      (question) => question.kind === "free_text",
    );
    const choice = openJob.screeningQuestions.find(
      (question) => question.kind === "single_choice",
    );
    if (freeText === undefined || choice === undefined) {
      throw new Error("expected free_text and single_choice Screening Questions");
    }
    const yesOption = choice.options.find((option) => option.label === "Yes");
    const noOption = choice.options.find((option) => option.label === "No");
    if (yesOption === undefined || noOption === undefined) {
      throw new Error("expected Yes/No options");
    }

    // Candidate one: request access -> capture OTP -> verify -> apply projection -> active create.
    const email1 = `ada.${randomUUID()}@example.invalid`;
    const requestResponse = await server.inject({
      method: "POST",
      url: "/v1/candidate-access/request",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { email: email1 },
    });
    expect(requestResponse.statusCode).toBe(201);
    expect(requestResponse.json()).toMatchObject({ email: email1 });

    const challenge1 = await readLastChallenge(server);
    expect(challenge1.email).toBe(email1);

    const session1 = await verifyAccess(server, {
      email: email1,
      token: challenge1.token,
      name: "Ada Lovelace",
    });

    const applyProjection = await server.inject({
      method: "GET",
      url: `/v1/jobs/${openJob.id}/apply`,
      headers: { authorization: `Bearer ${session1.sessionToken}` },
    });
    expect(applyProjection.statusCode).toBe(200);
    const projection = applyProjection.json<{
      jobId: string;
      title: string;
      screeningQuestions: unknown[];
    }>();
    expect(projection.jobId).toBe(openJob.id);
    for (const question of projection.screeningQuestions) {
      expect(question).not.toHaveProperty("eliminatory");
      expect(question).not.toHaveProperty("passingOptionIds");
    }

    const activeCreate = await server.inject({
      method: "POST",
      url: "/v1/candidate-applications",
      headers: {
        authorization: `Bearer ${session1.sessionToken}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        jobId: openJob.id,
        resumeSnapshot: "Ada Lovelace resume text",
        screeningAnswers: [
          { questionId: freeText.id, text: "I love distributed systems" },
          { questionId: choice.id, optionId: yesOption.id },
        ],
      },
    });
    expect(activeCreate.statusCode).toBe(201);
    expect(activeCreate.json()).toMatchObject({
      candidateId: session1.candidateId,
      jobId: openJob.id,
      status: "active",
      screeningKnockout: false,
      version: 1,
    });
    const applicationId1 = String(activeCreate.headers["location"]).slice(
      "/v1/me/applications/".length,
    );
    expect(activeCreate.headers["location"]).toBe(
      `/v1/me/applications/${applicationId1}`,
    );
    expect(activeCreate.headers["etag"]).toBe(
      buildApplicationEtag({ applicationId: applicationId1, version: 1 }),
    );
    expect(activeCreate.headers["operation-id"]).toBeTruthy();

    // Second create for the same candidate+job -> uniqueness conflict.
    const conflict = await server.inject({
      method: "POST",
      url: "/v1/candidate-applications",
      headers: {
        authorization: `Bearer ${session1.sessionToken}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        jobId: openJob.id,
        resumeSnapshot: "A better resume",
        screeningAnswers: [
          { questionId: freeText.id, text: "Growth" },
          { questionId: choice.id, optionId: yesOption.id },
        ],
      },
    });
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toMatchObject({ code: "application_conflict" });

    // Getting the existing Application still works.
    const getExisting = await server.inject({
      method: "GET",
      url: `/v1/me/applications/${applicationId1}`,
      headers: { authorization: `Bearer ${session1.sessionToken}` },
    });
    expect(getExisting.statusCode).toBe(200);
    expect(getExisting.json()).toMatchObject({
      id: applicationId1,
      status: "active",
      screeningKnockout: false,
    });
    expect(getExisting.headers["etag"]).toBe(
      buildApplicationEtag({ applicationId: applicationId1, version: 1 }),
    );

    const list1 = await server.inject({
      method: "GET",
      url: "/v1/me/applications",
      headers: { authorization: `Bearer ${session1.sessionToken}` },
    });
    expect(list1.statusCode).toBe(200);
    expect(list1.json()).toMatchObject({
      data: [
        { id: applicationId1, status: "active", screeningKnockout: false },
      ],
    });

    // Second candidate session: eliminatory failure -> knockout create.
    const email2 = `grace.${randomUUID()}@example.invalid`;
    const requestResponse2 = await server.inject({
      method: "POST",
      url: "/v1/candidate-access/request",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { email: email2 },
    });
    expect(requestResponse2.statusCode).toBe(201);

    const challenge2 = await readLastChallenge(server);
    expect(challenge2.email).toBe(email2);

    const session2 = await verifyAccess(server, {
      email: email2,
      token: challenge2.token,
      name: "Grace Hopper",
    });

    const knockoutCreate = await server.inject({
      method: "POST",
      url: "/v1/candidate-applications",
      headers: {
        authorization: `Bearer ${session2.sessionToken}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        jobId: openJob.id,
        resumeSnapshot: "Grace Hopper resume text",
        screeningAnswers: [
          { questionId: freeText.id, text: "Growth" },
          { questionId: choice.id, optionId: noOption.id },
        ],
      },
    });
    expect(knockoutCreate.statusCode).toBe(201);
    expect(knockoutCreate.json()).toMatchObject({
      candidateId: session2.candidateId,
      jobId: openJob.id,
      status: "rejected",
      screeningKnockout: true,
    });
    const applicationId2 = String(knockoutCreate.headers["location"]).slice(
      "/v1/me/applications/".length,
    );

    const getKnockout = await server.inject({
      method: "GET",
      url: `/v1/me/applications/${applicationId2}`,
      headers: { authorization: `Bearer ${session2.sessionToken}` },
    });
    expect(getKnockout.statusCode).toBe(200);
    expect(getKnockout.json()).toMatchObject({
      status: "rejected",
      screeningKnockout: true,
    });

    // Candidate one's session cannot see candidate two's Application.
    const crossGet = await server.inject({
      method: "GET",
      url: `/v1/me/applications/${applicationId2}`,
      headers: { authorization: `Bearer ${session1.sessionToken}` },
    });
    expect(crossGet.statusCode).toBe(404);
    expect(crossGet.json()).toMatchObject({ code: "application_not_found" });

    // Revoking candidate one's session invalidates further requests with it.
    const revoke = await server.inject({
      method: "POST",
      url: "/v1/candidate-access/revoke",
      headers: {
        authorization: `Bearer ${session1.sessionToken}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {},
    });
    expect(revoke.statusCode).toBe(200);
    expect(revoke.json()).toMatchObject({
      candidateId: session1.candidateId,
      revoked: true,
    });

    const revokedList = await server.inject({
      method: "GET",
      url: "/v1/me/applications",
      headers: { authorization: `Bearer ${session1.sessionToken}` },
    });
    expect(revokedList.statusCode).toBe(401);
    expect(revokedList.json()).toMatchObject({
      code: "candidate_access_session_invalid",
    });
  });

  it("requires an Idempotency-Key for mutating candidate portal routes", async () => {
    const harness = createMemoryAtsHarness();
    const portal = await harness.provisionActor({
      type: "automation",
      displayName: "Candidate Portal Automation",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [...PORTAL_OPS],
    });
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      resolvePortalActor: () => Promise.resolve(portal),
      captureLastAccessChallenge: () => harness.captureLastAccessChallenge(),
      logger: false,
    });
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/v1/candidate-access/request",
      headers: { "content-type": "application/json" },
      payload: { email: "missing-key@example.invalid" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: "idempotency_key_required" });
  });

  it("rejects session-gated routes with 401 when no Bearer token is presented", async () => {
    const harness = createMemoryAtsHarness();
    const portal = await harness.provisionActor({
      type: "automation",
      displayName: "Candidate Portal Automation",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [...PORTAL_OPS],
    });
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      resolvePortalActor: () => Promise.resolve(portal),
      captureLastAccessChallenge: () => harness.captureLastAccessChallenge(),
      logger: false,
    });
    servers.push(server);

    const response = await server.inject({
      method: "GET",
      url: "/v1/me/applications",
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ code: "unauthenticated" });
  });

  it("returns 503 portal_actor_unavailable when the portal Actor is not configured", async () => {
    const harness = createMemoryAtsHarness();
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      resolvePortalActor: () => Promise.resolve(null),
      logger: false,
    });
    servers.push(server);

    const response = await server.inject({
      method: "POST",
      url: "/v1/candidate-access/request",
      headers: {
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { email: "unavailable@example.invalid" },
    });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: "portal_actor_unavailable" });
  });

  it("returns 404 for last-challenge before any access has been requested, when the dependency is wired", async () => {
    const harness = createMemoryAtsHarness();
    const portal = await harness.provisionActor({
      type: "automation",
      displayName: "Candidate Portal Automation",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [...PORTAL_OPS],
    });
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      resolvePortalActor: () => Promise.resolve(portal),
      captureLastAccessChallenge: () => harness.captureLastAccessChallenge(),
      logger: false,
    });
    servers.push(server);

    const response = await server.inject({
      method: "GET",
      url: "/v1/candidate-access/last-challenge",
    });
    expect(response.statusCode).toBe(404);
  });

  it("does not register /v1/candidate-access/last-challenge when captureLastAccessChallenge is not provided", async () => {
    const harness = createMemoryAtsHarness();
    const portal = await harness.provisionActor({
      type: "automation",
      displayName: "Candidate Portal Automation",
      active: true,
      token: `token-${randomUUID()}`,
      allowedOperations: [...PORTAL_OPS],
    });
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      resolvePortalActor: () => Promise.resolve(portal),
      logger: false,
    });
    servers.push(server);

    const response = await server.inject({
      method: "GET",
      url: "/v1/candidate-access/last-challenge",
    });
    expect(response.statusCode).toBe(404);
  });
});

async function readLastChallenge(
  server: ReturnType<typeof buildHttpServer>,
): Promise<ChallengeBody> {
  const response = await server.inject({
    method: "GET",
    url: "/v1/candidate-access/last-challenge",
  });
  expect(response.statusCode).toBe(200);
  return response.json<ChallengeBody>();
}

async function verifyAccess(
  server: ReturnType<typeof buildHttpServer>,
  input: { email: string; token: string; name: string },
): Promise<SessionBody> {
  const response = await server.inject({
    method: "POST",
    url: "/v1/candidate-access/verify",
    headers: {
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
    },
    payload: input,
  });
  expect(response.statusCode).toBe(201);
  return response.json<SessionBody>();
}

async function createOpenJobWithEliminatoryForm(
  harness: ReturnType<typeof createMemoryAtsHarness>,
  server: ReturnType<typeof buildHttpServer>,
  recruiterToken: string,
): Promise<JobRepresentation> {
  const created = await server.inject({
    method: "POST",
    url: "/v1/jobs",
    headers: {
      authorization: `Bearer ${recruiterToken}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
    },
    payload: { title: "Backend Engineer" },
  });
  expect(created.statusCode).toBe(201);
  const job = created.json<JobRepresentation>();
  let etag = String(created.headers["etag"]);

  const yesId = randomUUID();
  const noId = randomUUID();
  const form = await server.inject({
    method: "PUT",
    url: `/v1/jobs/${job.id}/candidate-form`,
    headers: {
      authorization: `Bearer ${recruiterToken}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
      "if-match": etag,
    },
    payload: {
      screeningQuestions: [
        { prompt: "Why this role?", kind: "free_text" },
        {
          prompt: "Authorized to work in this location?",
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
  expect(form.statusCode).toBe(200);
  etag = String(form.headers["etag"]);

  const rubric = await server.inject({
    method: "PUT",
    url: `/v1/jobs/${job.id}/evaluation-rubric`,
    headers: {
      authorization: `Bearer ${recruiterToken}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
      "if-match": etag,
    },
    payload: {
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
  });
  expect(rubric.statusCode).toBe(200);
  etag = String(rubric.headers["etag"]);

  await completeStoredDraftJob({
    transactions: harness.transactions,
    jobId: job.id,
  });

  const opened = await server.inject({
    method: "POST",
    url: `/v1/jobs/${job.id}/open`,
    headers: {
      authorization: `Bearer ${recruiterToken}`,
      "content-type": "application/json",
      "idempotency-key": `key-${randomUUID()}`,
      "if-match": etag,
    },
    payload: {},
  });
  expect(opened.statusCode).toBe(200);
  return opened.json<JobRepresentation>();
}
