import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../src/adapters/memory/harness.js";
import { buildHttpServer } from "../src/adapters/http/server.js";
import { buildJobEtag } from "../src/adapters/http/job-etag.js";
import { buildOpenApiDocument } from "../src/adapters/http/openapi.js";
import {
  OPENAPI_EXAMPLES,
  OPENAPI_JOB_SECTION_EXAMPLES,
  OPENAPI_JOB_TEMPLATE_SECTION_EXAMPLES,
} from "../src/adapters/http/openapi-examples.js";
import type {
  JobRepresentation,
  JobTemplateRepresentation,
} from "../src/application/contracts/commands.js";
import { buildJobTemplateEtag } from "../src/adapters/http/job-template-etag.js";
import { completeStoredDraftJob } from "./support/complete-job.js";

describe("OpenAPI 3.1 validation and executable examples [ATS-HTTP-018]", () => {
  const servers: Array<ReturnType<typeof buildHttpServer>> = [];

  afterEach(async () => {
    await Promise.all(servers.splice(0).map(async (server) => server.close()));
  });

  it("emits a valid OpenAPI 3.1 document with documented examples", () => {
    const document = buildOpenApiDocument() as {
      openapi: string;
      info: {
        title: string;
        version: string;
        description: string;
        contact: { name: string; url: string };
      };
      servers: Array<{ url: string }>;
      tags: Array<{ name: string }>;
      paths: Record<
        string,
        Record<
          string,
          {
            requestBody?: {
              content?: Record<
                string,
                {
                  example?: unknown;
                  examples?: Record<string, { value?: unknown }>;
                }
              >;
            };
            responses?: Record<
              string,
              {
                content?: Record<
                  string,
                  {
                    example?: unknown;
                    examples?: Record<string, { value?: unknown }>;
                  }
                >;
              }
            >;
          }
        >
      >;
      components: { securitySchemes: Record<string, unknown> };
      "x-examples": typeof OPENAPI_EXAMPLES;
    };

    expect(document.openapi).toBe("3.1.0");
    expect(document.info.title).toBeTruthy();
    expect(document.info.version).toBeTruthy();
    expect(document.info.description).toBeTruthy();
    expect(document.info.contact.name).toBeTruthy();
    expect(document.servers.length).toBeGreaterThan(0);
    expect(document.components.securitySchemes.bearerAuth).toBeTruthy();
    expect(Object.keys(document.paths).length).toBeGreaterThan(5);
    expect(document["x-examples"]).toEqual(OPENAPI_EXAMPLES);
    expect(
      document.paths["/v1/jobs"]?.post?.requestBody?.content?.[
        "application/json"
      ]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createJobRequest);
    expect(
      document.paths["/v1/jobs"]?.post?.responses?.["201"]?.content?.[
        "application/json"
      ]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createJobResponse);
    expect(OPENAPI_EXAMPLES.createJobRequest).toEqual({
      title: "Staff Engineer",
    });
    expect(OPENAPI_EXAMPLES.createJobRequest).not.toHaveProperty(
      "description",
    );

    for (const section of OPENAPI_JOB_SECTION_EXAMPLES) {
      const request = OPENAPI_EXAMPLES[section.requestKey];
      const response = OPENAPI_EXAMPLES[section.responseKey];
      expect(request).toBeTruthy();
      expect(response).toBeTruthy();
      expect(
        document.paths[section.path]?.put?.requestBody?.content?.[
          "application/json"
        ]?.example,
      ).toEqual(request);
      expect(
        document.paths[section.path]?.put?.responses?.["200"]?.content?.[
          "application/json"
        ]?.example,
      ).toEqual(response);
    }

    expect(
      document.paths["/v1/job-templates"]?.post?.requestBody?.content?.[
        "application/json"
      ]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createJobTemplateRequest);
    expect(
      document.paths["/v1/job-templates"]?.post?.responses?.["201"]?.content?.[
        "application/json"
      ]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createJobTemplateResponse);
    expect(OPENAPI_EXAMPLES.createJobTemplateRequest).toEqual({
      name: "Staff Engineer Blueprint",
    });

    for (const section of OPENAPI_JOB_TEMPLATE_SECTION_EXAMPLES) {
      const request = OPENAPI_EXAMPLES[section.requestKey];
      const response = OPENAPI_EXAMPLES[section.responseKey];
      expect(request).toBeTruthy();
      expect(response).toBeTruthy();
      expect(
        document.paths[section.path]?.put?.requestBody?.content?.[
          "application/json"
        ]?.example,
      ).toEqual(request);
      expect(
        document.paths[section.path]?.put?.responses?.["200"]?.content?.[
          "application/json"
        ]?.example,
      ).toEqual(response);
    }

    expect(
      document.paths["/v1/job-templates/from-job"]?.post?.requestBody?.content?.[
        "application/json"
      ]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createJobTemplateFromJobRequest);
    expect(
      document.paths["/v1/job-templates/from-job"]?.post?.responses?.["201"]
        ?.content?.["application/json"]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createJobTemplateFromJobResponse);
    expect(
      document.paths["/v1/jobs/from-template"]?.post?.requestBody?.content?.[
        "application/json"
      ]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createJobFromTemplateRequest);
    expect(
      document.paths["/v1/jobs/from-template"]?.post?.responses?.["201"]
        ?.content?.["application/json"]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createJobFromTemplateResponse);
    expect(
      document.paths["/v1/jobs/{jobId}/duplicate"]?.post?.requestBody?.content?.[
        "application/json"
      ]?.example,
    ).toEqual(OPENAPI_EXAMPLES.duplicateJobRequest);
    expect(
      document.paths["/v1/jobs/{jobId}/duplicate"]?.post?.responses?.["201"]
        ?.content?.["application/json"]?.example,
    ).toEqual(OPENAPI_EXAMPLES.duplicateJobResponse);

    expect(
      document.paths["/v1/applications"]?.post?.requestBody?.content?.[
        "application/json"
      ]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createApplicationRequest);
    expect(
      document.paths["/v1/applications"]?.post?.responses?.["201"]?.content?.[
        "application/json"
      ]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createApplicationResponse);
    expect(OPENAPI_EXAMPLES.createApplicationKnockoutResponse.status).toBe(
      "rejected",
    );
    expect(
      document.paths["/v1/applications"]?.post?.requestBody?.content?.[
        "application/json"
      ]?.examples?.knockoutRejected?.value,
    ).toEqual(OPENAPI_EXAMPLES.createApplicationKnockoutRequest);

    expect(document.components.securitySchemes.candidateAccessSession).toBeTruthy();
    expect(document.tags).toEqual(
      expect.arrayContaining([{ name: "Candidate Portal" }]),
    );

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

    expect(
      document.paths["/v1/candidate-access/request"]?.post?.requestBody
        ?.content?.["application/json"]?.example,
    ).toEqual(OPENAPI_EXAMPLES.requestCandidateAccessRequest);
    expect(
      document.paths["/v1/candidate-access/request"]?.post?.responses?.[
        "201"
      ]?.content?.["application/json"]?.example,
    ).toEqual(OPENAPI_EXAMPLES.requestCandidateAccessResponse);
    expect(
      document.paths["/v1/candidate-access/verify"]?.post?.requestBody
        ?.content?.["application/json"]?.example,
    ).toEqual(OPENAPI_EXAMPLES.verifyCandidateAccessRequest);
    expect(
      document.paths["/v1/candidate-access/verify"]?.post?.responses?.[
        "201"
      ]?.content?.["application/json"]?.example,
    ).toEqual(OPENAPI_EXAMPLES.verifyCandidateAccessResponse);
    expect(
      document.paths["/v1/jobs/{jobId}/apply"]?.get?.responses?.["200"]
        ?.content?.["application/json"]?.example,
    ).toEqual(OPENAPI_EXAMPLES.jobApplyProjectionResponse);
    expect(
      JSON.stringify(OPENAPI_EXAMPLES.jobApplyProjectionResponse),
    ).not.toContain("eliminatory");
    expect(
      JSON.stringify(OPENAPI_EXAMPLES.jobApplyProjectionResponse),
    ).not.toContain("passingOptionIds");
    expect(
      document.paths["/v1/candidate-applications"]?.post?.requestBody
        ?.content?.["application/json"]?.examples?.knockoutRejected?.value,
    ).toEqual(OPENAPI_EXAMPLES.createCandidateApplicationKnockoutRequest);
    expect(
      document.paths["/v1/candidate-applications"]?.post?.responses?.["201"]
        ?.content?.["application/json"]?.example,
    ).toEqual(OPENAPI_EXAMPLES.createCandidateApplicationResponse);
    expect(
      document.paths["/v1/me/applications"]?.get?.responses?.["200"]?.content
        ?.["application/json"]?.example,
    ).toEqual(OPENAPI_EXAMPLES.listMyApplicationsResponse);
    expect(
      document.paths["/v1/me/applications/{applicationId}"]?.get?.responses?.[
        "200"
      ]?.content?.["application/json"]?.examples?.knockoutRejected?.value,
    ).toEqual(OPENAPI_EXAMPLES.getMyApplicationKnockoutResponse);
  });

  it("executes documented createJob, Job Section, and createCandidate examples against the server", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "OpenAPI Recruiter",
      active: true,
      token,
    });
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: (id) => harness.auditOperationExists(id),
      logger: false,
    });
    servers.push(server);

    const job = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-job-${randomUUID()}`,
      },
      payload: OPENAPI_EXAMPLES.createJobRequest,
    });
    expect(job.statusCode).toBe(201);
    const created = job.json<JobRepresentation>();
    expect(created).toMatchObject({
      title: OPENAPI_EXAMPLES.createJobRequest.title,
      description: OPENAPI_EXAMPLES.createJobResponse.description,
      status: OPENAPI_EXAMPLES.createJobResponse.status,
      version: OPENAPI_EXAMPLES.createJobResponse.version,
      jobSections: OPENAPI_EXAMPLES.createJobResponse.jobSections,
    });

    const candidateFormQuestions =
      OPENAPI_EXAMPLES.updateJobCandidateFormRequest.screeningQuestions;
    const freeTextQuestion = candidateFormQuestions.find(
      (question) => question.kind === "free_text",
    );
    const choiceQuestion = candidateFormQuestions.find(
      (question) => question.kind === "single_choice",
    );
    if (freeTextQuestion === undefined || choiceQuestion === undefined) {
      throw new Error("expected free_text and single_choice candidate form examples");
    }

    const sectionUpdates = [
      {
        path: "basics",
        payload: OPENAPI_EXAMPLES.updateJobBasicsRequest,
        expected: {
          department: OPENAPI_EXAMPLES.updateJobBasicsRequest.department,
          employmentType:
            OPENAPI_EXAMPLES.updateJobBasicsRequest.employmentType,
          seniority: OPENAPI_EXAMPLES.updateJobBasicsRequest.seniority,
          headcount: OPENAPI_EXAMPLES.updateJobBasicsRequest.headcount,
          jobSections: {
            basics: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "role-details",
        payload: OPENAPI_EXAMPLES.updateJobRoleDetailsRequest,
        expected: {
          description: OPENAPI_EXAMPLES.updateJobRoleDetailsRequest.description,
          responsibilities:
            OPENAPI_EXAMPLES.updateJobRoleDetailsRequest.responsibilities,
          requirements:
            OPENAPI_EXAMPLES.updateJobRoleDetailsRequest.requirements,
          jobSections: {
            role_details: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "location-work-mode",
        payload: OPENAPI_EXAMPLES.updateJobLocationWorkModeRequest,
        expected: {
          workMode: OPENAPI_EXAMPLES.updateJobLocationWorkModeRequest.workMode,
          jobSections: {
            location_work_mode: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "compensation",
        payload: OPENAPI_EXAMPLES.updateJobCompensationRequest,
        expected: {
          currency: OPENAPI_EXAMPLES.updateJobCompensationRequest.currency,
          salaryMin: OPENAPI_EXAMPLES.updateJobCompensationRequest.salaryMin,
          salaryMax: OPENAPI_EXAMPLES.updateJobCompensationRequest.salaryMax,
          payPeriod: OPENAPI_EXAMPLES.updateJobCompensationRequest.payPeriod,
          jobSections: {
            compensation: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "requisition",
        payload: OPENAPI_EXAMPLES.updateJobRequisitionRequest,
        expected: {
          businessJustification:
            OPENAPI_EXAMPLES.updateJobRequisitionRequest.businessJustification,
          targetHireDate:
            OPENAPI_EXAMPLES.updateJobRequisitionRequest.targetHireDate,
          costCenter: OPENAPI_EXAMPLES.updateJobRequisitionRequest.costCenter,
          jobSections: {
            requisition: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "hiring-team",
        payload: OPENAPI_EXAMPLES.updateJobHiringTeamRequest,
        expected: {
          hiringManagerName:
            OPENAPI_EXAMPLES.updateJobHiringTeamRequest.hiringManagerName,
          jobSections: {
            hiring_team: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "candidate-form",
        payload: OPENAPI_EXAMPLES.updateJobCandidateFormRequest,
        expected: {
          screeningQuestions: [
            {
              prompt: freeTextQuestion.prompt,
              kind: "free_text",
            },
            {
              prompt: choiceQuestion.prompt,
              kind: "single_choice",
              eliminatory: true,
              options: choiceQuestion.options,
              passingOptionIds: choiceQuestion.passingOptionIds,
            },
          ],
          jobSections: {
            candidate_form: { status: "complete", missingFields: [] },
          },
        },
      },
    ] as const;

    let version = created.version;
    for (const update of sectionUpdates) {
      const response = await server.inject({
        method: "PUT",
        url: `/v1/jobs/${created.id}/${update.path}`,
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "idempotency-key": `openapi-${update.path}-${randomUUID()}`,
          "if-match": buildJobEtag({ jobId: created.id, version }),
        },
        payload: update.payload,
      });
      expect(response.statusCode).toBe(200);
      version += 1;
      expect(response.json<JobRepresentation>()).toMatchObject({
        ...update.expected,
        version,
      });
    }

    const candidate = await server.inject({
      method: "POST",
      url: "/v1/candidates",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-candidate-${randomUUID()}`,
      },
      payload: OPENAPI_EXAMPLES.createCandidateRequest,
    });
    expect(candidate.statusCode).toBe(201);
    expect(candidate.json()).toMatchObject({
      name: OPENAPI_EXAMPLES.createCandidateResponse.name,
      email: OPENAPI_EXAMPLES.createCandidateResponse.email,
      version: OPENAPI_EXAMPLES.createCandidateResponse.version,
    });
  });

  it("executes documented Job Template and materialization examples against the server", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "OpenAPI Recruiter",
      active: true,
      token,
    });
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: (id) => harness.auditOperationExists(id),
      logger: false,
    });
    servers.push(server);

    const templateResponse = await server.inject({
      method: "POST",
      url: "/v1/job-templates",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-template-${randomUUID()}`,
      },
      payload: OPENAPI_EXAMPLES.createJobTemplateRequest,
    });
    expect(templateResponse.statusCode).toBe(201);
    const template = templateResponse.json<JobTemplateRepresentation>();
    expect(template).toMatchObject({
      name: OPENAPI_EXAMPLES.createJobTemplateResponse.name,
      version: OPENAPI_EXAMPLES.createJobTemplateResponse.version,
      title: OPENAPI_EXAMPLES.createJobTemplateResponse.title,
      hiringProcess: OPENAPI_EXAMPLES.createJobTemplateResponse.hiringProcess,
    });

    const templateSectionUpdates = [
      {
        path: "basics",
        payload: OPENAPI_EXAMPLES.updateJobTemplateBasicsRequest,
        expected: {
          department: OPENAPI_EXAMPLES.updateJobTemplateBasicsRequest.department,
          jobSections: {
            basics: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "role-details",
        payload: OPENAPI_EXAMPLES.updateJobTemplateRoleDetailsRequest,
        expected: {
          description:
            OPENAPI_EXAMPLES.updateJobTemplateRoleDetailsRequest.description,
          jobSections: {
            role_details: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "location-work-mode",
        payload: OPENAPI_EXAMPLES.updateJobTemplateLocationWorkModeRequest,
        expected: {
          workMode:
            OPENAPI_EXAMPLES.updateJobTemplateLocationWorkModeRequest.workMode,
          jobSections: {
            location_work_mode: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "compensation",
        payload: OPENAPI_EXAMPLES.updateJobTemplateCompensationRequest,
        expected: {
          currency:
            OPENAPI_EXAMPLES.updateJobTemplateCompensationRequest.currency,
          jobSections: {
            compensation: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "requisition",
        payload: OPENAPI_EXAMPLES.updateJobTemplateRequisitionRequest,
        expected: {
          businessJustification:
            OPENAPI_EXAMPLES.updateJobTemplateRequisitionRequest
              .businessJustification,
          jobSections: {
            requisition: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "hiring-team",
        payload: OPENAPI_EXAMPLES.updateJobTemplateHiringTeamRequest,
        expected: {
          hiringManagerName:
            OPENAPI_EXAMPLES.updateJobTemplateHiringTeamRequest
              .hiringManagerName,
          jobSections: {
            hiring_team: { status: "complete", missingFields: [] },
          },
        },
      },
      {
        path: "candidate-form",
        payload: OPENAPI_EXAMPLES.updateJobTemplateCandidateFormRequest,
        expected: {
          jobSections: {
            candidate_form: { status: "complete", missingFields: [] },
          },
        },
      },
    ] as const;

    let version = template.version;
    for (const update of templateSectionUpdates) {
      const response = await server.inject({
        method: "PUT",
        url: `/v1/job-templates/${template.id}/${update.path}`,
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "idempotency-key": `openapi-template-${update.path}-${randomUUID()}`,
          "if-match": buildJobTemplateEtag({
            templateId: template.id,
            version,
          }),
        },
        payload: update.payload,
      });
      expect(response.statusCode).toBe(200);
      version += 1;
      expect(response.json<JobTemplateRepresentation>()).toMatchObject({
        ...update.expected,
        version,
      });
    }

    const hiringProcess = await server.inject({
      method: "PUT",
      url: `/v1/job-templates/${template.id}/hiring-process`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-template-hp-${randomUUID()}`,
        "if-match": buildJobTemplateEtag({
          templateId: template.id,
          version,
        }),
      },
      payload: OPENAPI_EXAMPLES.reconfigureJobTemplateHiringProcessRequest,
    });
    expect(hiringProcess.statusCode).toBe(200);
    version += 1;
    const afterHiringProcess =
      hiringProcess.json<JobTemplateRepresentation>();
    expect(afterHiringProcess.hiringProcess.stages).toHaveLength(3);

    const stageId = afterHiringProcess.hiringProcess.stages[0]?.id;
    if (stageId === undefined) {
      throw new Error("expected hiring process stage");
    }

    const rubric = await server.inject({
      method: "PUT",
      url: `/v1/job-templates/${template.id}/evaluation-rubric`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-template-rubric-${randomUUID()}`,
        "if-match": buildJobTemplateEtag({
          templateId: template.id,
          version,
        }),
      },
      payload: {
        stages: [
          {
            stageId,
            criteria: [
              {
                name: "Communication",
                description: "Clear written and verbal communication.",
              },
            ],
          },
        ],
      },
    });
    expect(rubric.statusCode).toBe(200);

    const sourceJob = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-source-job-${randomUUID()}`,
      },
      payload: OPENAPI_EXAMPLES.createJobRequest,
    });
    expect(sourceJob.statusCode).toBe(201);
    const source = sourceJob.json<JobRepresentation>();

    const fromJob = await server.inject({
      method: "POST",
      url: "/v1/job-templates/from-job",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-from-job-${randomUUID()}`,
      },
      payload: {
        jobId: source.id,
        name: OPENAPI_EXAMPLES.createJobTemplateFromJobRequest.name,
      },
    });
    expect(fromJob.statusCode).toBe(201);
    expect(fromJob.json<JobTemplateRepresentation>()).toMatchObject({
      name: OPENAPI_EXAMPLES.createJobTemplateFromJobRequest.name,
      title: null,
    });

    const fromTemplate = await server.inject({
      method: "POST",
      url: "/v1/jobs/from-template",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-from-template-${randomUUID()}`,
      },
      payload: {
        templateId: template.id,
        title: OPENAPI_EXAMPLES.createJobFromTemplateRequest.title,
      },
    });
    expect(fromTemplate.statusCode).toBe(201);
    expect(fromTemplate.json<JobRepresentation>()).toMatchObject({
      title: OPENAPI_EXAMPLES.createJobFromTemplateRequest.title,
      status: "draft",
      sourcedFromTemplateId: template.id,
    });

    const duplicated = await server.inject({
      method: "POST",
      url: `/v1/jobs/${source.id}/duplicate`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-duplicate-${randomUUID()}`,
      },
      payload: OPENAPI_EXAMPLES.duplicateJobRequest,
    });
    expect(duplicated.statusCode).toBe(201);
    expect(duplicated.json<JobRepresentation>()).toMatchObject({
      title: OPENAPI_EXAMPLES.duplicateJobRequest.title,
      status: "draft",
      sourcedFromJobId: source.id,
    });
  });

  it("executes documented createApplication active and knockout examples against the server", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    await harness.provisionActor({
      type: "recruiter",
      displayName: "OpenAPI Recruiter",
      active: true,
      token,
    });
    const server = buildHttpServer({
      readiness: { isReady: () => Promise.resolve(true) },
      application: harness.application,
      authenticate: (value) => harness.authenticate(value),
      findActorById: (id) => harness.findActorById(id),
      auditOperationExists: (id) => harness.auditOperationExists(id),
      logger: false,
    });
    servers.push(server);

    const job = await server.inject({
      method: "POST",
      url: "/v1/jobs",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-app-job-${randomUUID()}`,
      },
      payload: OPENAPI_EXAMPLES.createJobRequest,
    });
    expect(job.statusCode).toBe(201);
    const created = job.json<JobRepresentation>();
    let version = created.version;
    let etag = buildJobEtag({ jobId: created.id, version });

    for (const section of OPENAPI_JOB_SECTION_EXAMPLES) {
      const sectionSuffix = section.path.split("/").at(-1);
      if (sectionSuffix === undefined) {
        throw new Error(`expected section path suffix: ${section.path}`);
      }
      const response = await server.inject({
        method: "PUT",
        url: `/v1/jobs/${created.id}/${sectionSuffix}`,
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          "idempotency-key": `openapi-app-${section.path}-${randomUUID()}`,
          "if-match": etag,
        },
        payload: OPENAPI_EXAMPLES[section.requestKey],
      });
      expect(response.statusCode).toBe(200);
      version += 1;
      etag = buildJobEtag({ jobId: created.id, version });
    }

    const stages = created.hiringProcess.stages;
    const rubric = await server.inject({
      method: "PUT",
      url: `/v1/jobs/${created.id}/evaluation-rubric`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-app-rubric-${randomUUID()}`,
        "if-match": etag,
      },
      payload: {
        stages: stages.map((stage) => ({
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
    version += 1;
    etag = buildJobEtag({ jobId: created.id, version });

    await completeStoredDraftJob({
      transactions: harness.transactions,
      jobId: created.id,
    });

    const opened = await server.inject({
      method: "POST",
      url: `/v1/jobs/${created.id}/open`,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-app-open-${randomUUID()}`,
        "if-match": etag,
      },
      payload: {},
    });
    expect(opened.statusCode).toBe(200);
    const openJob = opened.json<JobRepresentation>();
    const freeText = openJob.screeningQuestions.find(
      (question) => question.kind === "free_text",
    );
    const choice = openJob.screeningQuestions.find(
      (question) => question.kind === "single_choice",
    );
    if (freeText === undefined || choice === undefined) {
      throw new Error("expected free_text and single_choice on open Job");
    }
    const passingOption = choice.options.find((option) =>
      choice.passingOptionIds.includes(option.id),
    );
    const failingOption = choice.options.find(
      (option) => !choice.passingOptionIds.includes(option.id),
    );
    if (passingOption === undefined || failingOption === undefined) {
      throw new Error("expected passing and failing options");
    }

    const activeCandidate = await server.inject({
      method: "POST",
      url: "/v1/candidates",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-app-candidate-active-${randomUUID()}`,
      },
      payload: {
        name: "Active Candidate",
        email: `active.${randomUUID()}@example.invalid`,
      },
    });
    expect(activeCandidate.statusCode).toBe(201);
    const activeCandidateId = String(
      activeCandidate.headers["location"],
    ).slice("/v1/candidates/".length);

    const activeCreate = await server.inject({
      method: "POST",
      url: "/v1/applications",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-app-create-active-${randomUUID()}`,
      },
      payload: {
        candidateId: activeCandidateId,
        jobId: openJob.id,
        resumeSnapshot:
          OPENAPI_EXAMPLES.createApplicationRequest.resumeSnapshot,
        screeningAnswers: [
          {
            questionId: freeText.id,
            text: "Yes, I can work remotely from Brazil.",
          },
          {
            questionId: choice.id,
            optionId: passingOption.id,
          },
        ],
      },
    });
    expect(activeCreate.statusCode).toBe(201);
    expect(activeCreate.json()).toMatchObject({
      status: OPENAPI_EXAMPLES.createApplicationResponse.status,
      resumeSnapshot:
        OPENAPI_EXAMPLES.createApplicationRequest.resumeSnapshot,
    });

    const knockoutCandidate = await server.inject({
      method: "POST",
      url: "/v1/candidates",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-app-candidate-knockout-${randomUUID()}`,
      },
      payload: {
        name: "Knockout Candidate",
        email: `knockout.${randomUUID()}@example.invalid`,
      },
    });
    expect(knockoutCandidate.statusCode).toBe(201);
    const knockoutCandidateId = String(
      knockoutCandidate.headers["location"],
    ).slice("/v1/candidates/".length);

    const knockoutCreate = await server.inject({
      method: "POST",
      url: "/v1/applications",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "idempotency-key": `openapi-app-create-knockout-${randomUUID()}`,
      },
      payload: {
        candidateId: knockoutCandidateId,
        jobId: openJob.id,
        resumeSnapshot:
          OPENAPI_EXAMPLES.createApplicationKnockoutRequest.resumeSnapshot,
        screeningAnswers: [
          {
            questionId: freeText.id,
            text: "Yes, I can work remotely from Brazil.",
          },
          {
            questionId: choice.id,
            optionId: failingOption.id,
          },
        ],
      },
    });
    expect(knockoutCreate.statusCode).toBe(201);
    expect(knockoutCreate.json()).toMatchObject({
      status: OPENAPI_EXAMPLES.createApplicationKnockoutResponse.status,
      resumeSnapshot:
        OPENAPI_EXAMPLES.createApplicationKnockoutRequest.resumeSnapshot,
    });

    const detail = await server.inject({
      method: "GET",
      url: `/v1/applications/${String(knockoutCreate.headers["location"]).slice(
        "/v1/applications/".length,
      )}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toMatchObject({
      status: "rejected",
      decisions: [{ kind: "screening_knockout" }],
    });
  });
});
