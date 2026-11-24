// Domain types for the ATS Recruiter Portal (mock-only).
// Field names mirror the (future) backend shape in camelCase English.

export type JobStatus = "draft" | "open" | "closed";

export type EmploymentType = "full_time" | "part_time" | "contract" | "intern";
export type Seniority = "junior" | "mid" | "senior" | "staff" | "principal";
export type WorkMode = "onsite" | "hybrid" | "remote";
export type PayPeriod = "hourly" | "monthly" | "yearly";

export type SectionKey =
  | "basics"
  | "role_details"
  | "location_work_mode"
  | "compensation"
  | "requisition"
  | "hiring_team"
  | "candidate_form"
  | "hiring_process"
  | "evaluation_rubric";

export interface SectionState {
  status: "complete" | "incomplete";
  missingFields: string[];
}

export type ScreeningQuestionKind = "free_text" | "single_choice";

export interface ScreeningOption {
  id: string;
  label: string;
}

export interface ScreeningQuestionBase {
  id: string;
  prompt: string;
  position: number;
}

export interface FreeTextScreeningQuestion extends ScreeningQuestionBase {
  kind: "free_text";
}

export interface SingleChoiceScreeningQuestion extends ScreeningQuestionBase {
  kind: "single_choice";
  options: ScreeningOption[];
  eliminatory: boolean;
  passingOptionIds?: string[];
}

export type ScreeningQuestion = FreeTextScreeningQuestion | SingleChoiceScreeningQuestion;

export interface Stage {
  id: string;
  name: string;
}

export interface Criterion {
  id: string;
  name: string;
  description: string;
  stageId: string;
}

export interface Job {
  id: string;
  title: string;
  status: JobStatus;

  department?: string;
  employmentType?: EmploymentType;
  seniority?: Seniority;
  headcount?: number;

  description?: string;
  responsibilities?: string;
  requirements?: string;
  niceToHaves?: string;

  workMode?: WorkMode;
  location?: string;
  timezone?: string;

  currency?: string;
  salaryMin?: number;
  salaryMax?: number;
  payPeriod?: PayPeriod;
  benefitsSummary?: string;

  businessJustification?: string;
  targetHireDate?: string;
  costCenter?: string;

  hiringManagerName?: string;
  backupRecruiterNote?: string;

  screeningQuestions: ScreeningQuestion[];
  stages: Stage[];
  criteria: Criterion[];

  jobSections: Record<SectionKey, SectionState>;

  sourcedFromTemplateId?: string | null;
  sourcedFromJobId?: string | null;

  createdAt: string;
  updatedAt: string;
}

/** Catalog row from listJobs — enough for indexes, not the edit aggregate. */
export interface JobCatalogItem {
  id: string;
  title: string;
  status: JobStatus;
  department?: string;
  applicationCount: number;
  jobSections: Record<SectionKey, SectionState>;
}

// Blueprint aggregate: catalog record used to materialize new Jobs.
// Has no JobStatus, no Applications. Editing a template never rewrites
// existing Jobs (copy-by-value on materialization).
export interface JobTemplate {
  id: string;
  name: string; // catalog name (obligatory; create-only in OpenAPI)

  /** Blueprint title stored by be-ats Basics; materialization uses a caller-supplied Job title. */
  title?: string;

  department?: string;
  employmentType?: EmploymentType;
  seniority?: Seniority;
  headcount?: number;

  description?: string;
  responsibilities?: string;
  requirements?: string;
  niceToHaves?: string;

  workMode?: WorkMode;
  location?: string;
  timezone?: string;

  currency?: string;
  salaryMin?: number;
  salaryMax?: number;
  payPeriod?: PayPeriod;
  benefitsSummary?: string;

  businessJustification?: string;
  costCenter?: string;
  /** Round-tripped for OpenAPI section PUTs; cleared on materialization. */
  targetHireDate?: string;
  /** Round-tripped for OpenAPI section PUTs; cleared on materialization. */
  hiringManagerName?: string;

  backupRecruiterNote?: string;

  screeningQuestions: ScreeningQuestion[];
  stages: Stage[];
  criteria: Criterion[];

  jobSections: Record<SectionKey, SectionState>;

  createdAt: string;
  updatedAt: string;
}

