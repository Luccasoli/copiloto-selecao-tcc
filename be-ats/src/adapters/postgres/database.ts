import { Kysely, PostgresDialect, type ColumnType } from "kysely";
import { Pool } from "pg";

interface AtsRuntimeTable {
  id: number;
  schema_version: string;
  migrated_at: ColumnType<Date, Date | undefined, never>;
}

interface ActorsTable {
  id: string;
  type: "recruiter" | "automation";
  display_name: string;
  active: boolean;
  created_at: ColumnType<Date, Date, never>;
}

interface ActorTokenHashesTable {
  token_hash: string;
  actor_id: string;
}

interface AutomationAllowedOperationsTable {
  actor_id: string;
  operation_name: string;
}

interface AuditEntriesTable {
  operation_id: string;
  occurred_at: ColumnType<Date, Date, never>;
  operation_name: string;
  operation_version: number;
  actor_id: string;
  delegated_recruiter_id: string | null;
  correlation_id: string;
  causation_id: string | null;
  result: "succeeded" | "rejected";
  rejection_code: string | null;
  payload: unknown;
}

interface AuditEntryResourcesTable {
  operation_id: string;
  resource_type: string;
  resource_id: string;
}

interface JobsTable {
  id: string;
  title: string;
  description: string | null;
  status: "draft" | "open" | "closed";
  version: number;
  created_at: ColumnType<Date, Date, never>;
  updated_at: ColumnType<Date, Date, Date>;
  configuration_frozen_at: ColumnType<
    Date | null,
    Date | null | undefined,
    Date | null
  >;
  sourced_from_template_id: string | null;
  sourced_from_job_id: string | null;
  department: string | null;
  employment_type:
    | "full_time"
    | "part_time"
    | "contract"
    | "intern"
    | null;
  seniority: "junior" | "mid" | "senior" | "staff" | "principal" | null;
  headcount: number | null;
  responsibilities: string | null;
  requirements: string | null;
  nice_to_haves: string | null;
  work_mode: "onsite" | "hybrid" | "remote" | null;
  location: string | null;
  timezone: string | null;
  currency: string | null;
  salary_min: number | null;
  salary_max: number | null;
  pay_period: "hourly" | "monthly" | "yearly" | null;
  benefits_summary: string | null;
  business_justification: string | null;
  target_hire_date: string | null;
  cost_center: string | null;
  hiring_manager_name: string | null;
  backup_recruiter_note: string | null;
}

interface ScreeningQuestionsTable {
  id: string;
  job_id: string;
  prompt: string;
  position: number;
  kind: "free_text" | "single_choice";
  options: unknown;
  eliminatory: boolean;
  passing_option_ids: string[];
}

interface StagesTable {
  id: string;
  job_id: string;
  name: string;
  normalized_name: string;
  position: number;
}

interface CriteriaTable {
  id: string;
  job_id: string;
  stage_id: string;
  name: string;
  normalized_name: string;
  description: string;
  position: number;
}

interface CandidatesTable {
  id: string;
  name: string;
  normalized_name: string;
  email: string;
  normalized_email: string;
  version: number;
  created_at: ColumnType<Date, Date, never>;
  updated_at: ColumnType<Date, Date, Date>;
}

interface CandidateAccessChallengesTable {
  id: string;
  email: string;
  normalized_email: string;
  token_hash: string;
  expires_at: ColumnType<Date, Date, never>;
  created_at: ColumnType<Date, Date, never>;
}

interface CandidateAccessSessionsTable {
  id: string;
  candidate_id: string;
  token_hash: string;
  expires_at: ColumnType<Date, Date, never>;
  created_at: ColumnType<Date, Date, never>;
  revoked_at: ColumnType<Date | null, Date | null | undefined, Date | null>;
}

interface ApplicationsTable {
  id: string;
  candidate_id: string;
  job_id: string;
  current_stage_id: string;
  resume_snapshot: string;
  status: "active" | "hired" | "rejected" | "withdrawn";
  screening_answers: unknown;
  version: number;
  created_at: ColumnType<Date, Date, never>;
  updated_at: ColumnType<Date, Date, Date>;
}

interface EvaluationsTable {
  id: string;
  application_id: string;
  job_id: string;
  stage_id: string;
  actor_id: string;
  recommendation: "strong_no" | "no" | "yes" | "strong_yes";
  supersedes_evaluation_id: string | null;
  recorded_at: ColumnType<Date, Date, never>;
}

interface EvaluationResponsesTable {
  evaluation_id: string;
  criterion_id: string;
  job_id: string;
  stage_id: string;
  score: number;
  evidence: string;
}

interface StageTransitionsTable {
  id: string;
  application_id: string;
  job_id: string;
  from_stage_id: string;
  to_stage_id: string;
  actor_id: string;
  occurred_at: ColumnType<Date, Date, never>;
}

