import { apiRequest, newIdempotencyKey, rememberEtag, type ApiOk } from "./client";

export type CandidateDto = {
  id: string;
  name: string;
  email: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type CandidateCatalogDto = {
  id: string;
  name: string;
  email: string;
  applicationCount: number;
};

function candidateResource(candidateId: string): string {
  return `/v1/candidates/${candidateId}`;
}

export async function listCandidates(actorId: string): Promise<ApiOk<CandidateCatalogDto[]>> {
  const page = await apiRequest<{ data: CandidateCatalogDto[] }>({
    method: "GET",
    path: "/v1/candidates?limit=100",
    actorId,
  });
  return {
    ok: true,
    data: page.data.data,
    etag: null,
    status: page.status,
  };
}

export async function getCandidate(
  actorId: string,
  candidateId: string,
): Promise<ApiOk<CandidateDto>> {
  return apiRequest<CandidateDto>({
    method: "GET",
    path: candidateResource(candidateId),
    actorId,
    etagResource: candidateResource(candidateId),
  });
}

export async function createCandidate(
  actorId: string,
  body: { name: string; email: string },
  idempotencyKey = newIdempotencyKey("create-candidate"),
): Promise<ApiOk<CandidateDto>> {
  const result = await apiRequest<CandidateDto>({
    method: "POST",
    path: "/v1/candidates",
    actorId,
    body,
    idempotencyKey,
  });
  if (result.data?.id) {
    rememberEtag(candidateResource(result.data.id), result.etag);
  }
  return result;
}

export async function updateCandidate(
  actorId: string,
  candidateId: string,
  body: { name?: string; email?: string },
  idempotencyKey = newIdempotencyKey("update-candidate"),
): Promise<ApiOk<CandidateDto>> {
  return apiRequest<CandidateDto>({
    method: "PATCH",
    path: candidateResource(candidateId),
    actorId,
    body,
    idempotencyKey,
    ifMatch: true,
    etagResource: candidateResource(candidateId),
    retryOn412: true,
  });
}
