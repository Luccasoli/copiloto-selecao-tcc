import { rememberEtag } from "./client";
import type { JobTemplateCatalogDto, JobTemplateDto } from "./job-templates";
import { rubricToApi, screeningQuestionsToApi, stagesToApi } from "./job-mapper";
import type {
  Criterion,
  JobTemplate,
  JobTemplateCatalogItem,
  ScreeningQuestion,
  SectionKey,
  SectionState,
  Stage,
} from "../ats/types";

type ApiSectionState = { status: "complete" | "incomplete"; missingFields: string[] };

/** Instance fields required by section PUT schemas but cleared on materialization. */
const PLACEHOLDER_TARGET_HIRE_DATE = "2099-12-31";
const PLACEHOLDER_HIRING_MANAGER = "TBD";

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

function mapStages(dto: JobTemplateDto): Stage[] {
  const hp = dto.hiringProcess as { stages?: Array<{ id: string; name: string }> } | undefined;
  return (hp?.stages ?? []).map((s) => ({ id: s.id, name: s.name }));
}

function mapCriteria(dto: JobTemplateDto): Criterion[] {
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

export function mapJobTemplateCatalogDto(dto: JobTemplateCatalogDto): JobTemplateCatalogItem {
  return {
    id: dto.id,
    name: String(dto.name ?? ""),
    title: optString(dto.title),
    department: optString(dto.department),
    jobSections: mapJobSections(dto.jobSections),
  };
}

export function mapJobTemplateDto(dto: JobTemplateDto, etag?: string | null): JobTemplate {
  if (etag) rememberEtag(`/v1/job-templates/${dto.id}`, etag);
  else if (typeof dto.version === "number") {
    rememberEtag(`/v1/job-templates/${dto.id}`, `"job-template:${dto.id}:${String(dto.version)}"`);
  }

  return {
    id: dto.id,
    name: String(dto.name ?? ""),
    title: optString(dto.title),
    department: optString(dto.department),
    employmentType: dto.employmentType as JobTemplate["employmentType"],
    seniority: dto.seniority as JobTemplate["seniority"],
    headcount: optNumber(dto.headcount),
    description: optString(dto.description),
    responsibilities: optString(dto.responsibilities),
    requirements: optString(dto.requirements),
    niceToHaves: optString(dto.niceToHaves),
    workMode: dto.workMode as JobTemplate["workMode"],
    location: optString(dto.location),
    timezone: optString(dto.timezone),
    currency: optString(dto.currency),
    salaryMin: optNumber(dto.salaryMin),
    salaryMax: optNumber(dto.salaryMax),
    payPeriod: dto.payPeriod as JobTemplate["payPeriod"],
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
    createdAt: String(dto.createdAt),
    updatedAt: String(dto.updatedAt),
  };
}

const SECTION_FIELD_KEYS: Record<SectionKey, readonly (keyof JobTemplate)[]> = {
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

/** Infer be-ats section from a JobTemplate patch (single-section edits). */
export function inferTemplateSectionKey(patch: Partial<JobTemplate>): SectionKey | null {
  const keys = Object.keys(patch) as (keyof JobTemplate)[];
  if (keys.includes("screeningQuestions")) return "candidate_form";
  if (keys.includes("criteria")) return "evaluation_rubric";
  if (keys.includes("stages")) return "hiring_process";
  // Catalog `name` is create-only in OpenAPI — not a section field.
  if (keys.length === 1 && keys[0] === "name") return null;
  for (const [section, fields] of Object.entries(SECTION_FIELD_KEYS) as Array<
    [SectionKey, readonly (keyof JobTemplate)[]]
  >) {
    if (keys.some((k) => fields.includes(k))) return section;
  }
  return null;
}

function requiredText(value: string | undefined | null): string {
  return value ?? "";
}

function present<T>(value: T | undefined | null): T | null {
  return value === undefined ? null : value;
}

function optionalText(value: string | undefined | null): string | null {
  return value && value.length > 0 ? value : null;
}

/**
 * Full PUT body for a template section.
 * OpenAPI reuses Job section schemas, so `title` / `targetHireDate` / `hiringManagerName`
 * are required even though materialization clears the last two and uses a caller-supplied title.
 * Missing instance fields fall back to catalog name / stable placeholders so Salvar seção works.
 */
export function sectionBodyFromTemplate(
  sectionKey: SectionKey,
  template: JobTemplate,
  previous?: JobTemplate,
): unknown {
  const knownStageIds = previous ? new Set(previous.stages.map((s) => s.id)) : undefined;

  switch (sectionKey) {
    case "basics":
      return {
        title: requiredText(template.title ?? template.name),
        department: requiredText(template.department),
        employmentType: present(template.employmentType),
        seniority: present(template.seniority),
        headcount: present(template.headcount),
      };
    case "role_details":
      return {
        description: requiredText(template.description),
        responsibilities: requiredText(template.responsibilities),
        requirements: requiredText(template.requirements),
        niceToHaves: optionalText(template.niceToHaves),
      };
    case "location_work_mode":
      return {
        workMode: present(template.workMode),
        location: optionalText(template.location),
        timezone: optionalText(template.timezone),
      };
    case "compensation":
      return {
        currency: requiredText(template.currency),
        salaryMin: present(template.salaryMin),
        salaryMax: present(template.salaryMax),
        payPeriod: present(template.payPeriod),
        benefitsSummary: optionalText(template.benefitsSummary),
      };
    case "requisition":
      return {
        businessJustification: requiredText(template.businessJustification),
        targetHireDate: requiredText(template.targetHireDate ?? PLACEHOLDER_TARGET_HIRE_DATE),
        costCenter: requiredText(template.costCenter),
      };
    case "hiring_team":
      return {
        hiringManagerName: requiredText(template.hiringManagerName ?? PLACEHOLDER_HIRING_MANAGER),
        backupRecruiterNote: optionalText(template.backupRecruiterNote),
      };
    case "candidate_form":
      return { screeningQuestions: screeningQuestionsToApi(template.screeningQuestions) };
    case "hiring_process":
      return { stages: stagesToApi(template.stages, knownStageIds) };
    case "evaluation_rubric":
      return rubricToApi(template.stages, template.criteria, previous?.criteria);
  }
}
