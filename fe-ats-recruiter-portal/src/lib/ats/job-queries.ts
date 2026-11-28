import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { listJobs, getJob } from "../api/jobs";
import { mapJobCatalogDto, mapJobDto } from "../api/job-mapper";
import type { Job, JobCatalogItem } from "./types";

export const jobKeys = {
  list: (actorId: string) => ["jobs", actorId] as const,
  detail: (actorId: string, jobId: string) => ["jobs", actorId, jobId] as const,
};

export function jobsListQueryOptions(actorId: string) {
  return queryOptions({
    queryKey: jobKeys.list(actorId),
    queryFn: async (): Promise<JobCatalogItem[]> => {
      const result = await listJobs(actorId);
      return result.data.map(mapJobCatalogDto);
    },
  });
}

export function jobQueryOptions(actorId: string, jobId: string) {
  return queryOptions({
    queryKey: jobKeys.detail(actorId, jobId),
    queryFn: async (): Promise<Job> => {
      const result = await getJob(actorId, jobId);
      return mapJobDto(result.data, result.etag);
    },
  });
}

export async function ensureJobsList(
  queryClient: QueryClient,
  actorId: string,
): Promise<JobCatalogItem[]> {
  return queryClient.ensureQueryData(jobsListQueryOptions(actorId));
}

export async function ensureJob(
  queryClient: QueryClient,
  actorId: string,
  jobId: string,
): Promise<Job> {
  return queryClient.ensureQueryData(jobQueryOptions(actorId, jobId));
}

export function readJobFromCache(
  queryClient: QueryClient,
  actorId: string,
  jobId: string,
): Job | undefined {
  return queryClient.getQueryData<Job>(jobKeys.detail(actorId, jobId));
}

export function writeJobToCache(queryClient: QueryClient, actorId: string, job: Job): void {
  queryClient.setQueryData(jobKeys.detail(actorId, job.id), job);
}

export function prependJobInList(
  queryClient: QueryClient,
  actorId: string,
  item: JobCatalogItem,
): void {
  queryClient.setQueryData<JobCatalogItem[]>(jobKeys.list(actorId), (prev) => {
    const list = prev ?? [];
    if (list.some((existing) => existing.id === item.id)) return list;
    return [item, ...list];
  });
}

export function incrementJobApplicationCount(
  queryClient: QueryClient,
  actorId: string,
  jobId: string,
): void {
  queryClient.setQueryData<JobCatalogItem[]>(jobKeys.list(actorId), (prev) => {
    if (!prev) return prev;
    return prev.map((item) =>
      item.id === jobId ? { ...item, applicationCount: item.applicationCount + 1 } : item,
    );
  });
}
