import { useMemo } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/client";
import { formatProblem } from "../api/problem";
import { newClientUuid } from "../id";
import { mapJobDto } from "../api/job-mapper";
import {
  createJobFromTemplate as createJobFromTemplateApi,
  createJobTemplate as createJobTemplateApi,
  createJobTemplateFromJob as createJobTemplateFromJobApi,
  duplicateJob as duplicateJobApi,
  updateJobTemplateSection as updateJobTemplateSectionApi,
} from "../api/job-templates";
import {
  inferTemplateSectionKey,
  mapJobTemplateDto,
  sectionBodyFromTemplate,
} from "../api/template-mapper";
import type {
  Criterion,
  Job,
  JobCatalogItem,
  JobTemplate,
  JobTemplateCatalogItem,
  ScreeningOption,
  ScreeningQuestion,
  ScreeningQuestionKind,
  SectionKey,
  Stage,
} from "./types";
import { useAts } from "./use-ats";
import { prependJobInList, writeJobToCache } from "./job-queries";
import {
  prependTemplateInList,
  readTemplateFromCache,
  writeTemplateToCache,
} from "./template-queries";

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

function toTemplateCatalogItem(template: JobTemplate): JobTemplateCatalogItem {
  return {
    id: template.id,
    name: template.name,
    title: template.title,
    department: template.department,
    jobSections: template.jobSections,
  };
}

type Result = { ok: true } | { ok: false; error: string };
type TemplateResult = { ok: true; template: JobTemplate } | { ok: false; error: string };
type JobResult = { ok: true; job: Job } | { ok: false; error: string };

function uid() {
  return newClientUuid();
}

function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return formatProblem(err.problem);
  if (err instanceof Error) return err.message;
  return "Erro desconhecido";
}

function normalizeStageName(s: string) {
  return s.trim().toLowerCase();
}

export type TemplateCommands = {
  createJobTemplate: (input: { name: string }) => Promise<JobTemplate>;
  updateTemplate: (id: string, patch: Partial<JobTemplate>) => Promise<JobTemplate | undefined>;
  addTemplateScreeningQuestion: (
    id: string,
    input: { prompt: string; kind: ScreeningQuestionKind },
  ) => Promise<Result>;
  updateTemplateScreeningQuestion: (
    templateId: string,
    qId: string,
    patch: Partial<{
      prompt: string;
      options: ScreeningOption[];
      eliminatory: boolean;
      passingOptionIds: string[] | undefined;
    }>,
  ) => Promise<Result>;
  removeTemplateScreeningQuestion: (templateId: string, qId: string) => Promise<Result>;
  reorderTemplateScreeningQuestion: (
    templateId: string,
    qId: string,
    direction: "up" | "down",
  ) => Promise<Result>;
  addTemplateStage: (templateId: string, name: string) => Promise<Result>;
  removeTemplateStage: (templateId: string, stageId: string) => Promise<Result>;
  renameTemplateStage: (templateId: string, stageId: string, name: string) => Promise<Result>;
  reorderTemplateStage: (
    templateId: string,
    stageId: string,
    direction: "up" | "down",
  ) => Promise<Result>;
  addTemplateCriterion: (
    templateId: string,
    input: { name: string; description: string; stageId: string },
  ) => Promise<Result>;
  updateTemplateCriterion: (
    templateId: string,
    cId: string,
    patch: Partial<{ name: string; description: string; stageId: string }>,
  ) => Promise<Result>;
  removeTemplateCriterion: (templateId: string, cId: string) => Promise<Result>;
  createJobTemplateFromJob: (input: { jobId: string; name?: string }) => Promise<TemplateResult>;
  createJobFromTemplate: (input: { templateId: string; title: string }) => Promise<JobResult>;
  duplicateJob: (input: { jobId: string; title: string }) => Promise<JobResult>;
};

