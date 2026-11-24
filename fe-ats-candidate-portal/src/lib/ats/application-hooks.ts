import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAts } from "../ats-store";
import {
  applyProjectionQueryOptions,
  myApplicationQueryOptions,
  myApplicationsListQueryOptions,
} from "./application-queries";

export function useApplyProjectionQuery(jobId: string) {
  const { session } = useAts();
  return useQuery({
    ...applyProjectionQueryOptions(session?.sessionToken ?? "", session?.candidateId ?? "", jobId),
    enabled: Boolean(session && jobId),
    retry: false,
  });
}

export function useMyApplicationsListQuery(enabled = true) {
  const { session } = useAts();
  return useQuery({
    ...myApplicationsListQueryOptions(session?.sessionToken ?? "", session?.candidateId ?? ""),
    enabled: Boolean(session) && enabled,
    retry: false,
  });
}

export function useMyApplicationQuery(applicationId: string) {
  const { session } = useAts();
  const queryClient = useQueryClient();
  return useQuery({
    ...myApplicationQueryOptions(
      queryClient,
      session?.sessionToken ?? "",
      session?.candidateId ?? "",
      applicationId,
    ),
    enabled: Boolean(session && applicationId),
    retry: false,
  });
}
