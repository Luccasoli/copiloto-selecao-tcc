import { rememberEtag } from "./client";
import type { CandidateCatalogDto, CandidateDto } from "./candidates";
import type { Candidate, CandidateCatalogItem } from "../ats/types";

export function mapCandidateCatalogDto(dto: CandidateCatalogDto): CandidateCatalogItem {
  return {
    id: dto.id,
    name: dto.name,
    email: dto.email,
    applicationCount: dto.applicationCount,
  };
}

export function mapCandidateDto(dto: CandidateDto, etag?: string | null): Candidate {
  if (etag) rememberEtag(`/v1/candidates/${dto.id}`, etag);
  else if (typeof dto.version === "number") {
    rememberEtag(`/v1/candidates/${dto.id}`, `"candidate:${dto.id}:${String(dto.version)}"`);
  }

  return {
    id: dto.id,
    name: dto.name,
    email: dto.email,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}
