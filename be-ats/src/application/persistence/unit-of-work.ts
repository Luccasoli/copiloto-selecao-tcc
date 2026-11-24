import type {
  Application,
  ApplicationDecision,
  StageTransition,
} from "../../domain/applications/application.js";
import type {
  CandidateAccessChallenge,
  CandidateAccessSession,
} from "../../domain/candidate-access/candidate-access.js";
import type { Candidate } from "../../domain/candidates/candidate.js";
import type { Evaluation } from "../../domain/evaluations/evaluation.js";
import type { ApplicationNote } from "../../domain/application-notes/application-note.js";
import type { InterviewRecord } from "../../domain/interviews/interview.js";
import type { Job } from "../../domain/jobs/job.js";
import type { JobTemplate } from "../../domain/job-templates/job-template.js";

export type AuditResult = "succeeded" | "rejected";

export interface AuditResourceRef {
  resourceType: string;
  resourceId: string;
}

export interface AuditEntry {
  operationId: string;
  operationName: string;
  operationVersion: number;
  actorId: string;
  delegatedRecruiterId: string | null;
  correlationId: string;
  causationId: string | null;
  occurredAt: Date;
  result: AuditResult;
  rejectionCode: string | null;
  resources: readonly AuditResourceRef[];
  payload: unknown;
}

export interface IdempotencyRecord {
  actorId: string;
  key: string;
  fingerprint: string;
  expiresAt: Date;
  resultEnvelope: unknown;
}

export interface JobsStore {
  insert(job: Job): Promise<void>;
  getForUpdate(jobId: string): Promise<Job | null>;
  save(job: Job): Promise<void>;
}

export interface JobTemplatesStore {
  insert(template: JobTemplate): Promise<void>;
  getForUpdate(templateId: string): Promise<JobTemplate | null>;
  save(template: JobTemplate): Promise<void>;
}

export type CandidateWriteResult =
  | { ok: true }
  | { ok: false; code: "email_conflict" };

export interface CandidatesStore {
  insert(candidate: Candidate): Promise<CandidateWriteResult>;
  getForUpdate(candidateId: string): Promise<Candidate | null>;
  findByNormalizedEmail(normalizedEmail: string): Promise<Candidate | null>;
  save(candidate: Candidate): Promise<CandidateWriteResult>;
}

export interface CandidateAccessStore {
  saveChallenge(challenge: CandidateAccessChallenge): Promise<void>;
  findChallengeByNormalizedEmail(
    normalizedEmail: string,
  ): Promise<CandidateAccessChallenge | null>;
  deleteChallenge(challengeId: string): Promise<void>;
  insertSession(session: CandidateAccessSession): Promise<void>;
  findSessionByTokenHash(
    tokenHash: string,
  ): Promise<CandidateAccessSession | null>;
  saveSession(session: CandidateAccessSession): Promise<void>;
}

export type ApplicationWriteResult =
  | { ok: true }
  | { ok: false; code: "application_conflict" };

export type EvaluationWriteResult =
  | { ok: true }
  | { ok: false; code: "supersede_conflict" };

export interface ApplicationsStore {
  insert(application: Application): Promise<ApplicationWriteResult>;
  get(applicationId: string): Promise<Application | null>;
  getForUpdate(applicationId: string): Promise<Application | null>;
  findByCandidateAndJob(
    candidateId: string,
    jobId: string,
  ): Promise<Application | null>;
  save(application: Application): Promise<void>;
  insertStageTransition(input: {
    transition: StageTransition;
    jobId: string;
  }): Promise<void>;
  insertDecision(decision: ApplicationDecision): Promise<void>;
  filterEvaluationIdsForApplication(
    applicationId: string,
    evaluationIds: readonly string[],
  ): Promise<string[]>;
  getEvaluation(evaluationId: string): Promise<Evaluation | null>;
  hasEvaluationSuccessor(evaluationId: string): Promise<boolean>;
  insertEvaluation(evaluation: Evaluation): Promise<EvaluationWriteResult>;
  filterRecruiterIds(actorIds: readonly string[]): Promise<string[]>;
  insertInterview(interview: InterviewRecord): Promise<void>;
  insertApplicationNote(note: ApplicationNote): Promise<void>;
}

export interface AuditStore {
  insert(entry: AuditEntry): Promise<void>;
}

export type IdempotencyBeginResult =
  | { kind: "acquired" }
  | { kind: "replay"; record: IdempotencyRecord }
  | { kind: "fingerprint_mismatch" }
  | { kind: "in_progress" };

export interface IdempotencyStore {
  begin(input: {
    actorId: string;
    key: string;
    fingerprint: string;
  }): Promise<IdempotencyBeginResult>;
  complete(record: IdempotencyRecord): Promise<void>;
}

export interface UnitOfWork {
  jobs: JobsStore;
  jobTemplates: JobTemplatesStore;
  candidates: CandidatesStore;
  candidateAccess: CandidateAccessStore;
  applications: ApplicationsStore;
  audit: AuditStore;
  idempotency: IdempotencyStore;
}

export interface TransactionManager {
  run<T>(work: (uow: UnitOfWork) => Promise<T>): Promise<T>;
}
