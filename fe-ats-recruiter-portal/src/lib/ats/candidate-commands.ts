import { useMemo } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/client";
import { formatProblem } from "../api/problem";
import {
  createCandidate as createCandidateApi,
  updateCandidate as updateCandidateApi,
} from "../api/candidates";
import { mapCandidateDto } from "../api/candidate-mapper";
import type { Candidate } from "./types";
import { useAts } from "./use-ats";
import {
  prependCandidateInList,
  patchCandidateInList,
  writeCandidateToCache,
} from "./candidate-queries";

type Result<T> = { ok: true; candidate: T } | { ok: false; error: string };

function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return formatProblem(err.problem);
  if (err instanceof Error) return err.message;
  return "Erro desconhecido";
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export type CandidateCommands = {
  createCandidate: (input: { name: string; email: string }) => Promise<Result<Candidate>>;
  updateCandidate: (
    id: string,
    patch: Partial<{ name: string; email: string }>,
  ) => Promise<Result<Candidate>>;
};

export function createCandidateCommands(deps: {
  queryClient: QueryClient;
  actorId: string;
}): CandidateCommands {
  const { queryClient, actorId } = deps;

  return {
    async createCandidate(input) {
      const name = input.name.trim();
      const email = normalizeEmail(input.email);
      if (!name) return { ok: false, error: "Nome do candidato é obrigatório." };
      if (!email || !email.includes("@")) {
        return { ok: false, error: "E-mail do candidato é obrigatório e deve ser válido." };
      }
      try {
        const result = await createCandidateApi(actorId, { name, email });
        const candidate = mapCandidateDto(result.data, result.etag);
        writeCandidateToCache(queryClient, actorId, candidate);
        prependCandidateInList(queryClient, actorId, {
          id: candidate.id,
          name: candidate.name,
          email: candidate.email,
          applicationCount: 0,
        });
        return { ok: true, candidate };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async updateCandidate(id, patch) {
      const body: { name?: string; email?: string } = {};
      if (patch.name !== undefined) {
        const name = patch.name.trim();
        if (!name) return { ok: false, error: "Nome do candidato é obrigatório." };
        body.name = name;
      }
      if (patch.email !== undefined) {
        const email = normalizeEmail(patch.email);
        if (!email || !email.includes("@")) {
          return { ok: false, error: "E-mail do candidato é obrigatório e deve ser válido." };
        }
        body.email = email;
      }
      if (Object.keys(body).length === 0) {
        return { ok: false, error: "Nenhuma alteração para salvar." };
      }
      try {
        const result = await updateCandidateApi(actorId, id, body);
        const candidate = mapCandidateDto(result.data, result.etag);
        writeCandidateToCache(queryClient, actorId, candidate);
        patchCandidateInList(queryClient, actorId, candidate.id, {
          name: candidate.name,
          email: candidate.email,
        });
        return { ok: true, candidate };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },
  };
}

export function useCandidateCommands(): CandidateCommands {
  const queryClient = useQueryClient();
  const { actor } = useAts();
  return useMemo(
    () => createCandidateCommands({ queryClient, actorId: actor.id }),
    [queryClient, actor.id],
  );
}
