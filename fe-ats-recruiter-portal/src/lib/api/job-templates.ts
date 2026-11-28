import { apiRequest, newIdempotencyKey, rememberEtag, type ApiOk } from "./client";
import { SECTION_PATH, type JobDto } from "./jobs";

export type JobTemplateDto = {
  id: string;
  name: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
};

export type JobTemplateCatalogDto = {
  id: string;
  name: string;
  title: string | null;
  department: string | null;
  jobSections: unknown;
};

function templateResource(templateId: string): string {
  return `/v1/job-templates/${templateId}`;
}

export async function listJobTemplates(actorId: string): Promise<ApiOk<JobTemplateCatalogDto[]>> {
  const page = await apiRequest<{ data: JobTemplateCatalogDto[] }>({
    method: "GET",
    path: "/v1/job-templates?limit=100",
    actorId,
  });
  return {
    ok: true,
    data: page.data.data,
    etag: null,
    status: page.status,
  };
}

export async function getJobTemplate(
  actorId: string,
  templateId: string,
): Promise<ApiOk<JobTemplateDto>> {
  return apiRequest<JobTemplateDto>({
    method: "GET",
    path: templateResource(templateId),
    actorId,
    etagResource: templateResource(templateId),
  });
}

export async function createJobTemplate(
  actorId: string,
  name: string,
  idempotencyKey = newIdempotencyKey("create-job-template"),
): Promise<ApiOk<JobTemplateDto>> {
  const result = await apiRequest<JobTemplateDto>({
    method: "POST",
    path: "/v1/job-templates",
    actorId,
    body: { name },
    idempotencyKey,
  });
  if (result.data?.id) {
    rememberEtag(templateResource(result.data.id), result.etag);
  }
  return result;
}

export async function createJobTemplateFromJob(
  actorId: string,
  body: { jobId: string; name?: string },
  idempotencyKey = newIdempotencyKey("create-job-template-from-job"),
): Promise<ApiOk<JobTemplateDto>> {
  const result = await apiRequest<JobTemplateDto>({
    method: "POST",
    path: "/v1/job-templates/from-job",
    actorId,
    body,
    idempotencyKey,
  });
  if (result.data?.id) {
    rememberEtag(templateResource(result.data.id), result.etag);
  }
  return result;
}

export async function updateJobTemplateSection(
  actorId: string,
  templateId: string,
  sectionKey: string,
  body: unknown,
  idempotencyKey = newIdempotencyKey(`template-section-${sectionKey}`),
): Promise<ApiOk<JobTemplateDto>> {
  const segment = SECTION_PATH[sectionKey] ?? sectionKey;
  return apiRequest<JobTemplateDto>({
    method: "PUT",
    path: `${templateResource(templateId)}/${segment}`,
    actorId,
    body,
    idempotencyKey,
    ifMatch: true,
    etagResource: templateResource(templateId),
    retryOn412: true,
  });
}

export async function createJobFromTemplate(
  actorId: string,
  body: { templateId: string; title: string },
  idempotencyKey = newIdempotencyKey("create-job-from-template"),
): Promise<ApiOk<JobDto>> {
  const result = await apiRequest<JobDto>({
    method: "POST",
    path: "/v1/jobs/from-template",
    actorId,
    body,
    idempotencyKey,
  });
  if (result.data?.id) {
    rememberEtag(`/v1/jobs/${result.data.id}`, result.etag);
  }
  return result;
}

export async function duplicateJob(
  actorId: string,
  jobId: string,
  title: string,
  idempotencyKey = newIdempotencyKey("duplicate-job"),
): Promise<ApiOk<JobDto>> {
  const result = await apiRequest<JobDto>({
    method: "POST",
    path: `/v1/jobs/${jobId}/duplicate`,
    actorId,
    body: { title },
    idempotencyKey,
  });
  if (result.data?.id) {
    rememberEtag(`/v1/jobs/${result.data.id}`, result.etag);
  }
  return result;
}
