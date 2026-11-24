import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { getCandidate, listCandidates } from "../api/candidates";
import { mapCandidateCatalogDto, mapCandidateDto } from "../api/candidate-mapper";
import type { Candidate, CandidateCatalogItem } from "./types";

export const candidateKeys = {
  list: (actorId: string) => ["candidates", actorId] as const,
  detail: (actorId: string, candidateId: string) => ["candidates", actorId, candidateId] as const,
};

export function candidatesListQueryOptions(actorId: string) {
  return queryOptions({
    queryKey: candidateKeys.list(actorId),
    queryFn: async (): Promise<CandidateCatalogItem[]> => {
      const result = await listCandidates(actorId);
      return result.data.map(mapCandidateCatalogDto);
    },
  });
}

export function candidateQueryOptions(actorId: string, candidateId: string) {
  return queryOptions({
    queryKey: candidateKeys.detail(actorId, candidateId),
    queryFn: async (): Promise<Candidate> => {
      const result = await getCandidate(actorId, candidateId);
      return mapCandidateDto(result.data, result.etag);
    },
  });
}

export async function ensureCandidatesList(
  queryClient: QueryClient,
  actorId: string,
): Promise<CandidateCatalogItem[]> {
  return queryClient.ensureQueryData(candidatesListQueryOptions(actorId));
}

export function writeCandidateToCache(
  queryClient: QueryClient,
  actorId: string,
  candidate: Candidate,
): void {
  queryClient.setQueryData(candidateKeys.detail(actorId, candidate.id), candidate);
}

export function prependCandidateInList(
  queryClient: QueryClient,
  actorId: string,
  item: CandidateCatalogItem,
): void {
  queryClient.setQueryData<CandidateCatalogItem[]>(candidateKeys.list(actorId), (prev) => {
    const list = prev ?? [];
    if (list.some((existing) => existing.id === item.id)) return list;
    return [item, ...list];
  });
}

export function patchCandidateInList(
  queryClient: QueryClient,
  actorId: string,
  candidateId: string,
  patch: Partial<Pick<CandidateCatalogItem, "name" | "email" | "applicationCount">>,
): void {
  queryClient.setQueryData<CandidateCatalogItem[]>(candidateKeys.list(actorId), (prev) => {
    if (!prev) return prev;
    return prev.map((item) => (item.id === candidateId ? { ...item, ...patch } : item));
  });
}

export function incrementCandidateApplicationCount(
  queryClient: QueryClient,
  actorId: string,
  candidateId: string,
): void {
  queryClient.setQueryData<CandidateCatalogItem[]>(candidateKeys.list(actorId), (prev) => {
    if (!prev) return prev;
    return prev.map((item) =>
      item.id === candidateId ? { ...item, applicationCount: item.applicationCount + 1 } : item,
    );
  });
}

export function readCandidateFromCache(
  queryClient: QueryClient,
  actorId: string,
  candidateId: string,
): Candidate | undefined {
  return queryClient.getQueryData<Candidate>(candidateKeys.detail(actorId, candidateId));
}
