import type { ApplicationContext } from "./contracts/context.js";
import type {
  ApplicationDetailRepresentation,
  ApplicationNoteRepresentation,
  ApplicationRepresentation,
  ApplicationStatusChangeRepresentation,
  CandidateAccessChallengeRepresentation,
  CandidateAccessSessionRepresentation,
  CandidateAccessSessionRevocationRepresentation,
  CandidateApplicationRepresentation,
  CandidateRepresentation,
  Command,
  EvaluationRepresentation,
  InterviewRepresentation,
  JobRepresentation,
  JobTemplateRepresentation,
  MoveApplicationRepresentation,
} from "./contracts/commands.js";
import type {
  ApplicationListPage,
  AuditListPage,
  CandidateApplicationListPage,
  CandidateListPage,
  JobApplyProjection,
  JobListPage,
  JobTemplateListPage,
  QueryRequest,
} from "./contracts/queries.js";

export type QuerySuccess<T> = {
  outcome: "succeeded";
  value: T;
};

export type QueryFailure = {
  outcome: "rejected";
  code: string;
};

export type QueryResult =
  | QuerySuccess<JobListPage>
  | QuerySuccess<JobRepresentation>
  | QuerySuccess<JobApplyProjection>
  | QuerySuccess<JobTemplateListPage>
  | QuerySuccess<JobTemplateRepresentation>
  | QuerySuccess<CandidateListPage>
  | QuerySuccess<CandidateRepresentation>
  | QuerySuccess<ApplicationListPage>
  | QuerySuccess<CandidateApplicationListPage>
  | QuerySuccess<ApplicationDetailRepresentation>
  | QuerySuccess<CandidateApplicationRepresentation>
  | QuerySuccess<AuditListPage>
  | QueryFailure;

export type ResourceRepresentation =
  | JobRepresentation
  | JobTemplateRepresentation
  | CandidateRepresentation
  | ApplicationRepresentation
  | CandidateApplicationRepresentation
  | MoveApplicationRepresentation
  | ApplicationStatusChangeRepresentation
  | EvaluationRepresentation
  | InterviewRepresentation
  | ApplicationNoteRepresentation
  | CandidateAccessChallengeRepresentation
  | CandidateAccessSessionRepresentation
  | CandidateAccessSessionRevocationRepresentation;

export type ExecuteSuccess = {
  outcome: "succeeded";
  operationId: string;
  value: ResourceRepresentation;
};

export type ExecuteRejection = {
  outcome: "rejected";
  operationId?: string;
  code: string;
};

export type ExecuteReplay = {
  outcome: "replayed";
  operationId: string;
  value: ResourceRepresentation;
};

export type ExecuteResult = ExecuteSuccess | ExecuteRejection | ExecuteReplay;

export interface IdempotencyDescriptor {
  key: string;
  fingerprint: string;
}

export interface ExecuteContext extends ApplicationContext {
  idempotency?: IdempotencyDescriptor;
}

export function isJobRepresentation(
  value: ResourceRepresentation,
): value is JobRepresentation {
  return "hiringProcess" in value && "status" in value;
}

export function isJobTemplateRepresentation(
  value: ResourceRepresentation,
): value is JobTemplateRepresentation {
  return (
    "hiringProcess" in value &&
    "name" in value &&
    !("status" in value) &&
    !("email" in value)
  );
}

export function isCandidateAccessChallengeRepresentation(
  value: ResourceRepresentation,
): value is CandidateAccessChallengeRepresentation {
  return "challengeExpiresAt" in value && "email" in value;
}

export function isCandidateAccessSessionRepresentation(
  value: ResourceRepresentation,
): value is CandidateAccessSessionRepresentation {
  return "sessionToken" in value && "candidateId" in value && "expiresAt" in value;
}

export function isCandidateAccessSessionRevocationRepresentation(
  value: ResourceRepresentation,
): value is CandidateAccessSessionRevocationRepresentation {
  return "revoked" in value && "candidateId" in value;
}

export function isCandidateRepresentation(
  value: ResourceRepresentation,
): value is CandidateRepresentation {
  return (
    "email" in value &&
    !("hiringProcess" in value) &&
    !("resumeSnapshot" in value) &&
    !("application" in value) &&
    !("challengeExpiresAt" in value)
  );
}

export function isApplicationRepresentation(
  value: ResourceRepresentation,
): value is ApplicationRepresentation {
  return (
    "resumeSnapshot" in value &&
    "currentStageId" in value &&
    !("stageTransition" in value) &&
    !("decision" in value) &&
    !("stageTransitions" in value)
  );
}

export function isCandidateApplicationRepresentation(
  value: unknown,
): value is CandidateApplicationRepresentation {
  return (
    typeof value === "object" &&
    value !== null &&
    "resumeSnapshot" in value &&
    "screeningKnockout" in value &&
    !("currentStageId" in value) &&
    !("stageTransition" in value) &&
    !("decision" in value) &&
    !("stageTransitions" in value)
  );
}

export function isApplicationDetailRepresentation(
  value: unknown,
): value is ApplicationDetailRepresentation {
  return (
    typeof value === "object" &&
    value !== null &&
    "resumeSnapshot" in value &&
    "candidate" in value &&
    "job" in value &&
    "stageTransitions" in value &&
    "decisions" in value &&
    "evaluations" in value &&
    "interviews" in value &&
    "notes" in value
  );
}

export function isMoveApplicationRepresentation(
  value: ResourceRepresentation,
): value is MoveApplicationRepresentation {
  return "application" in value && "stageTransition" in value && "decision" in value;
}

export function isApplicationStatusChangeRepresentation(
  value: ResourceRepresentation,
): value is ApplicationStatusChangeRepresentation {
  return (
    "application" in value &&
    "decision" in value &&
    !("stageTransition" in value)
  );
}

export function isEvaluationRepresentation(
  value: ResourceRepresentation,
): value is EvaluationRepresentation {
  return (
    "recommendation" in value &&
    "responses" in value &&
    "application" in value &&
    !("decision" in value)
  );
}

export function isInterviewRepresentation(
  value: ResourceRepresentation,
): value is InterviewRepresentation {
  return (
    "summary" in value &&
    "occurredAt" in value &&
    "participants" in value &&
    "application" in value &&
    !("decision" in value) &&
    !("recommendation" in value)
  );
}

export function isApplicationNoteRepresentation(
  value: ResourceRepresentation,
): value is ApplicationNoteRepresentation {
  return (
    "text" in value &&
    "recordedAt" in value &&
    "application" in value &&
    !("summary" in value) &&
    !("recommendation" in value) &&
    !("decision" in value)
  );
}

export interface AtsApplication {
  execute(
    command: Command,
    context: ExecuteContext,
  ): Promise<ExecuteResult>;
  query(
    request: QueryRequest,
    context: ApplicationContext,
  ): Promise<QueryResult>;
}
