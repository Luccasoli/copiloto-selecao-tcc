import { AsyncLocalStorage } from "node:async_hooks";

import type { Actor } from "../../domain/actors/actor.js";
import type {
  Application,
  ApplicationDecision,
  StageTransition,
} from "../../domain/applications/application.js";
import { cloneScreeningAnswer } from "../../domain/applications/application.js";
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
import type {
  AuditEntry,
  AuditStore,
  ApplicationsStore,
  ApplicationWriteResult,
  CandidateAccessStore,
  CandidatesStore,
  CandidateWriteResult,
  EvaluationWriteResult,
  IdempotencyRecord,
  IdempotencyStore,
  JobsStore,
  JobTemplatesStore,
  TransactionManager,
  UnitOfWork,
} from "../../application/persistence/unit-of-work.js";

const memoryTransactionDepth = new AsyncLocalStorage<true>();

export interface MemoryState {
  jobs: Map<string, Job>;
  jobTemplates: Map<string, JobTemplate>;
  candidates: Map<string, Candidate>;
  accessChallenges: Map<string, CandidateAccessChallenge>;
  accessSessions: Map<string, CandidateAccessSession>;
  applications: Map<string, Application>;
  evaluations: Map<string, Evaluation>;
  interviews: Map<string, InterviewRecord>;
  applicationNotes: Map<string, ApplicationNote>;
  stageTransitions: Map<string, { transition: StageTransition; jobId: string }>;
  applicationDecisions: Map<string, ApplicationDecision>;
  auditEntries: Map<string, AuditEntry>;
  idempotencyRecords: Map<string, IdempotencyRecord>;
  idempotencyLocks: Set<string>;
}

function idempotencyMapKey(actorId: string, key: string): string {
  return `${actorId}:${key}`;
}

function cloneJob(job: Job): Job {
  return {
    ...job,
    stages: job.stages.map((stage) => ({ ...stage })),
    criteria: job.criteria.map((criterion) => ({ ...criterion })),
    screeningQuestions: job.screeningQuestions.map((question) => ({
      ...question,
    })),
  };
}

function cloneJobTemplate(template: JobTemplate): JobTemplate {
  return {
    ...template,
    stages: template.stages.map((stage) => ({ ...stage })),
    criteria: template.criteria.map((criterion) => ({ ...criterion })),
    screeningQuestions: template.screeningQuestions.map((question) => ({
      ...question,
    })),
  };
}

function cloneCandidate(candidate: Candidate): Candidate {
  return { ...candidate };
}

function cloneAccessChallenge(
  challenge: CandidateAccessChallenge,
): CandidateAccessChallenge {
  return {
    ...challenge,
    expiresAt: new Date(challenge.expiresAt),
    createdAt: new Date(challenge.createdAt),
  };
}

function cloneAccessSession(
  session: CandidateAccessSession,
): CandidateAccessSession {
  return {
    ...session,
    expiresAt: new Date(session.expiresAt),
    createdAt: new Date(session.createdAt),
    revokedAt:
      session.revokedAt === null ? null : new Date(session.revokedAt),
  };
}

function cloneApplication(application: Application): Application {
  return {
    ...application,
    screeningAnswers: application.screeningAnswers.map(cloneScreeningAnswer),
  };
}

function cloneStageTransition(entry: {
  transition: StageTransition;
  jobId: string;
}): { transition: StageTransition; jobId: string } {
  return {
    jobId: entry.jobId,
    transition: { ...entry.transition },
  };
}

function cloneDecision(decision: ApplicationDecision): ApplicationDecision {
  return {
    ...decision,
    citedEvaluationIds: [...decision.citedEvaluationIds],
  };
}

function cloneEvaluation(evaluation: Evaluation): Evaluation {
  return {
    ...evaluation,
    responses: evaluation.responses.map((response) => ({ ...response })),
  };
}

function cloneInterview(interview: InterviewRecord): InterviewRecord {
  return {
    ...interview,
    participants: interview.participants.map((participant) => ({
      ...participant,
    })),
  };
}

function cloneApplicationNote(note: ApplicationNote): ApplicationNote {
  return { ...note };
}

