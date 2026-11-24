import { apiRequest, newIdempotencyKey, rememberEtag, type ApiOk } from "./client";

/** FE SectionKey → be-ats path segment */
export const SECTION_PATH: Record<string, string> = {
  basics: "basics",
  role_details: "role-details",
  location_work_mode: "location-work-mode",
  compensation: "compensation",
  requisition: "requisition",
  hiring_team: "hiring-team",
  candidate_form: "candidate-form",
  hiring_process: "hiring-process",
  evaluation_rubric: "evaluation-rubric",
};

export type JobDto = {
  id: string;
  title: string;
  status: "draft" | "open" | "closed";
  version: number;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
};

export type JobCatalogDto = {
  id: string;
  title: string;
  status: "draft" | "open" | "closed";
  department: string | null;
  applicationCount: number;
  jobSections: unknown;
};

function jobResource(jobId: string): string {
  return `/v1/jobs/${jobId}`;
}

export async function listJobs(actorId: string): Promise<ApiOk<JobCatalogDto[]>> {
  const page = await apiRequest<{ data: JobCatalogDto[] }>({
    method: "GET",
    path: "/v1/jobs?limit=50",
    actorId,
  });
  return {
    ok: true,
    data: page.data.data,
    etag: null,
    status: page.status,
  };
}

export async function getJob(actorId: string, jobId: string): Promise<ApiOk<JobDto>> {
  return apiRequest<JobDto>({
    method: "GET",
    path: jobResource(jobId),
    actorId,
    etagResource: jobResource(jobId),
  });
}

export async function createJob(
  actorId: string,
  title: string,
  idempotencyKey = newIdempotencyKey("create-job"),
): Promise<ApiOk<JobDto>> {
  const result = await apiRequest<JobDto>({
    method: "POST",
    path: "/v1/jobs",
    actorId,
    body: { title },
    idempotencyKey,
  });
  if (result.data?.id) {
    rememberEtag(jobResource(result.data.id), result.etag);
  }
  return result;
}

export async function updateJobSection(
  actorId: string,
  jobId: string,
  sectionKey: string,
  body: unknown,
  idempotencyKey = newIdempotencyKey(`section-${sectionKey}`),
): Promise<ApiOk<JobDto>> {
  const segment = SECTION_PATH[sectionKey] ?? sectionKey;
  return apiRequest<JobDto>({
    method: "PUT",
    path: `${jobResource(jobId)}/${segment}`,
    actorId,
    body,
    idempotencyKey,
    ifMatch: true,
    etagResource: jobResource(jobId),
    retryOn412: true,
  });
}

export async function openJob(
  actorId: string,
  jobId: string,
  idempotencyKey = newIdempotencyKey("open-job"),
): Promise<ApiOk<JobDto>> {
  return apiRequest<JobDto>({
    method: "POST",
    path: `${jobResource(jobId)}/open`,
    actorId,
    body: {},
    idempotencyKey,
    ifMatch: true,
    etagResource: jobResource(jobId),
    retryOn412: true,
  });
}

export async function closeJob(
  actorId: string,
  jobId: string,
  idempotencyKey = newIdempotencyKey("close-job"),
): Promise<ApiOk<JobDto>> {
  return apiRequest<JobDto>({
    method: "POST",
    path: `${jobResource(jobId)}/close`,
    actorId,
    body: {},
    idempotencyKey,
    ifMatch: true,
    etagResource: jobResource(jobId),
    retryOn412: true,
  });
}

export async function reopenJob(
  actorId: string,
  jobId: string,
  idempotencyKey = newIdempotencyKey("reopen-job"),
): Promise<ApiOk<JobDto>> {
  return apiRequest<JobDto>({
    method: "POST",
    path: `${jobResource(jobId)}/reopen`,
    actorId,
    body: {},
    idempotencyKey,
    ifMatch: true,
    etagResource: jobResource(jobId),
    retryOn412: true,
  });
}