interface ApplicationDecisionsTable {
  id: string;
  application_id: string;
  kind: "stage_move" | "hire" | "reject" | "withdraw" | "reopen" | "screening_knockout";
  justification: string;
  actor_id: string;
  occurred_at: ColumnType<Date, Date, never>;
  stage_transition_id: string | null;
}

interface ApplicationDecisionCitedEvaluationsTable {
  decision_id: string;
  evaluation_id: string;
}

interface InterviewRecordsTable {
  id: string;
  application_id: string;
  job_id: string;
  stage_id: string;
  actor_id: string;
  summary: string;
  occurred_at: ColumnType<Date, Date, never>;
  recorded_at: ColumnType<Date, Date, never>;
}

interface InterviewParticipantSnapshotsTable {
  interview_record_id: string;
  position: number;
  name: string;
  role: "candidate" | "interviewer" | "other";
  actor_id: string | null;
}

interface ApplicationNotesTable {
  id: string;
  application_id: string;
  job_id: string;
  stage_id: string | null;
  actor_id: string;
  text: string;
  recorded_at: ColumnType<Date, Date, never>;
}

interface IdempotencyRecordsTable {
  actor_id: string;
  idempotency_key: string;
  fingerprint: string;
  expires_at: ColumnType<Date, Date, never>;
  result_envelope: unknown;
}

interface JobTemplatesTable {
  id: string;
  name: string;
  version: number;
  created_at: ColumnType<Date, Date, never>;
  updated_at: ColumnType<Date, Date, Date>;
  title: string | null;
  description: string | null;
  department: string | null;
  employment_type:
    | "full_time"
    | "part_time"
    | "contract"
    | "intern"
    | null;
  seniority: "junior" | "mid" | "senior" | "staff" | "principal" | null;
  headcount: number | null;
  responsibilities: string | null;
  requirements: string | null;
  nice_to_haves: string | null;
  work_mode: "onsite" | "hybrid" | "remote" | null;
  location: string | null;
  timezone: string | null;
  currency: string | null;
  salary_min: number | null;
  salary_max: number | null;
  pay_period: "hourly" | "monthly" | "yearly" | null;
  benefits_summary: string | null;
  business_justification: string | null;
  target_hire_date: string | null;
  cost_center: string | null;
  hiring_manager_name: string | null;
  backup_recruiter_note: string | null;
}

interface JobTemplateStagesTable {
  id: string;
  job_template_id: string;
  name: string;
  normalized_name: string;
  position: number;
}

interface JobTemplateCriteriaTable {
  id: string;
  job_template_id: string;
  stage_id: string;
  name: string;
  normalized_name: string;
  description: string;
  position: number;
}

interface JobTemplateScreeningQuestionsTable {
  id: string;
  job_template_id: string;
  prompt: string;
  position: number;
  kind: "free_text" | "single_choice";
  options: unknown;
  eliminatory: boolean;
  passing_option_ids: string[];
}

export interface DatabaseSchema {
  ats_runtime: AtsRuntimeTable;
  actors: ActorsTable;
  actor_token_hashes: ActorTokenHashesTable;
  automation_allowed_operations: AutomationAllowedOperationsTable;
  audit_entries: AuditEntriesTable;
  audit_entry_resources: AuditEntryResourcesTable;
  jobs: JobsTable;
  stages: StagesTable;
  criteria: CriteriaTable;
  screening_questions: ScreeningQuestionsTable;
  job_templates: JobTemplatesTable;
  job_template_stages: JobTemplateStagesTable;
  job_template_criteria: JobTemplateCriteriaTable;
  job_template_screening_questions: JobTemplateScreeningQuestionsTable;
  candidates: CandidatesTable;
  candidate_access_challenges: CandidateAccessChallengesTable;
  candidate_access_sessions: CandidateAccessSessionsTable;
  applications: ApplicationsTable;
  evaluations: EvaluationsTable;
  evaluation_responses: EvaluationResponsesTable;
  stage_transitions: StageTransitionsTable;
  application_decisions: ApplicationDecisionsTable;
  application_decision_cited_evaluations: ApplicationDecisionCitedEvaluationsTable;
  interview_records: InterviewRecordsTable;
  interview_participant_snapshots: InterviewParticipantSnapshotsTable;
  application_notes: ApplicationNotesTable;
  idempotency_records: IdempotencyRecordsTable;
}

export type AtsDatabase = Kysely<DatabaseSchema>;

export function createPostgresDatabase(connectionString: string): AtsDatabase {
  return new Kysely<DatabaseSchema>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString,
        max: 10,
        connectionTimeoutMillis: 2_000,
      }),
    }),
  });
}
