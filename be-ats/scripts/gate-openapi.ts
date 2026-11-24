import { buildOpenApiDocument } from "../src/adapters/http/openapi.js";
import {
  OPENAPI_EXAMPLES,
  OPENAPI_JOB_SECTION_EXAMPLES,
  OPENAPI_JOB_TEMPLATE_SECTION_EXAMPLES,
} from "../src/adapters/http/openapi-examples.js";

const document = buildOpenApiDocument() as {
  openapi?: string;
  info?: unknown;
  paths?: Record<
    string,
    Record<
      string,
      {
        requestBody?: {
          content?: Record<string, { example?: unknown }>;
        };
        responses?: Record<
          string,
          {
            content?: Record<string, { example?: unknown }>;
          }
        >;
      }
    >
  >;
  "x-examples"?: unknown;
};

if (document.openapi !== "3.1.0") {
  throw new Error(`unexpected openapi version: ${String(document.openapi)}`);
}
if (document.info === undefined) {
  throw new Error("OpenAPI info missing");
}
if (document.paths === undefined) {
  throw new Error("OpenAPI paths missing");
}
if (document["x-examples"] === undefined) {
  throw new Error("OpenAPI examples missing");
}

function requestExample(path: string, method: string): unknown {
  return document.paths?.[path]?.[method]?.requestBody?.content?.[
    "application/json"
  ]?.example;
}

function responseExample(path: string, method: string, status: string): unknown {
  return document.paths?.[path]?.[method]?.responses?.[status]?.content?.[
    "application/json"
  ]?.example;
}

function assertWiredExample(input: {
  path: string;
  method: string;
  status: string;
  operationId: string;
  requestKey: keyof typeof OPENAPI_EXAMPLES;
  responseKey: keyof typeof OPENAPI_EXAMPLES;
}): void {
  const request = requestExample(input.path, input.method);
  const response = responseExample(input.path, input.method, input.status);
  if (request === undefined) {
    throw new Error(`${input.operationId} OpenAPI request example is missing`);
  }
  if (response === undefined) {
    throw new Error(
      `${input.operationId} OpenAPI response example is missing`,
    );
  }
  if (
    JSON.stringify(request) !==
    JSON.stringify(OPENAPI_EXAMPLES[input.requestKey])
  ) {
    throw new Error(
      `${input.operationId} request example diverges from OPENAPI_EXAMPLES`,
    );
  }
  if (
    JSON.stringify(response) !==
    JSON.stringify(OPENAPI_EXAMPLES[input.responseKey])
  ) {
    throw new Error(
      `${input.operationId} response example diverges from OPENAPI_EXAMPLES`,
    );
  }
}

assertWiredExample({
  path: "/v1/jobs",
  method: "post",
  status: "201",
  operationId: "createJob",
  requestKey: "createJobRequest",
  responseKey: "createJobResponse",
});

for (const section of OPENAPI_JOB_SECTION_EXAMPLES) {
  assertWiredExample({
    path: section.path,
    method: "put",
    status: "200",
    operationId: section.operationId,
    requestKey: section.requestKey,
    responseKey: section.responseKey,
  });
}

assertWiredExample({
  path: "/v1/job-templates",
  method: "post",
  status: "201",
  operationId: "createJobTemplate",
  requestKey: "createJobTemplateRequest",
  responseKey: "createJobTemplateResponse",
});

for (const section of OPENAPI_JOB_TEMPLATE_SECTION_EXAMPLES) {
  assertWiredExample({
    path: section.path,
    method: "put",
    status: "200",
    operationId: section.operationId,
    requestKey: section.requestKey,
    responseKey: section.responseKey,
  });
}

assertWiredExample({
  path: "/v1/job-templates/{templateId}/hiring-process",
  method: "put",
  status: "200",
  operationId: "reconfigureJobTemplateHiringProcess",
  requestKey: "reconfigureJobTemplateHiringProcessRequest",
  responseKey: "reconfigureJobTemplateHiringProcessResponse",
});

assertWiredExample({
  path: "/v1/job-templates/{templateId}/evaluation-rubric",
  method: "put",
  status: "200",
  operationId: "reconfigureJobTemplateEvaluationRubric",
  requestKey: "reconfigureJobTemplateEvaluationRubricRequest",
  responseKey: "reconfigureJobTemplateEvaluationRubricResponse",
});

assertWiredExample({
  path: "/v1/job-templates/from-job",
  method: "post",
  status: "201",
  operationId: "createJobTemplateFromJob",
  requestKey: "createJobTemplateFromJobRequest",
  responseKey: "createJobTemplateFromJobResponse",
});