export function createTemplateCommands(deps: {
  queryClient: QueryClient;
  actorId: string;
}): TemplateCommands {
  const { queryClient, actorId } = deps;

  const getTemplate = (id: string) => readTemplateFromCache(queryClient, actorId, id);

  const persistTemplateSection = async (
    id: string,
    sectionKey: SectionKey,
    fn: (t: JobTemplate) => JobTemplate,
  ): Promise<Result> => {
    const current = getTemplate(id);
    if (!current) return { ok: false, error: "Template não encontrado." };
    const nextTemplate = fn(current);
    try {
      const result = await updateJobTemplateSectionApi(
        actorId,
        id,
        sectionKey,
        sectionBodyFromTemplate(sectionKey, nextTemplate, current),
      );
      writeTemplateToCache(queryClient, actorId, mapJobTemplateDto(result.data, result.etag));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: apiErrorMessage(err) };
    }
  };

  return {
    async createJobTemplate(input) {
      const result = await createJobTemplateApi(actorId, input.name.trim());
      const template = mapJobTemplateDto(result.data, result.etag);
      writeTemplateToCache(queryClient, actorId, template);
      prependTemplateInList(queryClient, actorId, toTemplateCatalogItem(template));
      return template;
    },

    async updateTemplate(id, patch) {
      const current = getTemplate(id);
      if (!current) return undefined;
      const sectionKey = inferTemplateSectionKey(patch);
      if (!sectionKey) return undefined;
      const merged: JobTemplate = { ...current };
      for (const [key, value] of Object.entries(patch) as Array<
        [keyof JobTemplate, JobTemplate[keyof JobTemplate] | undefined]
      >) {
        if (value !== undefined) {
          Object.assign(merged, { [key]: value });
        }
      }
      const result = await updateJobTemplateSectionApi(
        actorId,
        id,
        sectionKey,
        sectionBodyFromTemplate(sectionKey, merged, current),
      );
      const mapped = mapJobTemplateDto(result.data, result.etag);
      writeTemplateToCache(queryClient, actorId, mapped);
      return mapped;
    },

    addTemplateScreeningQuestion(id, input) {
      return persistTemplateSection(id, "candidate_form", (t) => {
        const position = t.screeningQuestions.length;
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
        return { ...t, screeningQuestions: [...t.screeningQuestions, q] };
      });
    },

    updateTemplateScreeningQuestion(templateId, qId, patch) {
      return persistTemplateSection(templateId, "candidate_form", (t) => ({
        ...t,
        screeningQuestions: t.screeningQuestions.map((q) => {
          if (q.id !== qId) return q;
          const merged = { ...q, ...patch, kind: q.kind } as ScreeningQuestion;
          if (merged.kind === "single_choice") {
            const optionIds = new Set(merged.options.map((o) => o.id));
            if (merged.eliminatory) {
              merged.passingOptionIds = (merged.passingOptionIds ?? []).filter((oid) =>
                optionIds.has(oid),
              );
            } else {
              delete merged.passingOptionIds;
            }
          }
          return merged;
        }),
      }));
    },

    removeTemplateScreeningQuestion(templateId, qId) {
      return persistTemplateSection(templateId, "candidate_form", (t) => ({
        ...t,
        screeningQuestions: t.screeningQuestions
          .filter((q) => q.id !== qId)
          .map((q, i) => ({ ...q, position: i })),
      }));
    },

    reorderTemplateScreeningQuestion(templateId, qId, direction) {
      return persistTemplateSection(templateId, "candidate_form", (t) => {
        const arr = [...t.screeningQuestions].sort((a, b) => a.position - b.position);
        const idx = arr.findIndex((q) => q.id === qId);
        if (idx < 0) return t;
        const swap = direction === "up" ? idx - 1 : idx + 1;
        if (swap < 0 || swap >= arr.length) return t;
        [arr[idx], arr[swap]] = [arr[swap], arr[idx]];
        return {
          ...t,
          screeningQuestions: arr.map((q, i) => ({ ...q, position: i })),
        };
      });
    },

    async addTemplateStage(templateId, name) {
      const trimmed = name.trim();
      if (!trimmed) return { ok: false, error: "Nome da etapa é obrigatório." };
      const t = getTemplate(templateId);
      if (!t) return { ok: false, error: "Template não encontrado." };
      const key = normalizeStageName(trimmed);
      if (t.stages.some((s) => normalizeStageName(s.name) === key)) {
        return { ok: false, error: "Já existe uma etapa com esse nome." };
      }
      return persistTemplateSection(templateId, "hiring_process", (curr) => ({
        ...curr,
        stages: [...curr.stages, { id: uid(), name: trimmed } as Stage],
      }));
    },

    async removeTemplateStage(templateId, stageId) {
      const t = getTemplate(templateId);
      if (!t) return { ok: false, error: "Template não encontrado." };
      const inUse = t.criteria.filter((c) => c.stageId === stageId);
      if (inUse.length > 0) {
        return {
          ok: false,
          error: `Não é possível remover: ${inUse.length} critério(s) ligado(s) a esta etapa.`,
        };
      }
      return persistTemplateSection(templateId, "hiring_process", (curr) => ({
        ...curr,
        stages: curr.stages.filter((s) => s.id !== stageId),
      }));
    },

    async renameTemplateStage(templateId, stageId, name) {
      const trimmed = name.trim();
      if (!trimmed) return { ok: false, error: "Nome da etapa é obrigatório." };
      const t = getTemplate(templateId);
      if (!t) return { ok: false, error: "Template não encontrado." };
      const key = normalizeStageName(trimmed);
      if (t.stages.some((s) => s.id !== stageId && normalizeStageName(s.name) === key)) {
        return { ok: false, error: "Já existe uma etapa com esse nome." };
      }
      return persistTemplateSection(templateId, "hiring_process", (curr) => ({
        ...curr,
        stages: curr.stages.map((s) => (s.id === stageId ? { ...s, name: trimmed } : s)),
      }));
    },

    async reorderTemplateStage(templateId, stageId, direction) {
      return persistTemplateSection(templateId, "hiring_process", (t) => {
        const arr = [...t.stages];
        const idx = arr.findIndex((s) => s.id === stageId);
        if (idx < 0) return t;
        const swap = direction === "up" ? idx - 1 : idx + 1;
        if (swap < 0 || swap >= arr.length) return t;
        [arr[idx], arr[swap]] = [arr[swap], arr[idx]];
        return { ...t, stages: arr };
      });
    },

    async addTemplateCriterion(templateId, input) {
      const name = input.name.trim();
      const description = input.description.trim();
      if (!name) return { ok: false, error: "Nome do critério é obrigatório." };
      if (!description) return { ok: false, error: "Descrição do critério é obrigatória." };
      if (!input.stageId) return { ok: false, error: "Etapa é obrigatória." };
      const t = getTemplate(templateId);
      if (!t) return { ok: false, error: "Template não encontrado." };
      if (!t.stages.some((s) => s.id === input.stageId)) {
        return { ok: false, error: "Etapa selecionada não existe neste modelo." };
      }
      return persistTemplateSection(templateId, "evaluation_rubric", (curr) => ({
        ...curr,
        criteria: [
          ...curr.criteria,
          { id: uid(), name, description, stageId: input.stageId } as Criterion,
        ],
      }));
    },

    async updateTemplateCriterion(templateId, cId, patch) {
      const nextName = patch.name !== undefined ? patch.name.trim() : undefined;
      const nextDesc = patch.description !== undefined ? patch.description.trim() : undefined;
      if (nextName !== undefined && !nextName) {
        return { ok: false, error: "Nome do critério é obrigatório." };
      }
      if (nextDesc !== undefined && !nextDesc) {
        return { ok: false, error: "Descrição do critério é obrigatória." };
      }
      if (patch.stageId !== undefined) {
        if (!patch.stageId) return { ok: false, error: "Etapa é obrigatória." };
        const t = getTemplate(templateId);
        if (!t) return { ok: false, error: "Template não encontrado." };
        if (!t.stages.some((s) => s.id === patch.stageId)) {
          return { ok: false, error: "Etapa selecionada não existe neste modelo." };
        }
      }
      return persistTemplateSection(templateId, "evaluation_rubric", (t) => ({
        ...t,
        criteria: t.criteria.map((c) =>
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

    async removeTemplateCriterion(templateId, cId) {
      return persistTemplateSection(templateId, "evaluation_rubric", (t) => ({
        ...t,
        criteria: t.criteria.filter((c) => c.id !== cId),
      }));
    },

    async createJobTemplateFromJob(input) {
      const rawName = input.name?.trim();
      try {
        const result = await createJobTemplateFromJobApi(actorId, {
          jobId: input.jobId,
          ...(rawName ? { name: rawName } : {}),
        });
        const template = mapJobTemplateDto(result.data, result.etag);
        writeTemplateToCache(queryClient, actorId, template);
        prependTemplateInList(queryClient, actorId, toTemplateCatalogItem(template));
        return { ok: true, template };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async createJobFromTemplate(input) {
      const title = input.title.trim();
      if (!title) return { ok: false, error: "Title é obrigatório." };
      try {
        const result = await createJobFromTemplateApi(actorId, {
          templateId: input.templateId,
          title,
        });
        const job = mapJobDto(result.data, result.etag);
        writeJobToCache(queryClient, actorId, job);
        prependJobInList(queryClient, actorId, toJobCatalogItem(job));
        return { ok: true, job };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },

    async duplicateJob(input) {
      const title = input.title.trim();
      if (!title) return { ok: false, error: "Title é obrigatório." };
      try {
        const result = await duplicateJobApi(actorId, input.jobId, title);
        const job = mapJobDto(result.data, result.etag);
        writeJobToCache(queryClient, actorId, job);
        prependJobInList(queryClient, actorId, toJobCatalogItem(job));
        return { ok: true, job };
      } catch (err) {
        return { ok: false, error: apiErrorMessage(err) };
      }
    },
  };
}

export function useTemplateCommands(): TemplateCommands {
  const queryClient = useQueryClient();
  const { actor } = useAts();
  return useMemo(
    () => createTemplateCommands({ queryClient, actorId: actor.id }),
    [queryClient, actor.id],
  );
}
