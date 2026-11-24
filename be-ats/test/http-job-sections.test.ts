import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildJobEtag } from "../src/adapters/http/job-etag.js";
import type { JobRepresentation } from "../src/application/contracts/commands.js";

describe("Job Section HTTP [ATS-HTTP-job-sections]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("updates Basics and Role details with If-Match and completeness", async () => {
    const harness = createMemoryAtsHarness({
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
        "33333333-3333-4333-8333-333333333333",
        "44444444-4444-4444-8444-444444444444",
        "55555555-5555-4555-8555-555555555555",
        "66666666-6666-4666-8666-666666666666",
        "77777777-7777-4777-8777-777777777777",
      ]),
      now: () => new Date("2026-07-18T13:00:00.000Z"),
    });
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const created = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        title: "Staff Engineer",
      },
    });
    expect(created.statusCode).toBe(201);
    const job = created.json<JobRepresentation>();

    const basics = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/basics`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 1 }),
      },
      payload: {
        title: "Principal Engineer",
        department: "Engineering",
        employmentType: "full_time",
        seniority: "principal",
        headcount: 2,
      },
    });

    expect(basics.statusCode).toBe(200);
    expect(basics.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 2 }),
    );
    expect(basics.json<JobRepresentation>()).toMatchObject({
      title: "Principal Engineer",
      department: "Engineering",
      employmentType: "full_time",
      seniority: "principal",
      headcount: 2,
      version: 2,
      jobSections: {
        basics: { status: "complete", missingFields: [] },
      },
    });

    const roleDetails = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/role-details`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 2 }),
      },
      payload: {
        description: "Build the ATS backend.",
        responsibilities: "Own the API.",
        requirements: "TypeScript.",
      },
    });

    expect(roleDetails.statusCode).toBe(200);
    expect(roleDetails.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 3 }),
    );
    expect(roleDetails.json<JobRepresentation>()).toMatchObject({
      description: "Build the ATS backend.",
      responsibilities: "Own the API.",
      requirements: "TypeScript.",
      niceToHaves: null,
      version: 3,
      jobSections: {
        role_details: { status: "complete", missingFields: [] },
      },
    });
  });

  it("updates Location & work mode and Compensation with If-Match and completeness", async () => {
    const harness = createMemoryAtsHarness({
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
        "33333333-3333-4333-8333-333333333333",
        "44444444-4444-4444-8444-444444444444",
        "55555555-5555-4555-8555-555555555555",
        "66666666-6666-4666-8666-666666666666",
        "77777777-7777-4777-8777-777777777777",
      ]),
      now: () => new Date("2026-07-18T13:00:00.000Z"),
    });
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const created = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        title: "Staff Engineer",
      },
    });
    expect(created.statusCode).toBe(201);
    const job = created.json<JobRepresentation>();

    const location = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/location-work-mode`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 1 }),
      },
      payload: {
        workMode: "hybrid",
        location: "São Paulo",
        timezone: "America/Sao_Paulo",
      },
    });

    expect(location.statusCode).toBe(200);
    expect(location.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 2 }),
    );
    expect(location.json<JobRepresentation>()).toMatchObject({
      workMode: "hybrid",
      location: "São Paulo",
      timezone: "America/Sao_Paulo",
      version: 2,
      jobSections: {
        location_work_mode: { status: "complete", missingFields: [] },
      },
    });

    const compensation = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/compensation`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 2 }),
      },
      payload: {
        currency: "BRL",
        salaryMin: 10000,
        salaryMax: 20000,
        payPeriod: "monthly",
      },
    });

    expect(compensation.statusCode).toBe(200);
    expect(compensation.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 3 }),
    );
    expect(compensation.json<JobRepresentation>()).toMatchObject({
      currency: "BRL",
      salaryMin: 10000,
      salaryMax: 20000,
      payPeriod: "monthly",
      benefitsSummary: null,
      version: 3,
      jobSections: {
        compensation: { status: "complete", missingFields: [] },
      },
    });
  });

  it("updates Requisition and Hiring team with If-Match and completeness", async () => {
    const harness = createMemoryAtsHarness({
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
        "33333333-3333-4333-8333-333333333333",
        "44444444-4444-4444-8444-444444444444",
        "55555555-5555-4555-8555-555555555555",
        "66666666-6666-4666-8666-666666666666",
        "77777777-7777-4777-8777-777777777777",
      ]),
      now: () => new Date("2026-07-18T13:00:00.000Z"),
    });
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const created = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        title: "Staff Engineer",
      },
    });
    expect(created.statusCode).toBe(201);
    const job = created.json<JobRepresentation>();

    const requisition = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/requisition`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 1 }),
      },
      payload: {
        businessJustification: "Backfill for attrition.",
        targetHireDate: "2026-09-01",
        costCenter: "ENG-200",
      },
    });

    expect(requisition.statusCode).toBe(200);
    expect(requisition.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 2 }),
    );
    expect(requisition.json<JobRepresentation>()).toMatchObject({
      businessJustification: "Backfill for attrition.",
      targetHireDate: "2026-09-01",
      costCenter: "ENG-200",
      version: 2,
      jobSections: {
        requisition: { status: "complete", missingFields: [] },
      },
    });

    const hiringTeam = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/hiring-team`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 2 }),
      },
      payload: {
        hiringManagerName: "Jordan Manager",
      },
    });

    expect(hiringTeam.statusCode).toBe(200);
    expect(hiringTeam.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 3 }),
    );
    expect(hiringTeam.json<JobRepresentation>()).toMatchObject({
      hiringManagerName: "Jordan Manager",
      backupRecruiterNote: null,
      version: 3,
      jobSections: {
        hiring_team: { status: "complete", missingFields: [] },
      },
    });
  });

  it("updates Candidate form with Screening Questions and If-Match", async () => {
    const harness = createMemoryAtsHarness({
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
        "33333333-3333-4333-8333-333333333333",
        "44444444-4444-4444-8444-444444444444",
        "55555555-5555-4555-8555-555555555555",
        "66666666-6666-4666-8666-666666666666",
        "77777777-7777-4777-8777-777777777777",
        "88888888-8888-4888-8888-888888888888",
      ]),
      now: () => new Date("2026-07-18T13:00:00.000Z"),
    });
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const created = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        title: "Staff Engineer",
      },
    });
    expect(created.statusCode).toBe(201);
    const job = created.json<JobRepresentation>();

    const candidateForm = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/candidate-form`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 1 }),
      },
      payload: {
        screeningQuestions: [
          { prompt: " Are you authorized to work? " },
          { prompt: "Years of TypeScript experience?" },
        ],
      },
    });

    expect(candidateForm.statusCode).toBe(200);
    expect(candidateForm.headers.etag).toBe(
      buildJobEtag({ jobId: job.id, version: 2 }),
    );
    expect(candidateForm.json<JobRepresentation>()).toMatchObject({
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
      jobSections: {
        candidate_form: { status: "complete", missingFields: [] },
      },
    });
  });

  it("accepts enriched single_choice Screening Questions and rejects invalid eliminatory config", async () => {
    const harness = createMemoryAtsHarness({
      createId: sequentialIds([
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
        "33333333-3333-4333-8333-333333333333",
        "44444444-4444-4444-8444-444444444444",
        "55555555-5555-4555-8555-555555555555",
        "66666666-6666-4666-8666-666666666666",
        "77777777-7777-4777-8777-777777777777",
        "88888888-8888-4888-8888-888888888888",
      ]),
      now: () => new Date("2026-07-18T13:00:00.000Z"),
    });
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const created = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        title: "Staff Engineer",
      },
    });
    expect(created.statusCode).toBe(201);
    const job = created.json<JobRepresentation>();

    const yesId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const noId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const candidateForm = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/candidate-form`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 1 }),
      },
      payload: {
        screeningQuestions: [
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

    expect(candidateForm.statusCode).toBe(200);
    expect(candidateForm.json<JobRepresentation>()).toMatchObject({
      screeningQuestions: [
        {
          prompt: "Authorized to work?",
          position: 0,
          kind: "single_choice",
          options: [
            { id: yesId, label: "Yes" },
            { id: noId, label: "No" },
          ],
          eliminatory: true,
          passingOptionIds: [yesId],
        },
      ],
    });

    const invalid = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/candidate-form`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobEtag({ jobId: job.id, version: 2 }),
      },
      payload: {
        screeningQuestions: [
          {
            prompt: "Authorized to work?",
            kind: "single_choice",
            options: [
              { id: yesId, label: "Yes" },
              { id: noId, label: "No" },
            ],
            eliminatory: true,
            passingOptionIds: ["dddddddd-dddd-4ddd-8ddd-dddddddddddd"],
          },
        ],
      },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toMatchObject({ code: "invalid_input" });
  });

  it("requires If-Match on Basics updates", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const created = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        title: "Staff Engineer",
      },
    });
    const job = created.json<JobRepresentation>();

    const missing = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${job.id}/basics`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        title: "Staff Engineer",
        department: "Engineering",
        employmentType: "full_time",
        seniority: "senior",
        headcount: 1,
      },
    });
    expect(missing.statusCode).toBe(428);
    expect(missing.json()).toMatchObject({
      status: 428,
      code: "if_match_required",
    });
  });
});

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

function buildAuthenticatedServer(
  harness: ReturnType<typeof createMemoryAtsHarness>,
) {
  return buildHttpServer({
    readiness: { isReady: () => Promise.resolve(true) },
    application: harness.application,
    authenticate: (token) => harness.authenticate(token),
    findActorById: (id) => harness.findActorById(id),
    auditOperationExists: (operationId) =>
      harness.auditOperationExists(operationId),
  });
}
