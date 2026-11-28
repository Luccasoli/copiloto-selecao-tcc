export type JobStatus = "draft" | "open" | "closed";

export type EmploymentType =
  | "full_time"
  | "part_time"
  | "contract"
  | "intern";

export type Seniority =
  | "junior"
  | "mid"
  | "senior"
  | "staff"
  | "principal";

export type WorkMode = "onsite" | "hybrid" | "remote";

export type PayPeriod = "hourly" | "monthly" | "yearly";

export type JobSectionId =
  | "basics"
  | "role_details"
  | "location_work_mode"
  | "compensation"
  | "requisition"
  | "hiring_team"
  | "candidate_form"
  | "hiring_process"
  | "evaluation_rubric";

export interface Stage {
  id: string;
  name: string;
  normalizedName: string;
  position: number;
}

export interface Criterion {
  id: string;
  stageId: string;
  name: string;
  normalizedName: string;
  description: string;
  position: number;
}

export interface ScreeningQuestionOption {
  id: string;
  label: string;
}

export type ScreeningQuestion =
  | {
      id: string;
      prompt: string;
      position: number;
      kind: "free_text";
    }
  | {
      id: string;
      prompt: string;
      position: number;
      kind: "single_choice";
      options: readonly ScreeningQuestionOption[];
      eliminatory: boolean;
      passingOptionIds: readonly string[];
    };

export type ScreeningQuestionInput =
  | {
      prompt: string;
      kind?: "free_text";
    }
  | {
      prompt: string;
      kind: "single_choice";
      options: ReadonlyArray<{ id: string; label: string }>;
      eliminatory?: boolean;
      passingOptionIds?: readonly string[];
    };

