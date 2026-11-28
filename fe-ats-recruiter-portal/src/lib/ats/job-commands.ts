import { useMemo } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/client";
import { formatProblem } from "../api/problem";
import { newClientUuid } from "../id";
import {
  closeJob as closeJobApi,
  createJob as createJobApi,
  openJob as openJobApi,
  reopenJob as reopenJobApi,
  updateJobSection as updateJobSectionApi,
} from "../api/jobs";
import { inferSectionKey, mapJobDto, sectionBodyFromJob } from "../api/job-mapper";
import type {
  Criterion,
  Job,
  JobCatalogItem,
  ScreeningOption,
  ScreeningQuestion,
  ScreeningQuestionKind,
  SectionKey,
  Stage,
} from "./types";
import { useAts } from "./use-ats";
import { applicationKeys } from "./application-queries";
import { prependJobInList, readJobFromCache, writeJobToCache } from "./job-queries";

function toJobCatalogItem(job: Job): JobCatalogItem {
  return {
    id: job.id,
    title: job.title,
    status: job.status,
    department: job.department,
    applicationCount: 0,
    jobSections: job.jobSections,
  };
}

type Result = { ok: true } | { ok: false; error: string };

function uid() {
  return newClientUuid();
}

function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return formatProblem(err.problem);
  if (err instanceof Error) return err.message;
  return "Erro desconhecido";
}

const FROZEN_ERROR =
  "Processo seletivo e rubrica de avaliação estão congelados após a primeira inscrição.";

function normalizeStageName(s: string) {
  return s.trim().toLowerCase();
}

export type JobCommands = {
  createJob: (title: string) => Promise<Job>;
  updateJob: (id: string, patch: Partial<Job>) => Promise<Job | undefined>;
  addScreeningQuestion: (
    id: string,
    input: { prompt: string; kind: ScreeningQuestionKind },
  ) => Promise<Result>;
  updateScreeningQuestion: (
    jobId: string,
    qId: string,
    patch: Partial<{
      prompt: string;
      options: ScreeningOption[];
      eliminatory: boolean;
      passingOptionIds: string[] | undefined;
    }>,
  ) => Promise<Result>;
  removeScreeningQuestion: (jobId: string, qId: string) => Promise<Result>;
  reorderScreeningQuestion: (
    jobId: string,
    qId: string,
    direction: "up" | "down",
  ) => Promise<Result>;
  addStage: (jobId: string, name: string) => Promise<Result>;
  removeStage: (jobId: string, stageId: string) => Promise<Result>;
  renameStage: (jobId: string, stageId: string, name: string) => Promise<Result>;
  reorderStage: (jobId: string, stageId: string, direction: "up" | "down") => Promise<Result>;
  addCriterion: (
    jobId: string,
    input: { name: string; description: string; stageId: string },
  ) => Promise<Result>;
  updateCriterion: (
    jobId: string,
    cId: string,
    patch: Partial<{ name: string; description: string; stageId: string }>,
  ) => Promise<Result>;
  removeCriterion: (jobId: string, cId: string) => Promise<Result>;
  openJob: (id: string) => Promise<Result>;
  closeJob: (id: string) => Promise<Result>;
  reopenJob: (id: string) => Promise<Result>;
};