assertWiredExample({
  path: "/v1/jobs/from-template",
  method: "post",
  status: "201",
  operationId: "createJobFromTemplate",
  requestKey: "createJobFromTemplateRequest",
  responseKey: "createJobFromTemplateResponse",
});

assertWiredExample({
  path: "/v1/jobs/{jobId}/duplicate",
  method: "post",
  status: "201",
  operationId: "duplicateJob",
  requestKey: "duplicateJobRequest",
  responseKey: "duplicateJobResponse",
});

assertWiredExample({
  path: "/v1/applications",
  method: "post",
  status: "201",
  operationId: "createApplication",
  requestKey: "createApplicationRequest",
  responseKey: "createApplicationResponse",
});

if (
  JSON.stringify(OPENAPI_EXAMPLES.createApplicationKnockoutResponse) ===
  JSON.stringify(OPENAPI_EXAMPLES.createApplicationResponse)
) {
  throw new Error("knockout createApplication example must differ from active");
}
if (
  JSON.stringify(OPENAPI_EXAMPLES.createApplicationKnockoutResponse.status) !==
  JSON.stringify("rejected")
) {
  throw new Error("knockout createApplication example must be rejected");
}

assertWiredExample({
  path: "/v1/candidate-access/request",
  method: "post",
  status: "201",
  operationId: "requestCandidateAccess",
  requestKey: "requestCandidateAccessRequest",
  responseKey: "requestCandidateAccessResponse",
});

assertWiredExample({
  path: "/v1/candidate-access/verify",
  method: "post",
  status: "201",
  operationId: "verifyCandidateAccess",
  requestKey: "verifyCandidateAccessRequest",
  responseKey: "verifyCandidateAccessResponse",
});

assertWiredExample({
  path: "/v1/candidate-applications",
  method: "post",
  status: "201",
  operationId: "createCandidateApplication",
  requestKey: "createCandidateApplicationRequest",
  responseKey: "createCandidateApplicationResponse",
});

function assertWiredResponseExample(input: {
  path: string;
  method: string;
  status: string;
  operationId: string;
  responseKey: keyof typeof OPENAPI_EXAMPLES;
}): void {
  const response = responseExample(input.path, input.method, input.status);
  if (response === undefined) {
    throw new Error(
      `${input.operationId} OpenAPI response example is missing`,
    );
  }
  if (
    JSON.stringify(response) !==
    JSON.stringify(OPENAPI_EXAMPLES[input.responseKey])
  ) {
    throw new Error(
      `${input.operationId} response example diverges from OPENAPI_EXAMPLES`,
    );
  }
}

assertWiredResponseExample({
  path: "/v1/jobs/{jobId}/apply",
  method: "get",
  status: "200",
  operationId: "getJobApplyProjection",
  responseKey: "jobApplyProjectionResponse",
});

assertWiredResponseExample({
  path: "/v1/me/applications",
  method: "get",
  status: "200",
  operationId: "listMyApplications",
  responseKey: "listMyApplicationsResponse",
});

assertWiredResponseExample({
  path: "/v1/me/applications/{applicationId}",
  method: "get",
  status: "200",
  operationId: "getMyApplication",
  responseKey: "getMyApplicationResponse",
});

if (
  JSON.stringify(OPENAPI_EXAMPLES.createCandidateApplicationKnockoutResponse) ===
  JSON.stringify(OPENAPI_EXAMPLES.createCandidateApplicationResponse)
) {
  throw new Error(
    "knockout createCandidateApplication example must differ from active",
  );
}
if (
  JSON.stringify(
    OPENAPI_EXAMPLES.createCandidateApplicationKnockoutResponse.status,
  ) !== JSON.stringify("rejected")
) {
  throw new Error("knockout createCandidateApplication example must be rejected");
}

if (
  JSON.stringify(OPENAPI_EXAMPLES.jobApplyProjectionResponse.screeningQuestions).includes(
    "eliminatory",
  )
) {
  throw new Error("apply projection example must not disclose eliminatory metadata");
}
if (
  JSON.stringify(
    OPENAPI_EXAMPLES.jobApplyProjectionResponse.screeningQuestions,
  ).includes("passingOptionIds")
) {
  throw new Error(
    "apply projection example must not disclose passingOptionIds",
  );
}

if (
  JSON.stringify(OPENAPI_EXAMPLES.createJobRequest) !==
  JSON.stringify({ title: "Staff Engineer" })
) {
  throw new Error("createJob example must remain title-only");
}

if (
  JSON.stringify(OPENAPI_EXAMPLES.createJobTemplateRequest) !==
  JSON.stringify({ name: "Staff Engineer Blueprint" })
) {
  throw new Error("createJobTemplate example must remain name-only");
}

console.info("OpenAPI 3.1 gate passed");
