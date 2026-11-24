import { useQuery } from "@tanstack/react-query";
import { useAts } from "./use-ats";
import { jobsListQueryOptions, jobQueryOptions } from "./job-queries";

export function useJobsQuery() {
  const { actor } = useAts();
  const listQuery = useQuery(jobsListQueryOptions(actor.id));

  return {
    jobs: listQuery.data ?? [],
    isLoading: listQuery.isLoading,
    isError: listQuery.isError,
    listQuery,
  };
}

export function useJobQuery(jobId: string) {
  const { actor } = useAts();
  return useQuery({
    ...jobQueryOptions(actor.id, jobId),
    enabled: Boolean(jobId),
  });
}
