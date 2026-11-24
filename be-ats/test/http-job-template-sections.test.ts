import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildJobTemplateEtag } from "../src/adapters/http/job-template-etag.js";
import type { JobTemplateRepresentation } from "../src/application/contracts/commands.js";
import { fingerprintFor } from "./support/complete-job.js";

describe("Job Template Section HTTP [ATS-HTTP-job-template-sections]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("updates Basics, Role details, Hiring Process, and Evaluation Rubric with If-Match", async () => {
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
      ]),
      now: () => new Date("2026-07-18T13:00:00.000Z"),
    });
    const token = `token-${randomUUID()}`;
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const created = await harness.application.execute(
      { type: "createJobTemplate", name: "Staff Engineer Blueprint" },
      {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ create: "template" }),
        },
      },
    );
    expect(created.outcome).toBe("succeeded");
    if (created.outcome !== "succeeded") {
      throw new Error("expected createJobTemplate success");
    }
    const template = created.value as JobTemplateRepresentation;

    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const basics = await server.inject({
      method: "PUT",
      url: `/v1/job-templates/${template.id}/basics`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobTemplateEtag({
          templateId: template.id,
          version: 1,
        }),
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
      buildJobTemplateEtag({ templateId: template.id, version: 2 }),
    );
    expect(basics.json<JobTemplateRepresentation>()).toMatchObject({
      name: "Staff Engineer Blueprint",
      title: "Principal Engineer",
      department: "Engineering",
      version: 2,
      jobSections: {
        basics: { status: "complete", missingFields: [] },
      },
    });

    const roleDetails = await server.inject({
      method: "PUT",
      url: `/v1/job-templates/${template.id}/role-details`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobTemplateEtag({
          templateId: template.id,
          version: 2,
        }),
      },
      payload: {
        description: "Build the ATS backend.",
        responsibilities: "Own the API.",
        requirements: "TypeScript.",
      },
    });
    expect(roleDetails.statusCode).toBe(200);
    expect(roleDetails.json<JobTemplateRepresentation>()).toMatchObject({
      description: "Build the ATS backend.",
      version: 3,
      jobSections: {
        role_details: { status: "complete", missingFields: [] },
      },
    });

    const process = await server.inject({
      method: "PUT",
      url: `/v1/job-templates/${template.id}/hiring-process`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobTemplateEtag({
          templateId: template.id,
          version: 3,
        }),
      },
      payload: {
        stages: [{ name: "Phone Screen" }, { name: "Onsite" }],
      },
    });
    expect(process.statusCode).toBe(200);
    const processBody = process.json<JobTemplateRepresentation>();
    expect(processBody).toMatchObject({
      version: 4,
      hiringProcess: {
        stages: [
          { name: "Phone Screen", position: 0 },
          { name: "Onsite", position: 1 },
        ],
      },
    });
    const phoneScreenId = processBody.hiringProcess.stages[0]?.id;
    if (phoneScreenId === undefined) {
      throw new Error("expected Phone Screen stage");
    }

    const rubric = await server.inject({
      method: "PUT",
      url: `/v1/job-templates/${template.id}/evaluation-rubric`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
        "if-match": buildJobTemplateEtag({
          templateId: template.id,
          version: 4,
        }),
      },
      payload: {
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
        ],
      },
    });
    expect(rubric.statusCode).toBe(200);
    expect(rubric.json<JobTemplateRepresentation>()).toMatchObject({
      version: 5,
      evaluationRubric: {
        stages: [
          {
            stageId: phoneScreenId,
            criteria: [
              {
                name: "Communication",
                description: "Clear answers",
                position: 0,
              },
            ],
          },
        ],
      },
    });
  });

  it("requires If-Match for Job Template section updates", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    const recruiter = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });
    const created = await harness.application.execute(
      { type: "createJobTemplate", name: "Blueprint" },
      {
        actor: recruiter,
        correlationId: randomUUID(),
        idempotency: {
          key: `key-${randomUUID()}`,
          fingerprint: fingerprintFor({ create: "template-if-match" }),
        },
      },
    );
    if (created.outcome !== "succeeded") {
      throw new Error("expected createJobTemplate success");
    }
    const template = created.value as JobTemplateRepresentation;
    const server = buildAuthenticatedServer(harness);
    servers.push(server);

    const missing = await server.inject({
      method: "PUT",
      url: `/v1/job-templates/${template.id}/basics`,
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
