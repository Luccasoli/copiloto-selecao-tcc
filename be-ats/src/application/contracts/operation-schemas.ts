import type { TSchema } from "@sinclair/typebox";

import "./typebox-formats.js";

import {
  AddApplicationNoteCommandSchema,
  CloseJobCommandSchema,
  CreateApplicationCommandSchema,
  CreateCandidateApplicationCommandSchema,
  CreateCandidateCommandSchema,
  CreateJobCommandSchema,
  CreateJobFromTemplateCommandSchema,
  CreateJobTemplateCommandSchema,
  CreateJobTemplateFromJobCommandSchema,
  DuplicateJobCommandSchema,
  HireApplicationCommandSchema,
  MoveApplicationCommandSchema,
  OpenJobCommandSchema,
  ReconfigureEvaluationRubricCommandSchema,
  ReconfigureHiringProcessCommandSchema,
  ReconfigureJobTemplateEvaluationRubricCommandSchema,
  ReconfigureJobTemplateHiringProcessCommandSchema,
  RecordInterviewCommandSchema,
  RejectApplicationCommandSchema,
  ReopenApplicationCommandSchema,
  ReopenJobCommandSchema,
  RequestCandidateAccessCommandSchema,
  RevokeCandidateAccessSessionCommandSchema,
  SubmitEvaluationCommandSchema,
  UpdateCandidateCommandSchema,
  UpdateJobBasicsCommandSchema,
  UpdateJobCandidateFormCommandSchema,
  UpdateJobCompensationCommandSchema,
  UpdateJobDetailsCommandSchema,
  UpdateJobHiringTeamCommandSchema,
  UpdateJobLocationWorkModeCommandSchema,
  UpdateJobRequisitionCommandSchema,
  UpdateJobRoleDetailsCommandSchema,
  UpdateJobTemplateBasicsCommandSchema,
  UpdateJobTemplateCandidateFormCommandSchema,
  UpdateJobTemplateCompensationCommandSchema,
  UpdateJobTemplateHiringTeamCommandSchema,
  UpdateJobTemplateLocationWorkModeCommandSchema,
  UpdateJobTemplateRequisitionCommandSchema,
  UpdateJobTemplateRoleDetailsCommandSchema,
  VerifyCandidateAccessCommandSchema,
  WithdrawApplicationCommandSchema,
  type Command,
} from "./commands.js";
import {
  GetApplicationQuerySchema,
  GetCandidateQuerySchema,
  GetJobApplyProjectionQuerySchema,
  GetJobQuerySchema,
  GetJobTemplateQuerySchema,
  GetMyApplicationQuerySchema,
  ListApplicationsQuerySchema,
  ListAuditEntriesQuerySchema,
  ListCandidatesQuerySchema,
  ListJobsQuerySchema,
  ListJobTemplatesQuerySchema,
  ListMyApplicationsQuerySchema,
  SuggestEvaluationRubricQuerySchema,
  SuggestJobSourcesQuerySchema,
  type QueryRequest,
} from "./queries.js";

export const COMMAND_SCHEMAS = {
  createJob: CreateJobCommandSchema,
  createJobTemplate: CreateJobTemplateCommandSchema,
  createJobFromTemplate: CreateJobFromTemplateCommandSchema,
  createJobTemplateFromJob: CreateJobTemplateFromJobCommandSchema,
  duplicateJob: DuplicateJobCommandSchema,
  updateJobTemplateBasics: UpdateJobTemplateBasicsCommandSchema,
  updateJobTemplateRoleDetails: UpdateJobTemplateRoleDetailsCommandSchema,
  updateJobTemplateLocationWorkMode:
    UpdateJobTemplateLocationWorkModeCommandSchema,
  updateJobTemplateCompensation: UpdateJobTemplateCompensationCommandSchema,
  updateJobTemplateRequisition: UpdateJobTemplateRequisitionCommandSchema,
  updateJobTemplateHiringTeam: UpdateJobTemplateHiringTeamCommandSchema,
  updateJobTemplateCandidateForm: UpdateJobTemplateCandidateFormCommandSchema,
  reconfigureJobTemplateHiringProcess:
    ReconfigureJobTemplateHiringProcessCommandSchema,
  reconfigureJobTemplateEvaluationRubric:
    ReconfigureJobTemplateEvaluationRubricCommandSchema,
  reconfigureHiringProcess: ReconfigureHiringProcessCommandSchema,
  reconfigureEvaluationRubric: ReconfigureEvaluationRubricCommandSchema,
  updateJobDetails: UpdateJobDetailsCommandSchema,
  updateJobBasics: UpdateJobBasicsCommandSchema,
  updateJobRoleDetails: UpdateJobRoleDetailsCommandSchema,
  updateJobLocationWorkMode: UpdateJobLocationWorkModeCommandSchema,
  updateJobCompensation: UpdateJobCompensationCommandSchema,
  updateJobRequisition: UpdateJobRequisitionCommandSchema,
  updateJobHiringTeam: UpdateJobHiringTeamCommandSchema,
  updateJobCandidateForm: UpdateJobCandidateFormCommandSchema,
  openJob: OpenJobCommandSchema,
  closeJob: CloseJobCommandSchema,
  reopenJob: ReopenJobCommandSchema,
  createCandidate: CreateCandidateCommandSchema,
  updateCandidate: UpdateCandidateCommandSchema,
  createApplication: CreateApplicationCommandSchema,
  createCandidateApplication: CreateCandidateApplicationCommandSchema,
  moveApplication: MoveApplicationCommandSchema,
  hireApplication: HireApplicationCommandSchema,
  rejectApplication: RejectApplicationCommandSchema,
  withdrawApplication: WithdrawApplicationCommandSchema,
  reopenApplication: ReopenApplicationCommandSchema,
  submitEvaluation: SubmitEvaluationCommandSchema,
  recordInterview: RecordInterviewCommandSchema,
  addApplicationNote: AddApplicationNoteCommandSchema,
  requestCandidateAccess: RequestCandidateAccessCommandSchema,
  verifyCandidateAccess: VerifyCandidateAccessCommandSchema,
  revokeCandidateAccessSession: RevokeCandidateAccessSessionCommandSchema,
} as const satisfies Record<Command["type"], TSchema>;

export const QUERY_SCHEMAS = {
  listJobs: ListJobsQuerySchema,
  getJob: GetJobQuerySchema,
  getJobApplyProjection: GetJobApplyProjectionQuerySchema,
  listJobTemplates: ListJobTemplatesQuerySchema,
  getJobTemplate: GetJobTemplateQuerySchema,
  listCandidates: ListCandidatesQuerySchema,
  getCandidate: GetCandidateQuerySchema,
  listApplications: ListApplicationsQuerySchema,
  getApplication: GetApplicationQuerySchema,
  listMyApplications: ListMyApplicationsQuerySchema,
  getMyApplication: GetMyApplicationQuerySchema,
  listAuditEntries: ListAuditEntriesQuerySchema,
  suggestJobSources: SuggestJobSourcesQuerySchema,
  suggestEvaluationRubric: SuggestEvaluationRubricQuerySchema,
} as const satisfies Record<QueryRequest["type"], TSchema>;

export type CommandType = keyof typeof COMMAND_SCHEMAS;
export type QueryType = keyof typeof QUERY_SCHEMAS;

export function isCommandType(name: string): name is CommandType {
  return Object.hasOwn(COMMAND_SCHEMAS, name);
}

export function isQueryType(name: string): name is QueryType {
  return Object.hasOwn(QUERY_SCHEMAS, name);
}