function cloneAudit(entry: AuditEntry): AuditEntry {
  return {
    ...entry,
    resources: entry.resources.map((resource) => ({ ...resource })),
    payload: structuredClone(entry.payload),
  };
}

function cloneIdempotency(record: IdempotencyRecord): IdempotencyRecord {
  return {
    ...record,
    resultEnvelope: structuredClone(record.resultEnvelope),
  };
}

function snapshotState(state: MemoryState): MemoryState {
  return {
    jobs: new Map(
      [...state.jobs.entries()].map(([id, job]) => [id, cloneJob(job)]),
    ),
    jobTemplates: new Map(
      [...state.jobTemplates.entries()].map(([id, template]) => [
        id,
        cloneJobTemplate(template),
      ]),
    ),
    candidates: new Map(
      [...state.candidates.entries()].map(([id, candidate]) => [
        id,
        cloneCandidate(candidate),
      ]),
    ),
    accessChallenges: new Map(
      [...state.accessChallenges.entries()].map(([id, challenge]) => [
        id,
        cloneAccessChallenge(challenge),
      ]),
    ),
    accessSessions: new Map(
      [...state.accessSessions.entries()].map(([id, session]) => [
        id,
        cloneAccessSession(session),
      ]),
    ),
    applications: new Map(
      [...state.applications.entries()].map(([id, application]) => [
        id,
        cloneApplication(application),
      ]),
    ),
    evaluations: new Map(
      [...state.evaluations.entries()].map(([id, evaluation]) => [
        id,
        cloneEvaluation(evaluation),
      ]),
    ),
    interviews: new Map(
      [...state.interviews.entries()].map(([id, interview]) => [
        id,
        cloneInterview(interview),
      ]),
    ),
    applicationNotes: new Map(
      [...state.applicationNotes.entries()].map(([id, note]) => [
        id,
        cloneApplicationNote(note),
      ]),
    ),
    stageTransitions: new Map(
      [...state.stageTransitions.entries()].map(([id, entry]) => [
        id,
        cloneStageTransition(entry),
      ]),
    ),
    applicationDecisions: new Map(
      [...state.applicationDecisions.entries()].map(([id, decision]) => [
        id,
        cloneDecision(decision),
      ]),
    ),
    auditEntries: new Map(
      [...state.auditEntries.entries()].map(([id, entry]) => [
        id,
        cloneAudit(entry),
      ]),
    ),
    idempotencyRecords: new Map(
      [...state.idempotencyRecords.entries()].map(([id, record]) => [
        id,
        cloneIdempotency(record),
      ]),
    ),
    idempotencyLocks: new Set(state.idempotencyLocks),
  };
}

function restoreState(target: MemoryState, source: MemoryState): void {
  target.jobs = source.jobs;
  target.jobTemplates = source.jobTemplates;
  target.candidates = source.candidates;
  target.accessChallenges = source.accessChallenges;
  target.accessSessions = source.accessSessions;
  target.applications = source.applications;
  target.evaluations = source.evaluations;
  target.interviews = source.interviews;
  target.applicationNotes = source.applicationNotes;
  target.stageTransitions = source.stageTransitions;
  target.applicationDecisions = source.applicationDecisions;
  target.auditEntries = source.auditEntries;
  target.idempotencyRecords = source.idempotencyRecords;
  target.idempotencyLocks = source.idempotencyLocks;
}

function findCandidateByNormalizedEmail(
  state: MemoryState,
  normalizedEmail: string,
  excludingId?: string,
): Candidate | undefined {
  for (const candidate of state.candidates.values()) {
    if (
      candidate.normalizedEmail === normalizedEmail &&
      candidate.id !== excludingId
    ) {
      return candidate;
    }
  }
  return undefined;
}

function createJobsStore(state: MemoryState): JobsStore {
  return {
    insert(job) {
      if (state.jobs.has(job.id)) {
        return Promise.reject(new Error(`Job already exists: ${job.id}`));
      }
      state.jobs.set(job.id, cloneJob(job));
      return Promise.resolve();
    },
    getForUpdate(jobId) {
      const job = state.jobs.get(jobId);
      return Promise.resolve(job === undefined ? null : cloneJob(job));
    },
    save(job) {
      if (!state.jobs.has(job.id)) {
        return Promise.reject(new Error(`Job not found: ${job.id}`));
      }
      state.jobs.set(job.id, cloneJob(job));
      return Promise.resolve();
    },
  };
}

