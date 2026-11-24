import type {
  Criterion,
  Job,
  ScreeningQuestion,
  Stage,
} from "../../domain/jobs/job.js";
import { mapScreeningQuestionRow } from "./screening-question-mapper.js";

type JobRow = {
  id: string;
  title: string;
  description: string | null;
  status: Job["status"];
  version: number;
  created_at: Date;
  updated_at: Date;
  configuration_frozen_at: Date | null;
  sourced_from_template_id: string | null;
  sourced_from_job_id: string | null;
  department: string | null;
  employment_type: Job["employmentType"];
  seniority: Job["seniority"];
  headcount: number | null;
  responsibilities: string | null;
  requirements: string | null;
  nice_to_haves: string | null;
  work_mode: Job["workMode"];
  location: string | null;
  timezone: string | null;
  currency: string | null;
  salary_min: number | null;
  salary_max: number | null;
  pay_period: Job["payPeriod"];
  benefits_summary: string | null;
  business_justification: string | null;
  target_hire_date: string | null;
  cost_center: string | null;
  hiring_manager_name: string | null;
  backup_recruiter_note: string | null;
};

type StageRow = {
  id: string;
  name: string;
  normalized_name: string;
  position: number;
};

type CriterionRow = {
  id: string;
  stage_id: string;
  name: string;
  normalized_name: string;
  description: string;
  position: number;
};

type ScreeningQuestionRow = {
  id: string;
  prompt: string;
  position: number;
  kind: "free_text" | "single_choice";
  options: unknown;
  eliminatory: boolean;
  passing_option_ids: string[];
};

export function mapJobRow(input: {
  row: JobRow;
  stageRows: StageRow[];
  criterionRows: CriterionRow[];
  screeningRows: ScreeningQuestionRow[];
}): Job {
  const stages: Stage[] = input.stageRows.map((stage) => ({
    id: stage.id,
    name: stage.name,
    normalizedName: stage.normalized_name,
    position: stage.position,
  }));

  const criteria: Criterion[] = input.criterionRows.map((criterion) => ({
    id: criterion.id,
    stageId: criterion.stage_id,
    name: criterion.name,
    normalizedName: criterion.normalized_name,
    description: criterion.description,
    position: criterion.position,
  }));

  const screeningQuestions: ScreeningQuestion[] = input.screeningRows.map(
    mapScreeningQuestionRow,
  );

  const row = input.row;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    configurationFrozenAt: row.configuration_frozen_at,
    sourcedFromTemplateId: row.sourced_from_template_id,
    sourcedFromJobId: row.sourced_from_job_id,
    stages,
    criteria,
    department: row.department,
    employmentType: row.employment_type,
    seniority: row.seniority,
    headcount: row.headcount,
    responsibilities: row.responsibilities,
    requirements: row.requirements,
    niceToHaves: row.nice_to_haves,
    workMode: row.work_mode,
    location: row.location,
    timezone: row.timezone,
    currency: row.currency,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    payPeriod: row.pay_period,
    benefitsSummary: row.benefits_summary,
    businessJustification: row.business_justification,
    targetHireDate: row.target_hire_date,
    costCenter: row.cost_center,
    hiringManagerName: row.hiring_manager_name,
    backupRecruiterNote: row.backup_recruiter_note,
    screeningQuestions,
  };
}
