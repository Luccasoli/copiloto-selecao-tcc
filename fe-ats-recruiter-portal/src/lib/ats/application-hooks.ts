import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ListApplicationsQuery } from "../api/applications";
import type { Application } from "./types";
import { useAts } from "./use-ats";
import {
  applicationsListQueryOptions,
  applicationQueryOptions,
  jobHasApplicationsQueryOptions,
  readApplicationFromCache,
} from "./application-queries";

export function useApplicationsQuery(scope: ListApplicationsQuery = {}) {
  const { actor } = useAts();
  const listQuery = useQuery(applicationsListQueryOptions(actor.id, scope));

  return {
    applications: listQuery.data ?? [],
    isLoading: listQuery.isLoading,
    isError: listQuery.isError,
    listQuery,
  };
}

export function useApplicationQuery(applicationId: string) {
  const { actor } = useAts();
  const queryClient = useQueryClient();
  return useQuery({
    ...applicationQueryOptions(queryClient, actor.id, applicationId),
    enabled: Boolean(applicationId),
  });
}

export function useJobHasApplications(jobId: string): boolean {
  const { actor } = useAts();
  const query = useQuery({
    ...jobHasApplicationsQueryOptions(actor.id, jobId),
    enabled: Boolean(jobId),
  });
  return query.data === true;
}

export function useApplicationFromCache(applicationId: string): Application | undefined {
  const queryClient = useQueryClient();
  const { actor } = useAts();
  return readApplicationFromCache(queryClient, actor.id, applicationId);
}
