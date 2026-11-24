import { rememberEtag } from "./client";
import type { JobCatalogDto, JobDto } from "./jobs";
import type {
  Criterion,
  Job,
  JobCatalogItem,
  JobStatus,
  ScreeningQuestion,
  SectionKey,
  SectionState,
  Stage,
} from "../ats/types";

type ApiSectionState = { status: "complete" | "incomplete"; missingFields: string[] };

function optString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function optNumber(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function mapScreeningQuestions(raw: unknown): ScreeningQuestion[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((q, index) => {
    const item = q as Record<string, unknown>;
    const base = {
      id: String(item.id),
      prompt: String(item.prompt ?? ""),
      position: typeof item.position === "number" ? item.position : index,
    };
    if (item.kind === "single_choice") {
      const options = Array.isArray(item.options)
        ? item.options.map((o) => {
            const opt = o as Record<string, unknown>;
            return { id: String(opt.id), label: String(opt.label ?? "") };
          })
        : [];
      return {
        ...base,
        kind: "single_choice" as const,
        options,
        eliminatory: Boolean(item.eliminatory),
        ...(Array.isArray(item.passingOptionIds)
          ? { passingOptionIds: item.passingOptionIds.map(String) }
          : {}),
      };
    }
    return { ...base, kind: "free_text" as const };
  });
}

function mapStages(dto: JobDto): Stage[] {
  const hp = dto.hiringProcess as
    { stages?: Array<{ id: string; name: string; position?: number }> } | undefined;
  // Ordem do processo: a primeira etapa é onde toda inscrição começa (Triagem).
  return [...(hp?.stages ?? [])]
    .map((s, index) => ({ s, order: typeof s.position === "number" ? s.position : index }))
    .sort((a, b) => a.order - b.order)
    .map(({ s }) => ({ id: s.id, name: s.name }));
}

function mapCriteria(dto: JobDto): Criterion[] {
  const rubric = dto.evaluationRubric as
    | {
        stages?: Array<{
          stageId: string;
          criteria: Array<{ id: string; name: string; description: string }>;
        }>;
      }
    | undefined;
  const out: Criterion[] = [];
  for (const stage of rubric?.stages ?? []) {
    for (const c of stage.criteria) {
      out.push({
        id: c.id,
        name: c.name,
        description: c.description,
        stageId: stage.stageId,
      });
    }
  }
  return out;
}

function mapJobSections(raw: unknown): Record<SectionKey, SectionState> {
  const src = (raw ?? {}) as Record<string, ApiSectionState>;
  const keys: SectionKey[] = [
    "basics",
    "role_details",
    "location_work_mode",
    "compensation",
    "requisition",
    "hiring_team",
    "candidate_form",
    "hiring_process",
    "evaluation_rubric",
  ];
  const out = {} as Record<SectionKey, SectionState>;
  for (const key of keys) {
    const section = src[key];
    out[key] = {
      status: section?.status === "complete" ? "complete" : "incomplete",
      missingFields: Array.isArray(section?.missingFields) ? section.missingFields : [],
    };
  }
  return out;
}

export function mapJobCatalogDto(dto: JobCatalogDto): JobCatalogItem {
  return {
    id: dto.id,
    title: String(dto.title ?? ""),
    status: dto.status as JobStatus,
    department: optString(dto.department),
    applicationCount: typeof dto.applicationCount === "number" ? dto.applicationCount : 0,
    jobSections: mapJobSections(dto.jobSections),
  };
}

export function mapJobDto(dto: JobDto, etag?: string | null): Job {
  if (etag) rememberEtag(`/v1/jobs/${dto.id}`, etag);
  else if (typeof dto.version === "number") {
    rememberEtag(`/v1/jobs/${dto.id}`, `"job:${dto.id}:${String(dto.version)}"`);
  }

  return {
    id: dto.id,
    title: String(dto.title ?? ""),
    status: dto.status as JobStatus,
    department: optString(dto.department),
    employmentType: dto.employmentType as Job["employmentType"],
    seniority: dto.seniority as Job["seniority"],
    headcount: optNumber(dto.headcount),
    description: optString(dto.description),
    responsibilities: optString(dto.responsibilities),
    requirements: optString(dto.requirements),
    niceToHaves: optString(dto.niceToHaves),
    workMode: dto.workMode as Job["workMode"],
    location: optString(dto.location),
    timezone: optString(dto.timezone),
    currency: optString(dto.currency),
    salaryMin: optNumber(dto.salaryMin),
    salaryMax: optNumber(dto.salaryMax),
    payPeriod: dto.payPeriod as Job["payPeriod"],
    benefitsSummary: optString(dto.benefitsSummary),
    businessJustification: optString(dto.businessJustification),
    targetHireDate: optString(dto.targetHireDate),
    costCenter: optString(dto.costCenter),
    hiringManagerName: optString(dto.hiringManagerName),
    backupRecruiterNote: optString(dto.backupRecruiterNote),
    screeningQuestions: mapScreeningQuestions(dto.screeningQuestions),
    stages: mapStages(dto),
    criteria: mapCriteria(dto),
    jobSections: mapJobSections(dto.jobSections),
    sourcedFromTemplateId: (dto.sourcedFromTemplateId as string | null | undefined) ?? null,
    sourcedFromJobId: (dto.sourcedFromJobId as string | null | undefined) ?? null,
    createdAt: String(dto.createdAt),
    updatedAt: String(dto.updatedAt),
  };
}

export function screeningQuestionsToApi(questions: ScreeningQuestion[]) {
  return [...questions]
    .sort((a, b) => a.position - b.position)
    .map((q) => {
      // PUT body rejects question `id` (server remints). Options keep client UUIDs.
      if (q.kind === "single_choice") {
        return {
          prompt: q.prompt,
          kind: "single_choice" as const,
          options: q.options.map((o) => ({ id: o.id, label: o.label })),
          eliminatory: q.eliminatory,
          ...(q.eliminatory && q.passingOptionIds ? { passingOptionIds: q.passingOptionIds } : {}),
        };
      }
      return { prompt: q.prompt, kind: "free_text" as const };
    });
}

export function stagesToApi(stages: Stage[], knownStageIds?: ReadonlySet<string>) {
  return stages.map((s) =>
    knownStageIds?.has(s.id) ? { id: s.id, name: s.name } : { name: s.name },
  );
}

export function rubricToApi(
  stages: Stage[],
  criteria: Criterion[],
  previousCriteria?: readonly Criterion[],
) {
  const previousById = new Map((previousCriteria ?? []).map((c) => [c.id, c]));
  return {
    stages: stages.map((s) => ({
      stageId: s.id,
      criteria: criteria
        .filter((c) => c.stageId === s.id)
        .map((c) => {
          const base = { name: c.name, description: c.description };
          const previous = previousById.get(c.id);
          // Domain rejects known Criterion ids when stageId changes — omit id and remint.
          if (previous && previous.stageId === c.stageId) {
            return { id: c.id, ...base };
          }
          return base;
        }),
    })),
  };
}

const SECTION_FIELD_KEYS: Record<SectionKey, readonly (keyof Job)[]> = {
  basics: ["title", "department", "employmentType", "seniority", "headcount"],
  role_details: ["description", "responsibilities", "requirements", "niceToHaves"],
  location_work_mode: ["workMode", "location", "timezone"],
  compensation: ["currency", "salaryMin", "salaryMax", "payPeriod", "benefitsSummary"],
  requisition: ["businessJustification", "targetHireDate", "costCenter"],
  hiring_team: ["hiringManagerName", "backupRecruiterNote"],
  candidate_form: ["screeningQuestions"],
  hiring_process: ["stages"],
  evaluation_rubric: ["criteria"],
};

/** Infer be-ats section from a Job patch (single-section edits). */
export function inferSectionKey(patch: Partial<Job>): SectionKey | null {
  const keys = Object.keys(patch) as (keyof Job)[];
  if (keys.includes("screeningQuestions")) return "candidate_form";
  if (keys.includes("criteria")) return "evaluation_rubric";
  if (keys.includes("stages")) return "hiring_process";
  for (const [section, fields] of Object.entries(SECTION_FIELD_KEYS) as Array<
    [SectionKey, readonly (keyof Job)[]]
  >) {
    if (keys.some((k) => fields.includes(k))) return section;
  }
  return null;
}

/** `JSON.stringify` drops `undefined` keys; section PUTs need OpenAPI keys present. */
function requiredText(value: string | undefined | null): string {
  return value ?? "";
}

function present<T>(value: T | undefined | null): T | null {
  return value === undefined ? null : value;
}

/** Optional OpenAPI string|null fields — empty clears to null. */
function optionalText(value: string | undefined | null): string | null {
  return value && value.length > 0 ? value : null;
}

/** Full PUT body for a section, from merged Job fields.
 * `previous` supplies known server ids for hiring_process / evaluation_rubric writes
 * (new client UUIDs must be omitted or the API returns invalid_input).
 */
export function sectionBodyFromJob(sectionKey: SectionKey, job: Job, previous?: Job): unknown {
  const knownStageIds = previous ? new Set(previous.stages.map((s) => s.id)) : undefined;

  switch (sectionKey) {
    case "basics":
      return {
        title: requiredText(job.title),
        department: requiredText(job.department),
        employmentType: present(job.employmentType),
        seniority: present(job.seniority),
        headcount: present(job.headcount),
      };
    case "role_details":
      return {
        description: requiredText(job.description),
        responsibilities: requiredText(job.responsibilities),
        requirements: requiredText(job.requirements),
        niceToHaves: optionalText(job.niceToHaves),
      };
    case "location_work_mode":
      return {
        workMode: present(job.workMode),
        location: optionalText(job.location),
        timezone: optionalText(job.timezone),
      };
    case "compensation":
      return {
        currency: requiredText(job.currency),
        salaryMin: present(job.salaryMin),
        salaryMax: present(job.salaryMax),
        payPeriod: present(job.payPeriod),
        benefitsSummary: optionalText(job.benefitsSummary),
      };
    case "requisition":
      return {
        businessJustification: requiredText(job.businessJustification),
        targetHireDate: requiredText(job.targetHireDate),
        costCenter: requiredText(job.costCenter),
      };
    case "hiring_team":
      return {
        hiringManagerName: requiredText(job.hiringManagerName),
        backupRecruiterNote: optionalText(job.backupRecruiterNote),
      };
    case "candidate_form":
      return { screeningQuestions: screeningQuestionsToApi(job.screeningQuestions) };
    case "hiring_process":
      return { stages: stagesToApi(job.stages, knownStageIds) };
    case "evaluation_rubric":
      return rubricToApi(job.stages, job.criteria, previous?.criteria);
  }
}
