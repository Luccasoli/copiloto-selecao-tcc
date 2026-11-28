import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { SEED_JOB_CREATION_COPILOT } from "../src/demo/seed-constants.js";
import {
  callTool,
  jsonFromTool,
  mcpHeaders,
  provisionCopilot,
  succeededValue,
  toolNames,
  toolResult,
} from "./support/mcp-http.js";

describe("MCP Job allowlist tools [ATS-MCP-job-allowlist]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("rejects a tools/call outside the token allowlist with operation_not_allowed", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiter, server } = await provisionCopilot(harness);
    servers.push(server);

    const response = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "closeJob",
      arguments: {
        jobId: randomUUID(),
        expectedVersion: 1,
        idempotencyKey: `key-${randomUUID()}`,
      },
    });

    expect(response.statusCode).toBe(200);
    const result = toolResult(response);
    expect(result.isError).toBe(true);
    expect(jsonFromTool(result)).toMatchObject({
      outcome: "rejected",
      code: "operation_not_allowed",
    });
  });

  it("rejects openJob on an incomplete Job with job_incomplete", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiter, server } = await provisionCopilot(harness);
    servers.push(server);

    const created = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "createJob",
      arguments: {
        title: "Incomplete Draft",
        idempotencyKey: `key-${randomUUID()}`,
      },
    });
    expect(created.statusCode).toBe(200);
    const createdPayload = jsonFromTool(toolResult(created));
    expect(createdPayload.outcome).toBe("succeeded");
    const job = createdPayload.value as { id: string; version: number };

    const opened = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "openJob",
      arguments: {
        jobId: job.id,
        expectedVersion: job.version,
        idempotencyKey: `key-${randomUUID()}`,
      },
    });

    expect(opened.statusCode).toBe(200);
    const result = toolResult(opened);
    expect(result.isError).toBe(true);
    expect(jsonFromTool(result)).toMatchObject({
      outcome: "rejected",
      code: "job_incomplete",
    });
  });

  it("lists and gets Job Templates through MCP for the copiloto Actor", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiterToken, server } = await provisionCopilot(harness);
    servers.push(server);

    const created = await server.inject({
      method: "POST",
      url: "/v1/job-templates",
      headers: {
        authorization: `Bearer ${recruiterToken}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { name: "Staff Engineer Blueprint" },
    });
    expect(created.statusCode).toBe(201);
    const template = created.json<{ id: string; name: string }>();

    const listed = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      name: "listJobTemplates",
      arguments: {},
    });
    expect(listed.statusCode).toBe(200);
    const listedTool = toolResult(listed);
    expect(listedTool.isError).not.toBe(true);
    expect(jsonFromTool(listedTool)).toMatchObject({
      outcome: "succeeded",
      value: {
        data: [expect.objectContaining({ id: template.id, name: template.name })],
        page: { nextCursor: null },
      },
    });

    const fetched = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      name: "getJobTemplate",
      arguments: { templateId: template.id },
      id: 2,
    });
    expect(fetched.statusCode).toBe(200);
    const fetchedTool = toolResult(fetched);
    expect(fetchedTool.isError).not.toBe(true);
    expect(jsonFromTool(fetchedTool)).toMatchObject({
      outcome: "succeeded",
      value: { id: template.id, name: "Staff Engineer Blueprint" },
    });
  });

  it("announces suggest tools for the copiloto Actor and stays up when the ATS query is absent", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiter, server } = await provisionCopilot(harness);
    servers.push(server);

    const listed = await server.inject({
      method: "POST",
      url: "/mcp",
      headers: mcpHeaders(SEED_JOB_CREATION_COPILOT.token),
      payload: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    expect(listed.statusCode).toBe(200);
    const names = toolNames(listed);
    expect(names).toEqual(
      expect.arrayContaining(["suggestJobSources", "suggestEvaluationRubric"]),
    );
    expect(names).not.toContain("createApplication");
    expect(names).not.toContain("listCandidates");

    const sources = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "suggestJobSources",
      arguments: { needle: "engineer" },
    });
    expect(sources.statusCode).toBe(200);
    expect(jsonFromTool(toolResult(sources))).toMatchObject({
      outcome: "rejected",
    });

    const rubric = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "suggestEvaluationRubric",
      arguments: { jobId: randomUUID() },
      id: 2,
    });
    expect(rubric.statusCode).toBe(200);
    expect(jsonFromTool(toolResult(rubric))).toMatchObject({
      outcome: "rejected",
    });
  });

  it("updates a Job Section with expectedVersion in the command payload and no If-Match header", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiter, server } = await provisionCopilot(harness);
    servers.push(server);

    const created = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "createJob",
      arguments: {
        title: "Staff Engineer",
        idempotencyKey: `key-${randomUUID()}`,
      },
    });
    const job = succeededValue(created) as { id: string; version: number };

    const updated = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "updateJobBasics",
      arguments: {
        jobId: job.id,
        expectedVersion: job.version,
        title: "Principal Engineer",
        department: "Engineering",
        employmentType: "full_time",
        seniority: "principal",
        headcount: 2,
        idempotencyKey: `key-${randomUUID()}`,
      },
      id: 2,
    });

    expect(updated.statusCode).toBe(200);
    expect(updated.headers.etag).toBeUndefined();
    expect(succeededValue(updated)).toMatchObject({
      id: job.id,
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
  });

  it("rejects an invalid Job Section enum with invalid_input and leaves REST GET intact", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiter, recruiterToken, server } = await provisionCopilot(harness);
    servers.push(server);

    const created = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "createJob",
      arguments: {
        title: "Staff Engineer",
        idempotencyKey: `key-${randomUUID()}`,
      },
    });
    const job = succeededValue(created) as { id: string; version: number };

    const updated = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "updateJobBasics",
      arguments: {
        jobId: job.id,
        expectedVersion: job.version,
        title: "Principal Engineer",
        department: "Engineering",
        employmentType: "not_a_type",
        seniority: "principal",
        headcount: 2,
        idempotencyKey: `key-${randomUUID()}`,
      },
      id: 2,
    });

    expect(updated.statusCode).toBe(200);
    expect(jsonFromTool(toolResult(updated))).toMatchObject({
      outcome: "rejected",
      code: "invalid_input",
    });

    const fetched = await server.inject({
      method: "GET",
      url: `/v1/jobs/${job.id}`,
      headers: { authorization: `Bearer ${recruiterToken}` },
    });
    expect(fetched.statusCode).toBe(200);
    expect(fetched.json()).toMatchObject({
      id: job.id,
      title: "Staff Engineer",
      status: "draft",
    });
  });

  it("rejects a mutating tool missing a required field with invalid_input", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiter, server } = await provisionCopilot(harness);
    servers.push(server);

    const created = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "createJob",
      arguments: {
        title: "Staff Engineer",
        idempotencyKey: `key-${randomUUID()}`,
      },
    });
    const job = succeededValue(created) as { id: string; version: number };

    const updated = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "updateJobBasics",
      arguments: {
        jobId: job.id,
        expectedVersion: job.version,
        department: "Engineering",
        employmentType: "full_time",
        seniority: "principal",
        headcount: 2,
        idempotencyKey: `key-${randomUUID()}`,
      },
      id: 2,
    });

    expect(updated.statusCode).toBe(200);
    const result = toolResult(updated);
    expect(result.isError).toBe(true);
    expect(jsonFromTool(result)).toMatchObject({
      outcome: "rejected",
      code: "invalid_input",
    });
  });

  it("materializes a Job from a Template and duplicates a Job through MCP", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiter, recruiterToken, server } = await provisionCopilot(harness);
    servers.push(server);

    const templateCreated = await server.inject({
      method: "POST",
      url: "/v1/job-templates",
      headers: {
        authorization: `Bearer ${recruiterToken}`,
        "content-type": "application/json",
        "idempotency-key": `key-${randomUUID()}`,
      },
      payload: { name: "Staff Engineer Blueprint" },
    });
    expect(templateCreated.statusCode).toBe(201);
    const template = templateCreated.json<{ id: string }>();

    const fromTemplate = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "createJobFromTemplate",
      arguments: {
        templateId: template.id,
        title: "Staff Engineer — Squad A",
        idempotencyKey: `key-${randomUUID()}`,
      },
    });
    expect(succeededValue(fromTemplate)).toMatchObject({
      title: "Staff Engineer — Squad A",
      status: "draft",
      sourcedFromTemplateId: template.id,
      sourcedFromJobId: null,
    });
    const materialized = succeededValue(fromTemplate) as { id: string };

    const duplicated = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "duplicateJob",
      arguments: {
        jobId: materialized.id,
        title: "Staff Engineer — Copy",
        idempotencyKey: `key-${randomUUID()}`,
      },
      id: 2,
    });
    expect(succeededValue(duplicated)).toMatchObject({
      title: "Staff Engineer — Copy",
      status: "draft",
      sourcedFromJobId: materialized.id,
      sourcedFromTemplateId: null,
    });
  });

  it("opens a complete Job through MCP using section, process, and rubric tools", async () => {
    const harness = createMemoryAtsHarness();
    const { recruiter, server } = await provisionCopilot(harness);
    servers.push(server);

    const created = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "createJob",
      arguments: {
        title: "Staff Engineer",
        idempotencyKey: `key-${randomUUID()}`,
      },
    });
    let job = succeededValue(created) as {
      id: string;
      version: number;
      hiringProcess: { stages: Array<{ id: string; name: string }> };
    };
    const screeningId = job.hiringProcess.stages[0]?.id;
    const interviewId = job.hiringProcess.stages[1]?.id;
    const offerId = job.hiringProcess.stages[2]?.id;
    if (
      screeningId === undefined ||
      interviewId === undefined ||
      offerId === undefined
    ) {
      throw new Error("expected default Hiring Process Stages");
    }

    job = succeededValue(
      await callTool(server, {
        token: SEED_JOB_CREATION_COPILOT.token,
        delegatedRecruiterId: recruiter.id,
        name: "updateJobBasics",
        arguments: {
          jobId: job.id,
          expectedVersion: job.version,
          title: "Staff Engineer",
          department: "Engineering",
          employmentType: "full_time",
          seniority: "staff",
          headcount: 1,
          idempotencyKey: `key-${randomUUID()}`,
        },
      }),
    ) as typeof job;

    job = succeededValue(
      await callTool(server, {
        token: SEED_JOB_CREATION_COPILOT.token,
        delegatedRecruiterId: recruiter.id,
        name: "updateJobRoleDetails",
        arguments: {
          jobId: job.id,
          expectedVersion: job.version,
          description: "Build the ATS backend.",
          responsibilities: "Own the API.",
          requirements: "TypeScript.",
          idempotencyKey: `key-${randomUUID()}`,
        },
      }),
    ) as typeof job;

    job = succeededValue(
      await callTool(server, {
        token: SEED_JOB_CREATION_COPILOT.token,
        delegatedRecruiterId: recruiter.id,
        name: "updateJobLocationWorkMode",
        arguments: {
          jobId: job.id,
          expectedVersion: job.version,
          workMode: "remote",
          idempotencyKey: `key-${randomUUID()}`,
        },
      }),
    ) as typeof job;

    job = succeededValue(
      await callTool(server, {
        token: SEED_JOB_CREATION_COPILOT.token,
        delegatedRecruiterId: recruiter.id,
        name: "updateJobCompensation",
        arguments: {
          jobId: job.id,
          expectedVersion: job.version,
          currency: "BRL",
          salaryMin: 10000,
          salaryMax: 20000,
          payPeriod: "monthly",
          idempotencyKey: `key-${randomUUID()}`,
        },
      }),
    ) as typeof job;

    job = succeededValue(
      await callTool(server, {
        token: SEED_JOB_CREATION_COPILOT.token,
        delegatedRecruiterId: recruiter.id,
        name: "updateJobRequisition",
        arguments: {
          jobId: job.id,
          expectedVersion: job.version,
          businessJustification: "Growth hire.",
          targetHireDate: "2099-01-01",
          costCenter: "ENG-100",
          idempotencyKey: `key-${randomUUID()}`,
        },
      }),
    ) as typeof job;

    job = succeededValue(
      await callTool(server, {
        token: SEED_JOB_CREATION_COPILOT.token,
        delegatedRecruiterId: recruiter.id,
        name: "updateJobHiringTeam",
        arguments: {
          jobId: job.id,
          expectedVersion: job.version,
          hiringManagerName: "Ada Recruiter",
          idempotencyKey: `key-${randomUUID()}`,
        },
      }),
    ) as typeof job;

    job = succeededValue(
      await callTool(server, {
        token: SEED_JOB_CREATION_COPILOT.token,
        delegatedRecruiterId: recruiter.id,
        name: "updateJobCandidateForm",
        arguments: {
          jobId: job.id,
          expectedVersion: job.version,
          screeningQuestions: [],
          idempotencyKey: `key-${randomUUID()}`,
        },
      }),
    ) as typeof job;

    job = succeededValue(
      await callTool(server, {
        token: SEED_JOB_CREATION_COPILOT.token,
        delegatedRecruiterId: recruiter.id,
        name: "reconfigureHiringProcess",
        arguments: {
          jobId: job.id,
          expectedVersion: job.version,
          stages: [
            { id: screeningId, name: "Phone Screen" },
            { id: interviewId, name: "Interview" },
            { id: offerId, name: "Offer" },
          ],
          idempotencyKey: `key-${randomUUID()}`,
        },
      }),
    ) as typeof job;

    job = succeededValue(
      await callTool(server, {
        token: SEED_JOB_CREATION_COPILOT.token,
        delegatedRecruiterId: recruiter.id,
        name: "reconfigureEvaluationRubric",
        arguments: {
          jobId: job.id,
          expectedVersion: job.version,
          stages: [
            {
              stageId: screeningId,
              criteria: [
                {
                  name: "Communication",
                  description: "Writes clearly.",
                },
              ],
            },
          ],
          idempotencyKey: `key-${randomUUID()}`,
        },
      }),
    ) as typeof job;

    const opened = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      delegatedRecruiterId: recruiter.id,
      name: "openJob",
      arguments: {
        jobId: job.id,
        expectedVersion: job.version,
        idempotencyKey: `key-${randomUUID()}`,
      },
    });
    expect(succeededValue(opened)).toMatchObject({
      id: job.id,
      status: "open",
      title: "Staff Engineer",
    });

    const listed = await callTool(server, {
      token: SEED_JOB_CREATION_COPILOT.token,
      name: "listJobs",
      arguments: { status: "open" },
      id: 99,
    });
    expect(succeededValue(listed)).toMatchObject({
      data: [expect.objectContaining({ id: job.id, status: "open" })],
    });
  });
});
