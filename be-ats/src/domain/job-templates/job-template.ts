import {
  evaluateJobSectionCompleteness,
  normalizeCriterionName,
  normalizeScreeningQuestions,
  normalizeStageName,
  remintBlueprintCollections,
  type Criterion,
  type EmploymentType,
  type JobSectionBlueprint,
  type JobSectionsCompleteness,
  type PayPeriod,
  type ScreeningQuestion,
  type ScreeningQuestionInput,
  type Seniority,
  type Stage,
  type WorkMode,
} from "../jobs/job.js";

export interface JobTemplate {
  id: string;
  name: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  stages: readonly Stage[];
  criteria: readonly Criterion[];
  title: string | null;
  description: string | null;
  department: string | null;
  employmentType: EmploymentType | null;
  seniority: Seniority | null;
  headcount: number | null;
  responsibilities: string | null;
  requirements: string | null;
  niceToHaves: string | null;
  workMode: WorkMode | null;
  location: string | null;
  timezone: string | null;
  currency: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  payPeriod: PayPeriod | null;
  benefitsSummary: string | null;
  businessJustification: string | null;
  targetHireDate: string | null;
  costCenter: string | null;
  hiringManagerName: string | null;
  backupRecruiterNote: string | null;
  screeningQuestions: readonly ScreeningQuestion[];
}

const EMPTY_JOB_TEMPLATE_SECTION_FIELDS = {
  title: null,
  description: null,
  department: null,
  employmentType: null,
  seniority: null,
  headcount: null,
  responsibilities: null,
  requirements: null,
  niceToHaves: null,
  workMode: null,
  location: null,
  timezone: null,
  currency: null,
  salaryMin: null,
  salaryMax: null,
  payPeriod: null,
  benefitsSummary: null,
  businessJustification: null,
  targetHireDate: null,
  costCenter: null,
  hiringManagerName: null,
  backupRecruiterNote: null,
  screeningQuestions: [] as ScreeningQuestion[],
} as const;

const ISO_4217_CURRENCY = /^[A-Z]{3}$/;

export type CreateJobTemplateResult =
  | { ok: true; template: JobTemplate }
  | { ok: false; code: "invalid_input" };