function createJobTemplatesStore(state: MemoryState): JobTemplatesStore {
  return {
    insert(template) {
      if (state.jobTemplates.has(template.id)) {
        return Promise.reject(
          new Error(`Job Template already exists: ${template.id}`),
        );
      }
      state.jobTemplates.set(template.id, cloneJobTemplate(template));
      return Promise.resolve();
    },
    getForUpdate(templateId) {
      const template = state.jobTemplates.get(templateId);
      return Promise.resolve(
        template === undefined ? null : cloneJobTemplate(template),
      );
    },
    save(template) {
      if (!state.jobTemplates.has(template.id)) {
        return Promise.reject(
          new Error(`Job Template not found: ${template.id}`),
        );
      }
      state.jobTemplates.set(template.id, cloneJobTemplate(template));
      return Promise.resolve();
    },
  };
}

function createCandidateAccessStore(state: MemoryState): CandidateAccessStore {
  return {
    saveChallenge(challenge) {
      for (const [id, existing] of state.accessChallenges.entries()) {
        if (existing.normalizedEmail === challenge.normalizedEmail) {
          state.accessChallenges.delete(id);
        }
      }
      state.accessChallenges.set(
        challenge.id,
        cloneAccessChallenge(challenge),
      );
      return Promise.resolve();
    },
    findChallengeByNormalizedEmail(normalizedEmail) {
      for (const challenge of state.accessChallenges.values()) {
        if (challenge.normalizedEmail === normalizedEmail) {
          return Promise.resolve(cloneAccessChallenge(challenge));
        }
      }
      return Promise.resolve(null);
    },
    deleteChallenge(challengeId) {
      state.accessChallenges.delete(challengeId);
      return Promise.resolve();
    },
    insertSession(session) {
      if (state.accessSessions.has(session.id)) {
        return Promise.reject(
          new Error(`Access session already exists: ${session.id}`),
        );
      }
      state.accessSessions.set(session.id, cloneAccessSession(session));
      return Promise.resolve();
    },
    findSessionByTokenHash(tokenHash) {
      for (const session of state.accessSessions.values()) {
        if (session.tokenHash === tokenHash) {
          return Promise.resolve(cloneAccessSession(session));
        }
      }
      return Promise.resolve(null);
    },
    saveSession(session) {
      if (!state.accessSessions.has(session.id)) {
        return Promise.reject(
          new Error(`Access session not found: ${session.id}`),
        );
      }
      state.accessSessions.set(session.id, cloneAccessSession(session));
      return Promise.resolve();
    },
  };
}

function createCandidatesStore(state: MemoryState): CandidatesStore {
  return {
    insert(candidate) {
      if (state.candidates.has(candidate.id)) {
        return Promise.reject(
          new Error(`Candidate already exists: ${candidate.id}`),
        );
      }
      if (
        findCandidateByNormalizedEmail(state, candidate.normalizedEmail) !==
        undefined
      ) {
        const result: CandidateWriteResult = {
          ok: false,
          code: "email_conflict",
        };
        return Promise.resolve(result);
      }
      state.candidates.set(candidate.id, cloneCandidate(candidate));
      return Promise.resolve({ ok: true });
    },
    getForUpdate(candidateId) {
      const candidate = state.candidates.get(candidateId);
      return Promise.resolve(
        candidate === undefined ? null : cloneCandidate(candidate),
      );
    },
    findByNormalizedEmail(normalizedEmail) {
      const candidate = findCandidateByNormalizedEmail(state, normalizedEmail);
      return Promise.resolve(
        candidate === undefined ? null : cloneCandidate(candidate),
      );
    },
    save(candidate) {
      if (!state.candidates.has(candidate.id)) {
        return Promise.reject(new Error(`Candidate not found: ${candidate.id}`));
      }
      if (
        findCandidateByNormalizedEmail(
          state,
          candidate.normalizedEmail,
          candidate.id,
        ) !== undefined
      ) {
        return Promise.resolve({ ok: false, code: "email_conflict" });
      }
      state.candidates.set(candidate.id, cloneCandidate(candidate));
      return Promise.resolve({ ok: true });
    },
  };
}

