import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import type {
  JobRepresentation,
  JobTemplateRepresentation,
} from "../src/application/contracts/commands.js";

describe("Job Template materialization HTTP [ATS-HTTP-job-template-materialize]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("creates a template from a Job, a Job from a template, and duplicates a Job", async () => {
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
        "15151515-1515-4151-8151-151515151515",
        "16161616-1616-4161-8161-161616161616",
        "17171717-1717-4171-8171-171717171717",
        "18181818-1818-4181-8181-181818181818",
        "19191919-1919-4191-8191-191919191919",
        "1a1a1a1a-1a1a-41a1-81a1-1a1a1a1a1a1a",
        "1b1b1b1b-1b1b-41b1-81b1-1b1b1b1b1b1b",
        "1c1c1c1c-1c1c-41c1-81c1-1c1c1c1c1c1c",
        "1d1d1d1d-1d1d-41d1-81d1-1d1d1d1d1d1d",
        "1e1e1e1e-1e1e-41e1-81e1-1e1e1e1e1e1e",
        "1f1f1f1f-1f1f-41f1-81f1-1f1f1f1f1f1f",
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

    const sourceJob = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { title: "Staff Engineer" },
    });
    expect(sourceJob.statusCode).toBe(201);
    const source = sourceJob.json<JobRepresentation>();

    const fromJob = await server.inject({
      method: "POST",
      url: "/v1/job-templates/from-job",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        jobId: source.id,
        name: "Staff Engineer Blueprint",
      },
    });
    expect(fromJob.statusCode).toBe(201);
    expect(fromJob.headers.location).toMatch(/^\/v1\/job-templates\//);
    const template = fromJob.json<JobTemplateRepresentation>();
    expect(template).toMatchObject({
      name: "Staff Engineer Blueprint",
      title: null,
      hiringManagerName: null,
      targetHireDate: null,
    });
    expect(template).not.toHaveProperty("status");

    const fromTemplate = await server.inject({
      method: "POST",
      url: "/v1/jobs/from-template",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        templateId: template.id,
        title: "Staff Engineer — Squad A",
      },
    });
    expect(fromTemplate.statusCode).toBe(201);
    expect(fromTemplate.headers.location).toMatch(/^\/v1\/jobs\//);
    expect(fromTemplate.json<JobRepresentation>()).toMatchObject({
      title: "Staff Engineer — Squad A",
      status: "draft",
      sourcedFromTemplateId: template.id,
      sourcedFromJobId: null,
    });

    const duplicated = await server.inject({
      method: "POST",
      url: `/v1/jobs/${source.id}/duplicate`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: {
        title: "Staff Engineer — Copy",
      },
    });
    expect(duplicated.statusCode).toBe(201);
    expect(duplicated.headers.location).toMatch(/^\/v1\/jobs\//);
    expect(duplicated.json<JobRepresentation>()).toMatchObject({
      title: "Staff Engineer — Copy",
      status: "draft",
      sourcedFromJobId: source.id,
      sourcedFromTemplateId: null,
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