export function createJobTemplate(input: {
  name: string;
  createId: () => string;
  now: () => Date;
}): CreateJobTemplateResult {
  const name = input.name.trim();
  if (name.length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  const createdAt = input.now();
  return {
    ok: true,
    template: {
      id: input.createId(),
      name,
      version: 1,
      createdAt,
      updatedAt: createdAt,
      stages: [],
      criteria: [],
      ...EMPTY_JOB_TEMPLATE_SECTION_FIELDS,
      screeningQuestions: [],
    },
  };
}

export function createJobTemplateFromBlueprint(input: {
  name: string;
  blueprint: JobSectionBlueprint;
  createId: () => string;
  now: () => Date;
}): CreateJobTemplateResult {
  const name = input.name.trim();
  if (name.length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  const id = input.createId();
  const createdAt = input.now();
  const { screeningQuestions, stages, criteria } = remintBlueprintCollections(
    input.blueprint,
    input.createId,
  );

  return {
    ok: true,
    template: {
      id,
      name,
      version: 1,
      createdAt,
      updatedAt: createdAt,
      title: null,
      description: input.blueprint.description,
      department: input.blueprint.department,
      employmentType: input.blueprint.employmentType,
      seniority: input.blueprint.seniority,
      headcount: input.blueprint.headcount,
      responsibilities: input.blueprint.responsibilities,
      requirements: input.blueprint.requirements,
      niceToHaves: input.blueprint.niceToHaves,
      workMode: input.blueprint.workMode,
      location: input.blueprint.location,
      timezone: input.blueprint.timezone,
      currency: input.blueprint.currency,
      salaryMin: input.blueprint.salaryMin,
      salaryMax: input.blueprint.salaryMax,
      payPeriod: input.blueprint.payPeriod,
      benefitsSummary: input.blueprint.benefitsSummary,
      businessJustification: input.blueprint.businessJustification,
      targetHireDate: null,
      costCenter: input.blueprint.costCenter,
      hiringManagerName: null,
      backupRecruiterNote: input.blueprint.backupRecruiterNote,
      screeningQuestions,
      stages,
      criteria,
    },
  };
}

export function evaluateJobTemplateSectionCompleteness(
  template: JobTemplate,
): JobSectionsCompleteness {
  return evaluateJobSectionCompleteness(template);
}

function normalizeOptionalText(
  value: string | null | undefined,
): { ok: true; value: string | null | undefined } | { ok: false } {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }
  if (value === null) {
    return { ok: true, value: null };
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { ok: false };
  }
  return { ok: true, value: trimmed };
}

export type UpdateJobTemplateSectionResult =
  | { ok: true; template: JobTemplate }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function updateJobTemplateBasics(input: {
  template: JobTemplate;
  expectedVersion: number;
  title: string;
  department: string;
  employmentType: EmploymentType;
  seniority: Seniority;
  headcount: number;
  now: () => Date;
}): UpdateJobTemplateSectionResult {
  if (input.expectedVersion !== input.template.version) {
    return { ok: false, code: "version_conflict" };
  }

  const title = input.title.trim();
  const department = input.department.trim();
  if (
    title.length === 0 ||
    department.length === 0 ||
    !Number.isInteger(input.headcount) ||
    input.headcount < 1
  ) {
    return { ok: false, code: "invalid_input" };
  }

  return {
    ok: true,
    template: {
      ...input.template,
      title,
      department,
      employmentType: input.employmentType,
      seniority: input.seniority,
      headcount: input.headcount,
      version: input.template.version + 1,
      updatedAt: input.now(),
    },
  };
}

export function updateJobTemplateRoleDetails(input: {
  template: JobTemplate;
  expectedVersion: number;
  description: string;
  responsibilities: string;
  requirements: string;
  niceToHaves?: string | null;
  now: () => Date;
}): UpdateJobTemplateSectionResult {
  if (input.expectedVersion !== input.template.version) {
    return { ok: false, code: "version_conflict" };
  }

  const description = input.description.trim();
  const responsibilities = input.responsibilities.trim();
  const requirements = input.requirements.trim();
  if (
    description.length === 0 ||
    responsibilities.length === 0 ||
    requirements.length === 0
  ) {
    return { ok: false, code: "invalid_input" };
  }

  let niceToHaves = input.template.niceToHaves;
  if (input.niceToHaves !== undefined) {
    if (input.niceToHaves === null) {
      niceToHaves = null;
    } else {
      const trimmed = input.niceToHaves.trim();
      if (trimmed.length === 0) {
        return { ok: false, code: "invalid_input" };
      }
      niceToHaves = trimmed;
    }
  }

  return {
    ok: true,
    template: {
      ...input.template,
      description,
      responsibilities,
      requirements,
      niceToHaves,
      version: input.template.version + 1,
      updatedAt: input.now(),
    },
  };
}

export function updateJobTemplateLocationWorkMode(input: {
  template: JobTemplate;
  expectedVersion: number;
  workMode: WorkMode;
  location?: string | null;
  timezone?: string | null;
  now: () => Date;
}): UpdateJobTemplateSectionResult {
  if (input.expectedVersion !== input.template.version) {
    return { ok: false, code: "version_conflict" };
  }

  const locationInput = normalizeOptionalText(input.location);
  if (!locationInput.ok) {
    return { ok: false, code: "invalid_input" };
  }
  const timezoneInput = normalizeOptionalText(input.timezone);
  if (!timezoneInput.ok) {
    return { ok: false, code: "invalid_input" };
  }

  let location = input.template.location;
  if (locationInput.value !== undefined) {
    location = locationInput.value;
  } else if (input.workMode === "onsite" || input.workMode === "hybrid") {
    return { ok: false, code: "invalid_input" };
  }

  if (
    (input.workMode === "onsite" || input.workMode === "hybrid") &&
    location === null
  ) {
    return { ok: false, code: "invalid_input" };
  }

  let timezone = input.template.timezone;
  if (timezoneInput.value !== undefined) {
    timezone = timezoneInput.value;
  }

  return {
    ok: true,
    template: {
      ...input.template,
      workMode: input.workMode,
      location,
      timezone,
      version: input.template.version + 1,
      updatedAt: input.now(),
    },
  };
}

export function updateJobTemplateCompensation(input: {
  template: JobTemplate;
  expectedVersion: number;
  currency: string;
  salaryMin: number;
  salaryMax: number;
  payPeriod: PayPeriod;
  benefitsSummary?: string | null;
  now: () => Date;
}): UpdateJobTemplateSectionResult {
  if (input.expectedVersion !== input.template.version) {
    return { ok: false, code: "version_conflict" };
  }

  const currency = input.currency.trim().toUpperCase();
  if (!ISO_4217_CURRENCY.test(currency)) {
    return { ok: false, code: "invalid_input" };
  }

  if (
    !Number.isFinite(input.salaryMin) ||
    !Number.isFinite(input.salaryMax) ||
    input.salaryMin > input.salaryMax
  ) {
    return { ok: false, code: "invalid_input" };
  }

  let benefitsSummary = input.template.benefitsSummary;
  if (input.benefitsSummary !== undefined) {
    if (input.benefitsSummary === null) {
      benefitsSummary = null;
    } else {
      const trimmed = input.benefitsSummary.trim();
      if (trimmed.length === 0) {
        return { ok: false, code: "invalid_input" };
      }
      benefitsSummary = trimmed;
    }
  }

  return {
    ok: true,
    template: {
      ...input.template,
      currency,
      salaryMin: input.salaryMin,
      salaryMax: input.salaryMax,
      payPeriod: input.payPeriod,
      benefitsSummary,
      version: input.template.version + 1,
      updatedAt: input.now(),
    },
  };
}

export function updateJobTemplateRequisition(input: {
  template: JobTemplate;
  expectedVersion: number;
  businessJustification: string;
  targetHireDate: string;
  costCenter: string;
  now: () => Date;
}): UpdateJobTemplateSectionResult {
  if (input.expectedVersion !== input.template.version) {
    return { ok: false, code: "version_conflict" };
  }

  const businessJustification = input.businessJustification.trim();
  const targetHireDate = input.targetHireDate.trim();
  const costCenter = input.costCenter.trim();
  if (
    businessJustification.length === 0 ||
    targetHireDate.length === 0 ||
    costCenter.length === 0
  ) {
    return { ok: false, code: "invalid_input" };
  }

  return {
    ok: true,
    template: {
      ...input.template,
      businessJustification,
      targetHireDate,
      costCenter,
      version: input.template.version + 1,
      updatedAt: input.now(),
    },
  };
}

export function updateJobTemplateHiringTeam(input: {
  template: JobTemplate;
  expectedVersion: number;
  hiringManagerName: string;
  backupRecruiterNote?: string | null;
  now: () => Date;
}): UpdateJobTemplateSectionResult {
  if (input.expectedVersion !== input.template.version) {
    return { ok: false, code: "version_conflict" };
  }

  const hiringManagerName = input.hiringManagerName.trim();
  if (hiringManagerName.length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  let backupRecruiterNote = input.template.backupRecruiterNote;
  if (input.backupRecruiterNote !== undefined) {
    if (input.backupRecruiterNote === null) {
      backupRecruiterNote = null;
    } else {
      const trimmed = input.backupRecruiterNote.trim();
      if (trimmed.length === 0) {
        return { ok: false, code: "invalid_input" };
      }
      backupRecruiterNote = trimmed;
    }
  }

  return {
    ok: true,
    template: {
      ...input.template,
      hiringManagerName,
      backupRecruiterNote,
      version: input.template.version + 1,
      updatedAt: input.now(),
    },
  };
}

export function updateJobTemplateCandidateForm(input: {
  template: JobTemplate;
  expectedVersion: number;
  screeningQuestions: ReadonlyArray<ScreeningQuestionInput>;
  createId: () => string;
  now: () => Date;
}): UpdateJobTemplateSectionResult {
  if (input.expectedVersion !== input.template.version) {
    return { ok: false, code: "version_conflict" };
  }

  const normalized = normalizeScreeningQuestions(
    input.screeningQuestions,
    input.createId,
  );
  if (!normalized.ok) {
    return { ok: false, code: "invalid_input" };
  }

  return {
    ok: true,
    template: {
      ...input.template,
      screeningQuestions: normalized.questions,
      version: input.template.version + 1,
      updatedAt: input.now(),
    },
  };
}

export type ReconfigureJobTemplateHiringProcessResult =
  | { ok: true; template: JobTemplate }
  | {
      ok: false;
      code: "version_conflict" | "invalid_input" | "stage_has_criteria";
    };

export function reconfigureJobTemplateHiringProcess(input: {
  template: JobTemplate;
  expectedVersion: number;
  stages: ReadonlyArray<{ id?: string; name: string }>;
  createId: () => string;
  now: () => Date;
}): ReconfigureJobTemplateHiringProcessResult {
  if (input.expectedVersion !== input.template.version) {
    return { ok: false, code: "version_conflict" };
  }

  if (input.stages.length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  const existingById = new Map(
    input.template.stages.map((stage) => [stage.id, stage]),
  );
  const seenIds = new Set<string>();
  const normalizedNames = new Set<string>();
  const nextStages: Stage[] = [];

  for (const [position, stageInput] of input.stages.entries()) {
    const normalizedName = normalizeStageName(stageInput.name);
    if (normalizedName.length === 0) {
      return { ok: false, code: "invalid_input" };
    }
    if (normalizedNames.has(normalizedName)) {
      return { ok: false, code: "invalid_input" };
    }
    normalizedNames.add(normalizedName);

    if (stageInput.id !== undefined) {
      if (!existingById.has(stageInput.id) || seenIds.has(stageInput.id)) {
        return { ok: false, code: "invalid_input" };
      }
      seenIds.add(stageInput.id);
      nextStages.push({
        id: stageInput.id,
        name: stageInput.name.trim(),
        normalizedName,
        position,
      });
      continue;
    }

    nextStages.push({
      id: input.createId(),
      name: stageInput.name.trim(),
      normalizedName,
      position,
    });
  }

  const retainedIds = new Set(nextStages.map((stage) => stage.id));
  const removedStageIds = input.template.stages
    .map((stage) => stage.id)
    .filter((stageId) => !retainedIds.has(stageId));

  for (const stageId of removedStageIds) {
    const hasCriteria = input.template.criteria.some(
      (criterion) => criterion.stageId === stageId,
    );
    if (hasCriteria) {
      return { ok: false, code: "stage_has_criteria" };
    }
  }

  const nextCriteria = input.template.criteria.filter((criterion) =>
    retainedIds.has(criterion.stageId),
  );

  return {
    ok: true,
    template: {
      ...input.template,
      version: input.template.version + 1,
      updatedAt: input.now(),
      stages: nextStages,
      criteria: nextCriteria,
    },
  };
}

export type ReconfigureJobTemplateEvaluationRubricResult =
  | { ok: true; template: JobTemplate }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function reconfigureJobTemplateEvaluationRubric(input: {
  template: JobTemplate;
  expectedVersion: number;
  stages: ReadonlyArray<{
    stageId: string;
    criteria: ReadonlyArray<{
      id?: string;
      name: string;
      description: string;
    }>;
  }>;
  createId: () => string;
  now: () => Date;
}): ReconfigureJobTemplateEvaluationRubricResult {
  if (input.expectedVersion !== input.template.version) {
    return { ok: false, code: "version_conflict" };
  }

  const stageIds = new Set(input.template.stages.map((stage) => stage.id));
  const existingById = new Map(
    input.template.criteria.map((criterion) => [criterion.id, criterion]),
  );
  const seenCriterionIds = new Set<string>();
  const nextCriteria: Criterion[] = [];

  for (const stageGroup of input.stages) {
    if (!stageIds.has(stageGroup.stageId)) {
      return { ok: false, code: "invalid_input" };
    }

    const normalizedNames = new Set<string>();
    for (const [position, criterionInput] of stageGroup.criteria.entries()) {
      const normalizedName = normalizeCriterionName(criterionInput.name);
      if (
        normalizedName.length === 0 ||
        criterionInput.description.trim().length === 0
      ) {
        return { ok: false, code: "invalid_input" };
      }
      if (normalizedNames.has(normalizedName)) {
        return { ok: false, code: "invalid_input" };
      }
      normalizedNames.add(normalizedName);

      if (criterionInput.id !== undefined) {
        const existing = existingById.get(criterionInput.id);
        if (
          existing === undefined ||
          existing.stageId !== stageGroup.stageId ||
          seenCriterionIds.has(criterionInput.id)
        ) {
          return { ok: false, code: "invalid_input" };
        }
        seenCriterionIds.add(criterionInput.id);
        nextCriteria.push({
          id: criterionInput.id,
          stageId: stageGroup.stageId,
          name: criterionInput.name.trim(),
          normalizedName,
          description: criterionInput.description.trim(),
          position,
        });
        continue;
      }

      nextCriteria.push({
        id: input.createId(),
        stageId: stageGroup.stageId,
        name: criterionInput.name.trim(),
        normalizedName,
        description: criterionInput.description.trim(),
        position,
      });
    }
  }

  return {
    ok: true,
    template: {
      ...input.template,
      version: input.template.version + 1,
      updatedAt: input.now(),
      criteria: nextCriteria,
    },
  };
}