export interface Job {
  id: string;
  title: string;
  description: string | null;
  status: JobStatus;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  configurationFrozenAt: Date | null;
  sourcedFromTemplateId: string | null;
  sourcedFromJobId: string | null;
  stages: readonly Stage[];
  criteria: readonly Criterion[];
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

/** Section blueprint content shared by Job and Job Template for materialization. */
export interface JobSectionBlueprint {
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
  stages: readonly Stage[];
  criteria: readonly Criterion[];
}

export interface JobSectionCompleteness {
  status: "complete" | "incomplete";
  missingFields: string[];
}

export type JobSectionsCompleteness = Record<
  JobSectionId,
  JobSectionCompleteness
>;

const DEFAULT_STAGE_NAMES = ["Triagem", "Entrevista", "Oferta"] as const;

const EMPTY_JOB_SECTION_FIELDS = {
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

export function normalizeStageName(name: string): string {
  return name.trim().toLowerCase();
}

export function normalizeCriterionName(name: string): string {
  return name.trim().toLowerCase();
}

function isNonEmptyText(value: string | null): value is string {
  return value !== null && value.trim().length > 0;
}

function sectionResult(missingFields: string[]): JobSectionCompleteness {
  return {
    status: missingFields.length === 0 ? "complete" : "incomplete",
    missingFields,
  };
}

export interface JobSectionsInput {
  title: string | null;
  description: string | null;
  department: string | null;
  employmentType: EmploymentType | null;
  seniority: Seniority | null;
  headcount: number | null;
  responsibilities: string | null;
  requirements: string | null;
  workMode: WorkMode | null;
  location: string | null;
  currency: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  payPeriod: PayPeriod | null;
  businessJustification: string | null;
  targetHireDate: string | null;
  costCenter: string | null;
  hiringManagerName: string | null;
  screeningQuestions: readonly ScreeningQuestion[];
  stages: readonly Stage[];
  criteria: readonly Criterion[];
}

export function evaluateJobSectionCompleteness(
  job: JobSectionsInput,
): JobSectionsCompleteness {
  const basicsMissing: string[] = [];
  if (!isNonEmptyText(job.title)) {
    basicsMissing.push("title");
  }
  if (!isNonEmptyText(job.department)) {
    basicsMissing.push("department");
  }
  if (job.employmentType === null) {
    basicsMissing.push("employmentType");
  }
  if (job.seniority === null) {
    basicsMissing.push("seniority");
  }
  if (job.headcount === null || job.headcount < 1) {
    basicsMissing.push("headcount");
  }

  const roleMissing: string[] = [];
  if (!isNonEmptyText(job.description)) {
    roleMissing.push("description");
  }
  if (!isNonEmptyText(job.responsibilities)) {
    roleMissing.push("responsibilities");
  }
  if (!isNonEmptyText(job.requirements)) {
    roleMissing.push("requirements");
  }

  const locationMissing: string[] = [];
  if (job.workMode === null) {
    locationMissing.push("workMode");
  } else if (
    (job.workMode === "onsite" || job.workMode === "hybrid") &&
    !isNonEmptyText(job.location)
  ) {
    locationMissing.push("location");
  }

  const compensationMissing: string[] = [];
  if (!isNonEmptyText(job.currency)) {
    compensationMissing.push("currency");
  }
  if (job.salaryMin === null) {
    compensationMissing.push("salaryMin");
  }
  if (job.salaryMax === null) {
    compensationMissing.push("salaryMax");
  }
  if (job.payPeriod === null) {
    compensationMissing.push("payPeriod");
  }

  const requisitionMissing: string[] = [];
  if (!isNonEmptyText(job.businessJustification)) {
    requisitionMissing.push("businessJustification");
  }
  if (!isNonEmptyText(job.targetHireDate)) {
    requisitionMissing.push("targetHireDate");
  }
  if (!isNonEmptyText(job.costCenter)) {
    requisitionMissing.push("costCenter");
  }

  const hiringTeamMissing: string[] = [];
  if (!isNonEmptyText(job.hiringManagerName)) {
    hiringTeamMissing.push("hiringManagerName");
  }

  const hiringProcessMissing: string[] = [];
  if (job.stages.length < 1) {
    hiringProcessMissing.push("stages");
  }

  const rubricMissing: string[] = [];
  if (job.criteria.length < 1) {
    rubricMissing.push("criteria");
  }

  return {
    basics: sectionResult(basicsMissing),
    role_details: sectionResult(roleMissing),
    location_work_mode: sectionResult(locationMissing),
    compensation: sectionResult(compensationMissing),
    requisition: sectionResult(requisitionMissing),
    hiring_team: sectionResult(hiringTeamMissing),
    candidate_form: sectionResult([]),
    hiring_process: sectionResult(hiringProcessMissing),
    evaluation_rubric: sectionResult(rubricMissing),
  };
}

export function isJobCompleteForOpen(job: Job): boolean {
  const sections = evaluateJobSectionCompleteness(job);
  return Object.values(sections).every(
    (section) => section.status === "complete",
  );
}

export type CreateDraftJobResult =
  | { ok: true; job: Job }
  | { ok: false; code: "invalid_input" };

export function createDraftJob(input: {
  title: string;
  createId: () => string;
  now: () => Date;
}): CreateDraftJobResult {
  const title = input.title.trim();
  if (title.length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  const id = input.createId();
  const createdAt = input.now();
  const stages = DEFAULT_STAGE_NAMES.map((name, position) => ({
    id: input.createId(),
    name,
    normalizedName: normalizeStageName(name),
    position,
  }));

  return {
    ok: true,
    job: {
      id,
      title,
      status: "draft",
      version: 1,
      createdAt,
      updatedAt: createdAt,
      configurationFrozenAt: null,
      sourcedFromTemplateId: null,
      sourcedFromJobId: null,
      stages,
      criteria: [],
      ...EMPTY_JOB_SECTION_FIELDS,
      screeningQuestions: [],
    },
  };
}

export function remintBlueprintCollections(
  blueprint: JobSectionBlueprint,
  createId: () => string,
): {
  screeningQuestions: ScreeningQuestion[];
  stages: Stage[];
  criteria: Criterion[];
} {
  const screeningQuestions = blueprint.screeningQuestions.map((question) => {
    if (question.kind === "single_choice") {
      const optionIdBySource = new Map<string, string>();
      const options = question.options.map((option) => {
        const newId = createId();
        optionIdBySource.set(option.id, newId);
        return { id: newId, label: option.label };
      });
      return {
        id: createId(),
        prompt: question.prompt,
        position: question.position,
        kind: "single_choice" as const,
        options,
        eliminatory: question.eliminatory,
        passingOptionIds: question.passingOptionIds.map((optionId) => {
          const reminted = optionIdBySource.get(optionId);
          if (reminted === undefined) {
            throw new Error(
              `passingOptionId ${optionId} missing from blueprint options`,
            );
          }
          return reminted;
        }),
      };
    }
    return {
      id: createId(),
      prompt: question.prompt,
      position: question.position,
      kind: "free_text" as const,
    };
  });

  const stageIdBySource = new Map<string, string>();
  const stages = blueprint.stages.map((stage) => {
    const newId = createId();
    stageIdBySource.set(stage.id, newId);
    return {
      id: newId,
      name: stage.name,
      normalizedName: stage.normalizedName,
      position: stage.position,
    };
  });

  const criteria = blueprint.criteria.map((criterion) => {
    const stageId = stageIdBySource.get(criterion.stageId);
    if (stageId === undefined) {
      throw new Error(
        `criterion stageId ${criterion.stageId} missing from blueprint stages`,
      );
    }
    return {
      id: createId(),
      stageId,
      name: criterion.name,
      normalizedName: criterion.normalizedName,
      description: criterion.description,
      position: criterion.position,
    };
  });

  return { screeningQuestions, stages, criteria };
}

export function createDraftJobFromBlueprint(input: {
  title: string;
  blueprint: JobSectionBlueprint;
  createId: () => string;
  now: () => Date;
  sourcedFromTemplateId?: string | null;
  sourcedFromJobId?: string | null;
}): CreateDraftJobResult {
  const title = input.title.trim();
  if (title.length === 0) {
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
    job: {
      id,
      title,
      status: "draft",
      version: 1,
      createdAt,
      updatedAt: createdAt,
      configurationFrozenAt: null,
      sourcedFromTemplateId: input.sourcedFromTemplateId ?? null,
      sourcedFromJobId: input.sourcedFromJobId ?? null,
      stages,
      criteria,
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
    },
  };
}

export type ReconfigureHiringProcessResult =
  | { ok: true; job: Job }
  | {
      ok: false;
      code:
        | "job_not_found"
        | "version_conflict"
        | "configuration_frozen"
        | "invalid_input"
        | "stage_has_criteria";
    };

export function reconfigureHiringProcess(input: {
  job: Job;
  expectedVersion: number;
  stages: ReadonlyArray<{ id?: string; name: string }>;
  createId: () => string;
  now: () => Date;
}): ReconfigureHiringProcessResult {
  if (input.job.configurationFrozenAt !== null) {
    return { ok: false, code: "configuration_frozen" };
  }

  if (input.expectedVersion !== input.job.version) {
    return { ok: false, code: "version_conflict" };
  }

  if (input.stages.length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  const existingById = new Map(
    input.job.stages.map((stage) => [stage.id, stage]),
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
  const removedStageIds = input.job.stages
    .map((stage) => stage.id)
    .filter((stageId) => !retainedIds.has(stageId));

  for (const stageId of removedStageIds) {
    const hasCriteria = input.job.criteria.some(
      (criterion) => criterion.stageId === stageId,
    );
    if (hasCriteria) {
      return { ok: false, code: "stage_has_criteria" };
    }
  }

  const nextCriteria = input.job.criteria.filter((criterion) =>
    retainedIds.has(criterion.stageId),
  );
  const updatedAt = input.now();

  return {
    ok: true,
    job: {
      ...input.job,
      version: input.job.version + 1,
      updatedAt,
      stages: nextStages,
      criteria: nextCriteria,
    },
  };
}

export type ReconfigureEvaluationRubricResult =
  | { ok: true; job: Job }
  | {
      ok: false;
      code:
        | "job_not_found"
        | "version_conflict"
        | "configuration_frozen"
        | "invalid_input";
    };

export function reconfigureEvaluationRubric(input: {
  job: Job;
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
}): ReconfigureEvaluationRubricResult {
  if (input.job.configurationFrozenAt !== null) {
    return { ok: false, code: "configuration_frozen" };
  }

  if (input.expectedVersion !== input.job.version) {
    return { ok: false, code: "version_conflict" };
  }

  const stageIds = new Set(input.job.stages.map((stage) => stage.id));
  const existingById = new Map(
    input.job.criteria.map((criterion) => [criterion.id, criterion]),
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
    job: {
      ...input.job,
      version: input.job.version + 1,
      updatedAt: input.now(),
      criteria: nextCriteria,
    },
  };
}

export type UpdateJobDetailsResult =
  | { ok: true; job: Job }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function updateJobDetails(input: {
  job: Job;
  expectedVersion: number;
  title?: string;
  description?: string;
  now: () => Date;
}): UpdateJobDetailsResult {
  if (input.expectedVersion !== input.job.version) {
    return { ok: false, code: "version_conflict" };
  }

  if (input.title === undefined && input.description === undefined) {
    return { ok: false, code: "invalid_input" };
  }

  const title =
    input.title === undefined ? input.job.title : input.title.trim();
  const description =
    input.description === undefined
      ? input.job.description
      : input.description.trim();

  if (title.length === 0) {
    return { ok: false, code: "invalid_input" };
  }
  if (description !== null && description.length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  return {
    ok: true,
    job: {
      ...input.job,
      title,
      description,
      version: input.job.version + 1,
      updatedAt: input.now(),
    },
  };
}

export type UpdateJobBasicsResult =
  | { ok: true; job: Job }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function updateJobBasics(input: {
  job: Job;
  expectedVersion: number;
  title: string;
  department: string;
  employmentType: EmploymentType;
  seniority: Seniority;
  headcount: number;
  now: () => Date;
}): UpdateJobBasicsResult {
  if (input.expectedVersion !== input.job.version) {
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
    job: {
      ...input.job,
      title,
      department,
      employmentType: input.employmentType,
      seniority: input.seniority,
      headcount: input.headcount,
      version: input.job.version + 1,
      updatedAt: input.now(),
    },
  };
}

export type UpdateJobRoleDetailsResult =
  | { ok: true; job: Job }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function updateJobRoleDetails(input: {
  job: Job;
  expectedVersion: number;
  description: string;
  responsibilities: string;
  requirements: string;
  niceToHaves?: string | null;
  now: () => Date;
}): UpdateJobRoleDetailsResult {
  if (input.expectedVersion !== input.job.version) {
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

  let niceToHaves = input.job.niceToHaves;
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
    job: {
      ...input.job,
      description,
      responsibilities,
      requirements,
      niceToHaves,
      version: input.job.version + 1,
      updatedAt: input.now(),
    },
  };
}

const ISO_4217_CURRENCY = /^[A-Z]{3}$/;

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

export type UpdateJobLocationWorkModeResult =
  | { ok: true; job: Job }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function updateJobLocationWorkMode(input: {
  job: Job;
  expectedVersion: number;
  workMode: WorkMode;
  location?: string | null;
  timezone?: string | null;
  now: () => Date;
}): UpdateJobLocationWorkModeResult {
  if (input.expectedVersion !== input.job.version) {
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

  let location = input.job.location;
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

  let timezone = input.job.timezone;
  if (timezoneInput.value !== undefined) {
    timezone = timezoneInput.value;
  }

  return {
    ok: true,
    job: {
      ...input.job,
      workMode: input.workMode,
      location,
      timezone,
      version: input.job.version + 1,
      updatedAt: input.now(),
    },
  };
}

export type UpdateJobCompensationResult =
  | { ok: true; job: Job }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function updateJobCompensation(input: {
  job: Job;
  expectedVersion: number;
  currency: string;
  salaryMin: number;
  salaryMax: number;
  payPeriod: PayPeriod;
  benefitsSummary?: string | null;
  now: () => Date;
}): UpdateJobCompensationResult {
  if (input.expectedVersion !== input.job.version) {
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

  let benefitsSummary = input.job.benefitsSummary;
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
    job: {
      ...input.job,
      currency,
      salaryMin: input.salaryMin,
      salaryMax: input.salaryMax,
      payPeriod: input.payPeriod,
      benefitsSummary,
      version: input.job.version + 1,
      updatedAt: input.now(),
    },
  };
}

export type UpdateJobRequisitionResult =
  | { ok: true; job: Job }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function updateJobRequisition(input: {
  job: Job;
  expectedVersion: number;
  businessJustification: string;
  targetHireDate: string;
  costCenter: string;
  now: () => Date;
}): UpdateJobRequisitionResult {
  if (input.expectedVersion !== input.job.version) {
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
    job: {
      ...input.job,
      businessJustification,
      targetHireDate,
      costCenter,
      version: input.job.version + 1,
      updatedAt: input.now(),
    },
  };
}

export type UpdateJobHiringTeamResult =
  | { ok: true; job: Job }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function updateJobHiringTeam(input: {
  job: Job;
  expectedVersion: number;
  hiringManagerName: string;
  backupRecruiterNote?: string | null;
  now: () => Date;
}): UpdateJobHiringTeamResult {
  if (input.expectedVersion !== input.job.version) {
    return { ok: false, code: "version_conflict" };
  }

  const hiringManagerName = input.hiringManagerName.trim();
  if (hiringManagerName.length === 0) {
    return { ok: false, code: "invalid_input" };
  }

  let backupRecruiterNote = input.job.backupRecruiterNote;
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
    job: {
      ...input.job,
      hiringManagerName,
      backupRecruiterNote,
      version: input.job.version + 1,
      updatedAt: input.now(),
    },
  };
}

export type UpdateJobCandidateFormResult =
  | { ok: true; job: Job }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function normalizeScreeningQuestions(
  inputs: ReadonlyArray<ScreeningQuestionInput>,
  createId: () => string,
): { ok: true; questions: ScreeningQuestion[] } | { ok: false } {
  const screeningQuestions: ScreeningQuestion[] = [];
  for (const [position, question] of inputs.entries()) {
    const prompt = question.prompt.trim();
    if (prompt.length === 0) {
      return { ok: false };
    }

    if (question.kind !== "single_choice") {
      screeningQuestions.push({
        id: createId(),
        prompt,
        position,
        kind: "free_text",
      });
      continue;
    }

    if (question.options.length < 2) {
      return { ok: false };
    }

    const optionIds = new Set<string>();
    const options: ScreeningQuestionOption[] = [];
    for (const option of question.options) {
      const label = option.label.trim();
      if (label.length === 0 || optionIds.has(option.id)) {
        return { ok: false };
      }
      optionIds.add(option.id);
      options.push({ id: option.id, label });
    }

    const eliminatory = question.eliminatory === true;
    const passingOptionIds = question.passingOptionIds ?? [];
    if (eliminatory) {
      if (passingOptionIds.length === 0) {
        return { ok: false };
      }
      for (const optionId of passingOptionIds) {
        if (!optionIds.has(optionId)) {
          return { ok: false };
        }
      }
    } else if (passingOptionIds.length > 0) {
      return { ok: false };
    }

    screeningQuestions.push({
      id: createId(),
      prompt,
      position,
      kind: "single_choice",
      options,
      eliminatory,
      passingOptionIds: eliminatory ? [...passingOptionIds] : [],
    });
  }

  return { ok: true, questions: screeningQuestions };
}

export function updateJobCandidateForm(input: {
  job: Job;
  expectedVersion: number;
  screeningQuestions: ReadonlyArray<ScreeningQuestionInput>;
  createId: () => string;
  now: () => Date;
}): UpdateJobCandidateFormResult {
  if (input.expectedVersion !== input.job.version) {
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
    job: {
      ...input.job,
      screeningQuestions: normalized.questions,
      version: input.job.version + 1,
      updatedAt: input.now(),
    },
  };
}

export type JobStatusTransitionResult =
  | { ok: true; job: Job }
  | {
      ok: false;
      code:
        | "version_conflict"
        | "invalid_status_transition"
        | "job_incomplete"
        | "past_target_hire_date";
    };

function openCalendarDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function isTargetHireDateOnOrAfterOpen(
  targetHireDate: string,
  now: Date,
): boolean {
  return targetHireDate >= openCalendarDate(now);
}

function transitionJobStatus(input: {
  job: Job;
  expectedVersion: number;
  from: JobStatus;
  to: JobStatus;
  now: () => Date;
}): JobStatusTransitionResult {
  if (input.expectedVersion !== input.job.version) {
    return { ok: false, code: "version_conflict" };
  }

  if (input.job.status !== input.from) {
    return { ok: false, code: "invalid_status_transition" };
  }

  return {
    ok: true,
    job: {
      ...input.job,
      status: input.to,
      version: input.job.version + 1,
      updatedAt: input.now(),
    },
  };
}

export function openJob(input: {
  job: Job;
  expectedVersion: number;
  now: () => Date;
}): JobStatusTransitionResult {
  if (input.expectedVersion !== input.job.version) {
    return { ok: false, code: "version_conflict" };
  }

  if (input.job.status !== "draft") {
    return { ok: false, code: "invalid_status_transition" };
  }

  if (!isJobCompleteForOpen(input.job)) {
    return { ok: false, code: "job_incomplete" };
  }

  const now = input.now();
  if (
    input.job.targetHireDate !== null &&
    !isTargetHireDateOnOrAfterOpen(input.job.targetHireDate, now)
  ) {
    return { ok: false, code: "past_target_hire_date" };
  }

  return {
    ok: true,
    job: {
      ...input.job,
      status: "open",
      version: input.job.version + 1,
      updatedAt: now,
    },
  };
}

export function closeJob(input: {
  job: Job;
  expectedVersion: number;
  now: () => Date;
}): JobStatusTransitionResult {
  return transitionJobStatus({
    ...input,
    from: "open",
    to: "closed",
  });
}

export function reopenJob(input: {
  job: Job;
  expectedVersion: number;
  now: () => Date;
}): JobStatusTransitionResult {
  return transitionJobStatus({
    ...input,
    from: "closed",
    to: "open",
  });
}

/** Test/seed helper: fill mandatory Job Section fields so a draft can open. */
export function withMandatoryJobSectionsComplete(
  job: Job,
  createId: () => string,
): Job {
  const screeningStage = job.stages[0];
  if (screeningStage === undefined) {
    throw new Error("Job must have at least one Stage");
  }

  return {
    ...job,
    department: job.department ?? "Engineering",
    employmentType: job.employmentType ?? "full_time",
    seniority: job.seniority ?? "senior",
    headcount: job.headcount ?? 1,
    description: job.description ?? "Synthetic role description.",
    responsibilities: job.responsibilities ?? "Own delivery.",
    requirements: job.requirements ?? "Relevant experience.",
    workMode: job.workMode ?? "remote",
    currency: job.currency ?? "BRL",
    salaryMin: job.salaryMin ?? 10000,
    salaryMax: job.salaryMax ?? 20000,
    payPeriod: job.payPeriod ?? "monthly",
    businessJustification: job.businessJustification ?? "Growth hire.",
    targetHireDate: job.targetHireDate ?? "2099-01-01",
    costCenter: job.costCenter ?? "ENG-100",
    hiringManagerName: job.hiringManagerName ?? "Hiring Manager",
    screeningQuestions:
      job.screeningQuestions.length > 0
        ? job.screeningQuestions
        : [
            {
              id: createId(),
              prompt: "Você está disponível para esta vaga?",
              position: 0,
              kind: "free_text",
            },
          ],
    criteria:
      job.criteria.length > 0
        ? job.criteria
        : [
            {
              id: createId(),
              stageId: screeningStage.id,
              name: "Alinhamento inicial",
              normalizedName: "alinhamento inicial",
              description: "Critério sintético de triagem",
              position: 0,
            },
          ],
  };
}