/** Catalog row from listJobTemplates — enough for indexes, not the edit aggregate. */
export interface JobTemplateCatalogItem {
  id: string;
  name: string;
  title?: string;
  department?: string;
  jobSections: Record<SectionKey, SectionState>;
}

export interface Actor {
  id: string;
  name: string;
}

// ---------- Candidates & Applications ----------

export interface Candidate {
  id: string;
  name: string;
  email: string; // stored normalized (trim + lower)
  createdAt: string;
  updatedAt: string;
}

/** Catalog row from listCandidates — enough for indexes, not the edit aggregate. */
export interface CandidateCatalogItem {
  id: string;
  name: string;
  email: string;
  applicationCount: number;
}

export type ApplicationStatus = "active" | "hired" | "rejected" | "withdrawn";

export type ScreeningAnswer =
  { questionId: string; text: string } | { questionId: string; optionId: string };

export interface StageTransition {
  id: string;
  fromStageId: string;
  toStageId: string;
  justification: string;
  actorId: string;
  at: string;
}

export type ApplicationDecisionKind =
  "stage_move" | "hire" | "reject" | "withdraw" | "reopen" | "screening_knockout";

export interface ApplicationDecision {
  id: string;
  kind: ApplicationDecisionKind;
  justification: string;
  actorId: string;
  at: string;
}

export type EvaluationRecommendation = "strong_no" | "no" | "yes" | "strong_yes";

export interface EvaluationResponse {
  criterionId: string;
  score: number;
  evidence: string;
}

/** Official ATS Evaluation (history item from getApplication). */
export interface Evaluation {
  id: string;
  stageId: string;
  actorId: string;
  recommendation: EvaluationRecommendation;
  responses: EvaluationResponse[];
  supersedesEvaluationId: string | null;
  recordedAt: string;
}

export interface Application {
  id: string;
  candidateId: string;
  jobId: string;
  resumeSnapshot: string; // immutable after create
  screeningAnswers: ScreeningAnswer[];
  status: ApplicationStatus;
  currentStageId: string;
  stageTransitions: StageTransition[]; // immutable entries
  decisions: ApplicationDecision[]; // immutable entries
  evaluations: Evaluation[]; // immutable entries from ATS
  createdAt: string;
  updatedAt: string;
}

/** Catalog row from listApplications — enough for indexes, not the detail aggregate. */
export interface ApplicationCatalogItem {
  id: string;
  candidateId: string;
  jobId: string;
  status: ApplicationStatus;
  currentStageId: string;
  currentStageName: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
}

export const SECTION_ORDER: SectionKey[] = [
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

export const SECTION_LABELS: Record<SectionKey, string> = {
  basics: "Básicos",
  role_details: "Detalhes da função",
  location_work_mode: "Local e modo de trabalho",
  compensation: "Remuneração",
  requisition: "Requisição",
  hiring_team: "Time de contratação",
  candidate_form: "Formulário do candidato",
  hiring_process: "Processo seletivo",
  evaluation_rubric: "Rubrica de avaliação",
};

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  draft: "Rascunho",
  open: "Aberta",
  closed: "Fechada",
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  active: "Ativa",
  hired: "Contratada",
  rejected: "Reprovada",
  withdrawn: "Desistiu",
};

export const EVALUATION_RECOMMENDATION_LABELS: Record<EvaluationRecommendation, string> = {
  strong_no: "Forte não",
  no: "Não",
  yes: "Sim",
  strong_yes: "Forte sim",
};

export const SCREENING_KNOCKOUT_JUSTIFICATION =
  "Eliminação na triagem: resposta eliminatória fora do conjunto aprovado.";

/** Rótulos em português dos valores de seção (o valor gravado não muda). */
export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: "Tempo integral",
  part_time: "Meio período",
  contract: "Contrato",
  intern: "Estágio",
};

export const SENIORITY_LABELS: Record<Seniority, string> = {
  junior: "Júnior",
  mid: "Pleno",
  senior: "Sênior",
  staff: "Staff",
  principal: "Principal",
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  onsite: "Presencial",
  hybrid: "Híbrido",
  remote: "Remoto",
};

export const PAY_PERIOD_LABELS: Record<PayPeriod, string> = {
  hourly: "por hora",
  monthly: "por mês",
  yearly: "por ano",
};
