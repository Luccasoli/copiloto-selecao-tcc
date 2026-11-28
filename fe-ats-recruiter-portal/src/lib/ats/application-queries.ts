import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { getApplication, listApplications, type ListApplicationsQuery } from "../api/applications";
import { mapApplicationCatalogDto, mapApplicationDetailDto } from "../api/application-mapper";
import { writeCandidateToCache } from "./candidate-queries";
import { writeJobToCache } from "./job-queries";
import type { Application, ApplicationCatalogItem } from "./types";

export const applicationKeys = {
  list: (actorId: string, scope: ListApplicationsQuery = {}) =>
    ["applications", actorId, "list", scope] as const,
  detail: (actorId: string, applicationId: string) =>
    ["applications", actorId, applicationId] as const,
  existsForJob: (actorId: string, jobId: string) =>
    ["applications", actorId, "exists", jobId] as const,
};

export function applicationsListQueryOptions(actorId: string, scope: ListApplicationsQuery = {}) {
  return queryOptions({
    queryKey: applicationKeys.list(actorId, scope),
    queryFn: async (): Promise<ApplicationCatalogItem[]> => {
      const result = await listApplications(actorId, scope);
      return result.data.map(mapApplicationCatalogDto);
    },
  });
}

export function applicationQueryOptions(
  queryClient: QueryClient,
  actorId: string,
  applicationId: string,
) {
  return queryOptions({
    queryKey: applicationKeys.detail(actorId, applicationId),
    queryFn: (): Promise<Application> =>
      fetchAndCacheApplicationDetail(queryClient, actorId, applicationId),
  });
}

export async function ensureApplicationsList(
  queryClient: QueryClient,
  actorId: string,
  scope: ListApplicationsQuery = {},
): Promise<ApplicationCatalogItem[]> {
  return queryClient.ensureQueryData(applicationsListQueryOptions(actorId, scope));
}

/** Hydrate Application detail and normalize embedded Job + Candidate into their caches. */
export async function fetchAndCacheApplicationDetail(
  queryClient: QueryClient,
  actorId: string,
  applicationId: string,
): Promise<Application> {
  const result = await getApplication(actorId, applicationId);
  return writeApplicationDetailToCache(queryClient, actorId, result.data, result.etag);
}

export function writeApplicationDetailToCache(
  queryClient: QueryClient,
  actorId: string,
  dto: Parameters<typeof mapApplicationDetailDto>[0],
  etag?: string | null,
): Application {
  const mapped = mapApplicationDetailDto(dto, etag);
  queryClient.setQueryData(
    applicationKeys.detail(actorId, mapped.application.id),
    mapped.application,
  );
  writeCandidateToCache(queryClient, actorId, mapped.candidate);
  writeJobToCache(queryClient, actorId, mapped.job);
  return mapped.application;
}

export function writeApplicationToCache(
  queryClient: QueryClient,
  actorId: string,
  application: Application,
): void {
  queryClient.setQueryData(applicationKeys.detail(actorId, application.id), application);
}

export function readApplicationFromCache(
  queryClient: QueryClient,
  actorId: string,
  applicationId: string,
): Application | undefined {
  return queryClient.getQueryData<Application>(applicationKeys.detail(actorId, applicationId));
}

export function prependApplicationInLists(
  queryClient: QueryClient,
  actorId: string,
  item: ApplicationCatalogItem,
): void {
  const scopes: ListApplicationsQuery[] = [
    {},
    { jobId: item.jobId },
    { candidateId: item.candidateId },
  ];
  for (const scope of scopes) {
    queryClient.setQueryData<ApplicationCatalogItem[]>(
      applicationKeys.list(actorId, scope),
      (prev) => {
        if (!prev) return prev;
        if (prev.some((existing) => existing.id === item.id)) return prev;
        return [item, ...prev];
      },
    );
  }
  queryClient.setQueryData(applicationKeys.existsForJob(actorId, item.jobId), true);
}

export function jobHasApplicationsQueryOptions(actorId: string, jobId: string) {
  return queryOptions({
    queryKey: applicationKeys.existsForJob(actorId, jobId),
    queryFn: async (): Promise<boolean> => {
      const result = await listApplications(actorId, { jobId, limit: 1 });
      return result.data.length > 0;
    },
  });
}