function createApplicationsStore(
  state: MemoryState,
  actorsById: Map<string, Actor>,
): ApplicationsStore {
  return {
    insert(application) {
      if (state.applications.has(application.id)) {
        return Promise.reject(
          new Error(`Application already exists: ${application.id}`),
        );
      }
      for (const existing of state.applications.values()) {
        if (
          existing.candidateId === application.candidateId &&
          existing.jobId === application.jobId
        ) {
          const result: ApplicationWriteResult = {
            ok: false,
            code: "application_conflict",
          };
          return Promise.resolve(result);
        }
      }
      state.applications.set(application.id, cloneApplication(application));
      return Promise.resolve({ ok: true });
    },
    getForUpdate(applicationId) {
      const application = state.applications.get(applicationId);
      return Promise.resolve(
        application === undefined ? null : cloneApplication(application),
      );
    },
    get(applicationId) {
      const application = state.applications.get(applicationId);
      return Promise.resolve(
        application === undefined ? null : cloneApplication(application),
      );
    },
    findByCandidateAndJob(candidateId, jobId) {
      for (const application of state.applications.values()) {
        if (
          application.candidateId === candidateId &&
          application.jobId === jobId
        ) {
          return Promise.resolve(cloneApplication(application));
        }
      }
      return Promise.resolve(null);
    },
    save(application) {
      if (!state.applications.has(application.id)) {
        return Promise.reject(
          new Error(`Application not found: ${application.id}`),
        );
      }
      state.applications.set(application.id, cloneApplication(application));
      return Promise.resolve();
    },
    insertStageTransition(input) {
      if (state.stageTransitions.has(input.transition.id)) {
        return Promise.reject(
          new Error(`Stage Transition already exists: ${input.transition.id}`),
        );
      }
      state.stageTransitions.set(
        input.transition.id,
        cloneStageTransition(input),
      );
      return Promise.resolve();
    },
    insertDecision(decision) {
      if (state.applicationDecisions.has(decision.id)) {
        return Promise.reject(
          new Error(`Application Decision already exists: ${decision.id}`),
        );
      }
      state.applicationDecisions.set(decision.id, cloneDecision(decision));
      return Promise.resolve();
    },
    filterEvaluationIdsForApplication(applicationId, evaluationIds) {
      const matching: string[] = [];
      for (const evaluationId of evaluationIds) {
        const evaluation = state.evaluations.get(evaluationId);
        if (
          evaluation !== undefined &&
          evaluation.applicationId === applicationId
        ) {
          matching.push(evaluationId);
        }
      }
      return Promise.resolve(matching);
    },
    getEvaluation(evaluationId) {
      const evaluation = state.evaluations.get(evaluationId);
      return Promise.resolve(
        evaluation === undefined ? null : cloneEvaluation(evaluation),
      );
    },
    hasEvaluationSuccessor(evaluationId) {
      for (const evaluation of state.evaluations.values()) {
        if (evaluation.supersedesEvaluationId === evaluationId) {
          return Promise.resolve(true);
        }
      }
      return Promise.resolve(false);
    },
    insertEvaluation(evaluation) {
      if (state.evaluations.has(evaluation.id)) {
        return Promise.reject(
          new Error(`Evaluation already exists: ${evaluation.id}`),
        );
      }
      if (evaluation.supersedesEvaluationId !== null) {
        for (const existing of state.evaluations.values()) {
          if (
            existing.supersedesEvaluationId === evaluation.supersedesEvaluationId
          ) {
            const result: EvaluationWriteResult = {
              ok: false,
              code: "supersede_conflict",
            };
            return Promise.resolve(result);
          }
        }
      }
      state.evaluations.set(evaluation.id, cloneEvaluation(evaluation));
      return Promise.resolve({ ok: true });
    },
    filterRecruiterIds(actorIds) {
      const known = new Set<string>();
      for (const actorId of actorIds) {
        const actor = actorsById.get(actorId);
        if (actor !== undefined && actor.type === "recruiter") {
          known.add(actorId);
        }
      }
      return Promise.resolve([...known]);
    },
    insertInterview(interview) {
      if (state.interviews.has(interview.id)) {
        return Promise.reject(
          new Error(`Interview already exists: ${interview.id}`),
        );
      }
      state.interviews.set(interview.id, cloneInterview(interview));
      return Promise.resolve();
    },
    insertApplicationNote(note) {
      if (state.applicationNotes.has(note.id)) {
        return Promise.reject(
          new Error(`Application Note already exists: ${note.id}`),
        );
      }
      state.applicationNotes.set(note.id, cloneApplicationNote(note));
      return Promise.resolve();
    },
  };
}

