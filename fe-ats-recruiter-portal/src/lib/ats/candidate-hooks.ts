import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Candidate } from "./types";
import { useAts } from "./use-ats";
import {
  candidatesListQueryOptions,
  candidateQueryOptions,
  readCandidateFromCache,
} from "./candidate-queries";

export function useCandidatesQuery() {
  const { actor } = useAts();
  const listQuery = useQuery(candidatesListQueryOptions(actor.id));

  return {
    candidates: listQuery.data ?? [],
    isLoading: listQuery.isLoading,
    isError: listQuery.isError,
    listQuery,
  };
}

export function useCandidateQuery(candidateId: string) {
  const { actor } = useAts();
  return useQuery({
    ...candidateQueryOptions(actor.id, candidateId),
    enabled: Boolean(candidateId),
  });
}

/** Sync read from cache (e.g. list rows after hydration). */
export function useCandidateFromCache(candidateId: string): Candidate | undefined {
  const queryClient = useQueryClient();
  const { actor } = useAts();
  return readCandidateFromCache(queryClient, actor.id, candidateId);
}