export function createJobCommands(deps: {
  queryClient: QueryClient;
  actorId: string;
}): JobCommands {
  const { queryClient, actorId } = deps;

  const getJob = (id: string) => readJobFromCache(queryClient, actorId, id);
  const jobHasApplications = (jobId: string) =>
    queryClient.getQueryData(applicationKeys.existsForJob(actorId, jobId)) === true;

  const persistJobSection = async (
    id: string,
    sectionKey: SectionKey,
    fn: (j: Job) => Job,
  ): Promise<Result> => {
    const current = getJob(id);
    if (!current) return { ok: false, error: "Vaga não encontrada." };
    const nextJob = fn(current);
    try {
      const result = await updateJobSectionApi(
        actorId,
        id,
        sectionKey,
        sectionBodyFromJob(sectionKey, nextJob, current),
      );
      writeJobToCache(queryClient, actorId, mapJobDto(result.data, result.etag));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: apiErrorMessage(err) };
    }
  };

  return {
    async createJob(title: string) {
      const result = await createJobApi(actorId, title.trim());
      const job = mapJobDto(result.data, result.etag);
      writeJobToCache(queryClient, actorId, job);
      prependJobInList(queryClient, actorId, toJobCatalogItem(job));
      return job;
    },

    async updateJob(id, patch) {
      const current = getJob(id);
      if (!current) return undefined;
      const sectionKey = inferSectionKey(patch);
      if (!sectionKey) return undefined;
      // Form submits use `empty || undefined`; spreading those must not wipe
      // cached section fields or JSON.stringify will drop required OpenAPI keys.
      const merged: Job = { ...current };
      for (const [key, value] of Object.entries(patch) as Array<
        [keyof Job, Job[keyof Job] | undefined]
      >) {
        if (value !== undefined) {
          Object.assign(merged, { [key]: value });
        }
      }
      const result = await updateJobSectionApi(
        actorId,
        id,
        sectionKey,
        sectionBodyFromJob(sectionKey, merged, current),
      );
      const mapped = mapJobDto(result.data, result.etag);
      writeJobToCache(queryClient, actorId, mapped);
      return mapped;
    },

    addScreeningQuestion(id, input) {
      return persistJobSection(id, "candidate_form", (j) => {
        const position = j.screeningQuestions.length;
        let q: ScreeningQuestion;
        if (input.kind === "single_choice") {
          const optA: ScreeningOption = { id: uid(), label: "Opção A" };
          const optB: ScreeningOption = { id: uid(), label: "Opção B" };
          q = {
            id: uid(),
            prompt: input.prompt,
            position,
            kind: "single_choice",
            options: [optA, optB],
            eliminatory: false,
          };
        } else {
          q = { id: uid(), prompt: input.prompt, position, kind: "free_text" };
        }
        return { ...j, screeningQuestions: [...j.screeningQuestions, q] };
      });
    },

    updateScreeningQuestion(jobId, qId, patch) {
      return persistJobSection(jobId, "candidate_form", (j) => ({
        ...j,
        screeningQuestions: j.screeningQuestions.map((q) => {
          if (q.id !== qId) return q;
          const merged = { ...q, ...patch, kind: q.kind } as ScreeningQuestion;
          if (merged.kind === "single_choice") {
            const optionIds = new Set(merged.options.map((o) => o.id));
            if (merged.eliminatory) {
              const filtered = (merged.passingOptionIds ?? []).filter((oid) => optionIds.has(oid));
              merged.passingOptionIds = filtered;
            } else {
              delete merged.passingOptionIds;
            }
          }
          return merged;
        }),
      }));
    },

    removeScreeningQuestion(jobId, qId) {
      return persistJobSection(jobId, "candidate_form", (j) => ({
        ...j,
        screeningQuestions: j.screeningQuestions
          .filter((q) => q.id !== qId)
          .map((q, i) => ({ ...q, position: i })),
      }));
    },

    reorderScreeningQuestion(jobId, qId, direction) {
      return persistJobSection(jobId, "candidate_form", (j) => {
        const arr = [...j.screeningQuestions].sort((a, b) => a.position - b.position);
        const idx = arr.findIndex((q) => q.id === qId);
        if (idx < 0) return j;
        const swap = direction === "up" ? idx - 1 : idx + 1;
        if (swap < 0 || swap >= arr.length) return j;
        [arr[idx], arr[swap]] = [arr[swap], arr[idx]];
        return {
          ...j,
          screeningQuestions: arr.map((q, i) => ({ ...q, position: i })),
        };
      });
    },

    async addStage(jobId, name) {
      if (jobHasApplications(jobId)) return { ok: false, error: FROZEN_ERROR };
      const trimmed = name.trim();
      if (!trimmed) return { ok: false, error: "Nome da etapa é obrigatório." };
      const j = getJob(jobId);
      if (!j) return { ok: false, error: "Vaga não encontrada." };
      const key = normalizeStageName(trimmed);
      if (j.stages.some((s) => normalizeStageName(s.name) === key)) {
        return { ok: false, error: "Já existe uma etapa com esse nome." };
      }
      return persistJobSection(jobId, "hiring_process", (job) => ({
        ...job,
        stages: [...job.stages, { id: uid(), name: trimmed } as Stage],
      }));
    },

    async removeStage(jobId, stageId) {
      if (jobHasApplications(jobId)) return { ok: false, error: FROZEN_ERROR };
      const j = getJob(jobId);
      if (!j) return { ok: false, error: "Vaga não encontrada." };
      const inUse = j.criteria.filter((c) => c.stageId === stageId);
      if (inUse.length > 0) {
        return {
          ok: false,
          error: `Não é possível remover: ${inUse.length} critério(s) da rubrica de avaliação está(ão) ligado(s) a esta etapa. Realoque ou remova esses critérios antes.`,
        };
      }
      return persistJobSection(jobId, "hiring_process", (job) => ({
        ...job,
        stages: job.stages.filter((s) => s.id !== stageId),
      }));
    },

    async renameStage(jobId, stageId, name) {
      if (jobHasApplications(jobId)) return { ok: false, error: FROZEN_ERROR };
      const trimmed = name.trim();
      if (!trimmed) return { ok: false, error: "Nome da etapa é obrigatório." };
      const j = getJob(jobId);
      if (!j) return { ok: false, error: "Vaga não encontrada." };
      const key = normalizeStageName(trimmed);
      if (j.stages.some((s) => s.id !== stageId && normalizeStageName(s.name) === key)) {
        return { ok: false, error: "Já existe uma etapa com esse nome." };
      }
      return persistJobSection(jobId, "hiring_process", (job) => ({
        ...job,
        stages: job.stages.map((s) => (s.id === stageId ? { ...s, name: trimmed } : s)),
      }));
    },

    async reorderStage(jobId, stageId, direction) {
      if (jobHasApplications(jobId)) return { ok: false, error: FROZEN_ERROR };
      return persistJobSection(jobId, "hiring_process", (j) => {
        const arr = [...j.stages];
        const idx = arr.findIndex((s) => s.id === stageId);
        if (idx < 0) return j;
        const swap = direction === "up" ? idx - 1 : idx + 1;
        if (swap < 0 || swap >= arr.length) return j;
        [arr[idx], arr[swap]] = [arr[swap], arr[idx]];
        return { ...j, stages: arr };
      });
    },

    async addCriterion(jobId, input) {
      if (jobHasApplications(jobId)) return { ok: false, error: FROZEN_ERROR };
      const name = input.name.trim();
      const description = input.description.trim();
      if (!name) return { ok: false, error: "Nome do critério é obrigatório." };
      if (!description) return { ok: false, error: "Descrição do critério é obrigatória." };
      if (!input.stageId) return { ok: false, error: "Etapa é obrigatória para o critério." };
      const j = getJob(jobId);
      if (!j) return { ok: false, error: "Vaga não encontrada." };
      if (!j.stages.some((s) => s.id === input.stageId)) {
        return { ok: false, error: "Etapa selecionada não existe nesta vaga." };
      }
      return persistJobSection(jobId, "evaluation_rubric", (job) => ({
        ...job,
        criteria: [
          ...job.criteria,
          { id: uid(), name, description, stageId: input.stageId } as Criterion,
        ],
      }));
    },

    async updateCriterion(jobId, cId, patch) {
      if (jobHasApplications(jobId)) return { ok: false, error: FROZEN_ERROR };
      const nextName = patch.name !== undefined ? patch.name.trim() : undefined;
      const nextDesc = patch.description !== undefined ? patch.description.trim() : undefined;
      if (nextName !== undefined && !nextName) {
        return { ok: false, error: "Nome do critério é obrigatório." };
      }
      if (nextDesc !== undefined && !nextDesc) {
        return { ok: false, error: "Descrição do critério é obrigatória." };
      }
      if (patch.stageId !== undefined) {
        if (!patch.stageId) {
          return { ok: false, error: "Etapa é obrigatória para o critério." };
        }
        const j = getJob(jobId);
        if (!j) return { ok: false, error: "Vaga não encontrada." };
        if (!j.stages.some((s) => s.id === patch.stageId)) {
          return { ok: false, error: "Etapa selecionada não existe nesta vaga." };
        }
      }
      return persistJobSection(jobId, "evaluation_rubric", (j) => ({
        ...j,
        criteria: j.criteria.map((c) =>
          c.id === cId
            ? {
                ...c,
                ...(nextName !== undefined ? { name: nextName } : {}),
                ...(nextDesc !== undefined ? { description: nextDesc } : {}),
                ...(patch.stageId !== undefined ? { stageId: patch.stageId } : {}),
              }
            : c,
        ),
      }));
    },

    async removeCriterion(jobId, cId) {
      if (jobHasApplications(jobId)) return { ok: false, error: FROZEN_ERROR };
      return persistJobSection(jobId, "evaluation_rubric", (j) => ({
        ...j,
        criteria: j.criteria.filter((c) => c.id !== cId),
      }));
    },

    async openJob(id) {
      const j = getJob(id);
      if (!j) return { ok: false, error: "Vaga não encontrada." };
      if (j.status === "open") return { ok: true };
      if (j.status === "closed") return { ok: false, error: "Use Reabrir para uma vaga fechada." };
      try {
        const result = await openJobApi(actorId, id);
        writeJobToCache(queryClient, actorId, mapJobDto(result.data, result.etag));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async closeJob(id) {
      try {
        const result = await closeJobApi(actorId, id);
        writeJobToCache(queryClient, actorId, mapJobDto(result.data, result.etag));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async reopenJob(id) {
      try {
        const result = await reopenJobApi(actorId, id);
        writeJobToCache(queryClient, actorId, mapJobDto(result.data, result.etag));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },
  };
}

export function useJobCommands(): JobCommands {
  const queryClient = useQueryClient();
  const { actor } = useAts();
  return useMemo(
    () =>
      createJobCommands({
        queryClient,
        actorId: actor.id,
      }),
    [queryClient, actor.id],
  );
}
