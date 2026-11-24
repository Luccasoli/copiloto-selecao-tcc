import { useMemo } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/client";
import { formatProblem } from "../api/problem";
import {
  createApplication as createApplicationApi,
  getApplication as getApplicationApi,
  hireApplication as hireApplicationApi,
  moveApplication as moveApplicationApi,
  rejectApplication as rejectApplicationApi,
  reopenApplication as reopenApplicationApi,
  submitEvaluation as submitEvaluationApi,
  withdrawApplication as withdrawApplicationApi,
} from "../api/applications";
import {
  mergeDecisionIntoApplication,
  mergeEvaluationIntoApplication,
  mergeMoveIntoApplication,
} from "../api/application-mapper";
import type { Application, ScreeningAnswer } from "./types";
import { normalizeEvaluationSubmit, type EvaluationSubmitInput } from "./evaluation-submit";
import { useAts } from "./use-ats";
import { incrementJobApplicationCount, readJobFromCache } from "./job-queries";
import {
  applicationKeys,
  prependApplicationInLists,
  readApplicationFromCache,
  writeApplicationDetailToCache,
  writeApplicationToCache,
} from "./application-queries";
import { incrementCandidateApplicationCount, readCandidateFromCache } from "./candidate-queries";

type OkApp = { ok: true; application: Application };
type Err = { ok: false; error: string; existingApplicationId?: string };
type CreateResult = (OkApp & { knockedOut: boolean }) | Err;
type MutateResult = OkApp | { ok: false; error: string };

function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return formatProblem(err.problem);
  if (err instanceof Error) return err.message;
  return "Erro desconhecido";
}

export type ApplicationCommands = {
  createApplication: (input: {
    candidateId: string;
    jobId: string;
    resumeSnapshot: string;
    screeningAnswers: ScreeningAnswer[];
  }) => Promise<CreateResult>;
  moveApplicationStage: (
    id: string,
    input: { toStageId: string; justification: string },
  ) => Promise<MutateResult>;
  hireApplication: (id: string, input: { justification: string }) => Promise<MutateResult>;
  rejectApplication: (id: string, input: { justification: string }) => Promise<MutateResult>;
  withdrawApplication: (id: string, input: { justification?: string }) => Promise<MutateResult>;
  reopenApplication: (id: string, input: { justification: string }) => Promise<MutateResult>;
  submitEvaluation: (id: string, input: EvaluationSubmitInput) => Promise<MutateResult>;
};

