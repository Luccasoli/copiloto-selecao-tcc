import { queryOptions, type QueryClient } from "@tanstack/react-query";
import {
  getJobApplyProjection,
  getMyApplication,
  listMyApplications,
  type CandidateApplicationDto,
} from "../api/candidate-applications";
import {
  mapApplyProjectionDto,
  mapCandidateApplicationDto,
  mapCandidateApplicationListItemDto,
} from "../api/application-mapper";
import type {
  ApplyJob,
  CandidateApplication,
  CandidateApplicationListItem,
} from "./application-types";

/** Query keys scoped by candidate identity (not Actor). */
export const applicationKeys = {
  applyProjection: (candidateId: string, jobId: string) =>
    ["apply-projection", candidateId, jobId] as const,
  list: (candidateId: string) => ["my-applications", candidateId, "list"] as const,
  detail: (candidateId: string, applicationId: string) =>
    ["my-applications", candidateId, applicationId] as const,
};

export function applyProjectionQueryOptions(
  sessionToken: string,
  candidateId: string,
  jobId: string,
) {
  return queryOptions({
    queryKey: applicationKeys.applyProjection(candidateId, jobId),
    queryFn: async (): Promise<ApplyJob> => {
      const dto = await getJobApplyProjection(sessionToken, jobId);
      return mapApplyProjectionDto(dto);
    },
  });
}

export function myApplicationsListQueryOptions(sessionToken: string, candidateId: string) {
  return queryOptions({
    queryKey: applicationKeys.list(candidateId),
    queryFn: async (): Promise<CandidateApplicationListItem[]> => {
      const page = await listMyApplications(sessionToken);
      return page.data.map(mapCandidateApplicationListItemDto);
    },
  });
}

export function myApplicationQueryOptions(
  queryClient: QueryClient,
  sessionToken: string,
  candidateId: string,
  applicationId: string,
) {
  return queryOptions({
    queryKey: applicationKeys.detail(candidateId, applicationId),
    queryFn: async (): Promise<CandidateApplication> => {
      const dto = await getMyApplication(sessionToken, applicationId);
      return writeApplicationToCache(queryClient, candidateId, dto);
    },
  });
}

export function writeApplicationToCache(
  queryClient: QueryClient,
  candidateId: string,
  dto: CandidateApplicationDto,
): CandidateApplication {
  const application = mapCandidateApplicationDto(dto);
  queryClient.setQueryData(applicationKeys.detail(candidateId, application.id), application);
  return application;
}

export function readApplyProjectionFromCache(
  queryClient: QueryClient,
  candidateId: string,
  jobId: string,
): ApplyJob | undefined {
  return queryClient.getQueryData(applicationKeys.applyProjection(candidateId, jobId));
}

export function prependApplicationInList(
  queryClient: QueryClient,
  candidateId: string,
  application: CandidateApplication,
): void {
  const key = applicationKeys.list(candidateId);
  const current = queryClient.getQueryData<CandidateApplicationListItem[]>(key);
  if (!current) return;
  if (current.some((item) => item.id === application.id)) return;
  queryClient.setQueryData(key, [
    mapCandidateApplicationListItemDto({
      id: application.id,
      jobId: application.jobId,
      jobTitle: application.jobTitle,
      status: application.status,
      statusLabel: application.statusLabel,
      screeningKnockout: application.screeningKnockout,
    }),
    ...current,
  ]);
}