function createAuditStore(state: MemoryState): AuditStore {
  return {
    insert(entry) {
      if (state.auditEntries.has(entry.operationId)) {
        return Promise.reject(
          new Error(`Audit entry already exists: ${entry.operationId}`),
        );
      }
      state.auditEntries.set(entry.operationId, cloneAudit(entry));
      return Promise.resolve();
    },
  };
}

function createIdempotencyStore(
  state: MemoryState,
  now: () => Date,
): IdempotencyStore {
  return {
    begin(input) {
      const mapKey = idempotencyMapKey(input.actorId, input.key);
      const currentTime = now().getTime();
      for (const [key, record] of state.idempotencyRecords) {
        if (record.expiresAt.getTime() < currentTime) {
          state.idempotencyRecords.delete(key);
        }
      }

      const existing = state.idempotencyRecords.get(mapKey);
      if (existing !== undefined) {
        if (existing.fingerprint !== input.fingerprint) {
          return Promise.resolve({ kind: "fingerprint_mismatch" });
        }
        return Promise.resolve({
          kind: "replay",
          record: cloneIdempotency(existing),
        });
      }

      if (state.idempotencyLocks.has(mapKey)) {
        return Promise.resolve({ kind: "in_progress" });
      }

      state.idempotencyLocks.add(mapKey);
      return Promise.resolve({ kind: "acquired" });
    },
    complete(record) {
      const mapKey = idempotencyMapKey(record.actorId, record.key);
      state.idempotencyRecords.set(mapKey, cloneIdempotency(record));
      state.idempotencyLocks.delete(mapKey);
      return Promise.resolve();
    },
  };
}

export function createMemoryTransactionManager(
  state: MemoryState,
  actorsById: Map<string, Actor> = new Map(),
  options: { now?: () => Date } = {},
): TransactionManager {
  let queue: Promise<unknown> = Promise.resolve();
  const now = options.now ?? (() => new Date());

  const runWork = async <T>(
    work: (uow: UnitOfWork) => Promise<T>,
  ): Promise<T> => {
    const before = snapshotState(state);
    const uow: UnitOfWork = {
      jobs: createJobsStore(state),
      jobTemplates: createJobTemplatesStore(state),
      candidates: createCandidatesStore(state),
      candidateAccess: createCandidateAccessStore(state),
      applications: createApplicationsStore(state, actorsById),
      audit: createAuditStore(state),
      idempotency: createIdempotencyStore(state, now),
    };

    try {
      return await work(uow);
    } catch (error) {
      restoreState(state, before);
      throw error;
    }
  };

  return {
    run<T>(work: (uow: UnitOfWork) => Promise<T>): Promise<T> {
      if (memoryTransactionDepth.getStore() === true) {
        return runWork(work);
      }

      const result = queue.then(
        () => memoryTransactionDepth.run(true, () => runWork(work)),
        () => memoryTransactionDepth.run(true, () => runWork(work)),
      );
      queue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
  };
}

export function createEmptyMemoryState(): MemoryState {
  return {
    jobs: new Map(),
    jobTemplates: new Map(),
    candidates: new Map(),
    accessChallenges: new Map(),
    accessSessions: new Map(),
    applications: new Map(),
    evaluations: new Map(),
    interviews: new Map(),
    applicationNotes: new Map(),
    stageTransitions: new Map(),
    applicationDecisions: new Map(),
    auditEntries: new Map(),
    idempotencyRecords: new Map(),
    idempotencyLocks: new Set(),
  };
}