export function createApplicationCommands(deps: {
  queryClient: QueryClient;
  actorId: string;
}): ApplicationCommands {
  const { queryClient, actorId } = deps;

  return {
    async createApplication(input) {
      const job = readJobFromCache(queryClient, actorId, input.jobId);
      if (!job) return { ok: false, error: "Vaga não encontrada." };
      if (job.status !== "open") {
        return { ok: false, error: "Só é possível criar inscrição em vaga aberta." };
      }
      const resume = input.resumeSnapshot.trim();
      if (resume.length < 1) {
        return { ok: false, error: "Snapshot do currículo é obrigatório." };
      }

      try {
        const created = await createApplicationApi(actorId, {
          candidateId: input.candidateId,
          jobId: input.jobId,
          resumeSnapshot: resume,
          screeningAnswers: input.screeningAnswers,
        });
        const detail = await getApplicationApi(actorId, created.data.id);
        const application = writeApplicationDetailToCache(
          queryClient,
          actorId,
          detail.data,
          detail.etag,
        );
        const cachedJob = readJobFromCache(queryClient, actorId, application.jobId);
        const candidate =
          readCandidateFromCache(queryClient, actorId, application.candidateId) ??
          detail.data.candidate;
        const stageName =
          cachedJob?.stages.find((stage) => stage.id === application.currentStageId)?.name ?? "";
        prependApplicationInLists(queryClient, actorId, {
          id: application.id,
          candidateId: application.candidateId,
          jobId: application.jobId,
          status: application.status,
          currentStageId: application.currentStageId,
          currentStageName: stageName,
          candidateName: candidate.name,
          candidateEmail: candidate.email,
          jobTitle: cachedJob?.title ?? String(detail.data.job.title ?? ""),
        });
        incrementCandidateApplicationCount(queryClient, actorId, application.candidateId);
        incrementJobApplicationCount(queryClient, actorId, application.jobId);
        return {
          ok: true,
          application,
          knockedOut: application.status === "rejected",
        };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async moveApplicationStage(id, input) {
      const justification = input.justification.trim();
      if (!justification) return { ok: false, error: "Justificativa é obrigatória." };
      try {
        const previous = readApplicationFromCache(queryClient, actorId, id);
        const result = await moveApplicationApi(actorId, id, {
          stageId: input.toStageId,
          justification,
        });
        const application = mergeMoveIntoApplication(
          previous,
          result.data.application,
          result.data.stageTransition,
          result.data.decision,
          result.etag,
        );
        writeApplicationToCache(queryClient, actorId, application);
        return { ok: true, application };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async hireApplication(id, input) {
      const justification = input.justification.trim();
      if (!justification) return { ok: false, error: "Justificativa é obrigatória." };
      try {
        const previous = readApplicationFromCache(queryClient, actorId, id);
        const result = await hireApplicationApi(actorId, id, { justification });
        const application = mergeDecisionIntoApplication(
          previous,
          result.data.application,
          result.data.decision,
          result.etag,
        );
        writeApplicationToCache(queryClient, actorId, application);
        return { ok: true, application };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async rejectApplication(id, input) {
      const justification = input.justification.trim();
      if (!justification) return { ok: false, error: "Justificativa é obrigatória." };
      try {
        const previous = readApplicationFromCache(queryClient, actorId, id);
        const result = await rejectApplicationApi(actorId, id, { justification });
        const application = mergeDecisionIntoApplication(
          previous,
          result.data.application,
          result.data.decision,
          result.etag,
        );
        writeApplicationToCache(queryClient, actorId, application);
        return { ok: true, application };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async withdrawApplication(id, input) {
      try {
        const previous = readApplicationFromCache(queryClient, actorId, id);
        const justification = input.justification?.trim();
        const result = await withdrawApplicationApi(
          actorId,
          id,
          justification ? { justification } : {},
        );
        const application = mergeDecisionIntoApplication(
          previous,
          result.data.application,
          result.data.decision,
          result.etag,
        );
        writeApplicationToCache(queryClient, actorId, application);
        return { ok: true, application };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async reopenApplication(id, input) {
      const justification = input.justification.trim();
      if (!justification) return { ok: false, error: "Justificativa é obrigatória." };
      try {
        const previous = readApplicationFromCache(queryClient, actorId, id);
        const result = await reopenApplicationApi(actorId, id, { justification });
        const application = mergeDecisionIntoApplication(
          previous,
          result.data.application,
          result.data.decision,
          result.etag,
        );
        writeApplicationToCache(queryClient, actorId, application);
        return { ok: true, application };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async submitEvaluation(id, input) {
      const previous = readApplicationFromCache(queryClient, actorId, id);
      if (!previous) {
        return { ok: false, error: "Inscrição não carregada. Recarregue e tente de novo." };
      }
      if (previous.status !== "active") {
        return { ok: false, error: "A inscrição precisa estar ativa para esta ação." };
      }
      const normalized = normalizeEvaluationSubmit(input);
      if (!normalized.ok) return { ok: false, error: normalized.error };
      try {
        const result = await submitEvaluationApi(actorId, id, normalized.body);
        let application: Application | undefined;
        queryClient.setQueryData<Application>(applicationKeys.detail(actorId, id), (cached) => {
          application = mergeEvaluationIntoApplication(cached ?? previous, result.data, result.etag);
          return application;
        });
        if (!application) {
          return { ok: false, error: "Falha ao atualizar o cache da inscrição." };
        }
        return { ok: true, application };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },
  };
}

export function useApplicationCommands(): ApplicationCommands {
  const queryClient = useQueryClient();
  const { actor } = useAts();
  return useMemo(
    () => createApplicationCommands({ queryClient, actorId: actor.id }),
    [queryClient, actor.id],
  );
}

/** Invalidate exists-for-job after external creates if needed. */
export function invalidateJobHasApplications(
  queryClient: QueryClient,
  actorId: string,
  jobId: string,
) {
  void queryClient.invalidateQueries({ queryKey: applicationKeys.existsForJob(actorId, jobId) });
}
