import { sql, type Transaction } from "kysely";

import type { Application } from "../../domain/applications/application.js";
import type { Candidate } from "../../domain/candidates/candidate.js";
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
import type { AtsDatabase, DatabaseSchema } from "./database.js";
import { mapJobRow } from "./job-mapper.js";
import { mapJobTemplateRow } from "./job-template-mapper.js";
import {
  mapScreeningAnswers,
  screeningAnswersPersistenceValue,
} from "./screening-answer-mapper.js";
import { screeningQuestionPersistenceValues } from "./screening-question-mapper.js";

type Trx = Transaction<DatabaseSchema>;

const CANDIDATES_NORMALIZED_EMAIL_UNIQUE =
  "candidates_normalized_email_unique";
const APPLICATIONS_CANDIDATE_JOB_UNIQUE =
  "applications_candidate_job_unique";
const EVALUATIONS_SUPERSEDES_UNIQUE = "evaluations_supersedes_unique";

function isNormalizedEmailConflict(error: unknown): boolean {
  return isUniqueViolation(error, CANDIDATES_NORMALIZED_EMAIL_UNIQUE);
}

function isApplicationConflict(error: unknown): boolean {
  return isUniqueViolation(error, APPLICATIONS_CANDIDATE_JOB_UNIQUE);
}

function isSupersedeConflict(error: unknown): boolean {
  return isUniqueViolation(error, EVALUATIONS_SUPERSEDES_UNIQUE);
}

function isUniqueViolation(error: unknown, constraintName: string): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const pgError = error as {
    code?: unknown;
    constraint?: unknown;
    message?: unknown;
  };

  if (pgError.code === "23505") {
    if (pgError.constraint === constraintName) {
      return true;
    }
    if (
      typeof pgError.message === "string" &&
      pgError.message.includes(constraintName)
    ) {
      return true;
    }
  }

  const cause =
    "cause" in error
      ? (error as { cause?: unknown }).cause
      : undefined;
  if (cause !== undefined) {
    return isUniqueViolation(cause, constraintName);
  }

  return false;
}

async function withCandidateWriteSavepoint(
  trx: Trx,
  work: () => Promise<void>,
): Promise<CandidateWriteResult> {
  await sql`savepoint candidate_write`.execute(trx);
  try {
    await work();
    await sql`release savepoint candidate_write`.execute(trx);
    return { ok: true };
  } catch (error) {
    await sql`rollback to savepoint candidate_write`.execute(trx);
    if (isNormalizedEmailConflict(error)) {
      return { ok: false, code: "email_conflict" };
    }
    throw error;
  }
}

async function loadCandidate(
  trx: Trx,
  candidateId: string,
): Promise<Candidate | null> {
  const row = await trx
    .selectFrom("candidates")
    .selectAll()
    .where("id", "=", candidateId)
    .forUpdate()
    .executeTakeFirst();

  if (row === undefined) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    email: row.email,
    normalizedEmail: row.normalized_email,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function createCandidatesStore(trx: Trx): CandidatesStore {
  return {
    insert(candidate) {
      return withCandidateWriteSavepoint(trx, async () => {
        await trx
          .insertInto("candidates")
          .values({
            id: candidate.id,
            name: candidate.name,
            normalized_name: candidate.normalizedName,
            email: candidate.email,
            normalized_email: candidate.normalizedEmail,
            version: candidate.version,
            created_at: candidate.createdAt,
            updated_at: candidate.updatedAt,
          })
          .execute();
      });
    },
    getForUpdate(candidateId) {
      return loadCandidate(trx, candidateId);
    },
    async findByNormalizedEmail(normalizedEmail) {
      const row = await trx
        .selectFrom("candidates")
        .selectAll()
        .where("normalized_email", "=", normalizedEmail)
        .executeTakeFirst();
      if (row === undefined) {
        return null;
      }
      return {
        id: row.id,
        name: row.name,
        normalizedName: row.normalized_name,
        email: row.email,
        normalizedEmail: row.normalized_email,
        version: row.version,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    },
    save(candidate) {
      return withCandidateWriteSavepoint(trx, async () => {
        const updated = await trx
          .updateTable("candidates")
          .set({
            name: candidate.name,
            normalized_name: candidate.normalizedName,
            email: candidate.email,
            normalized_email: candidate.normalizedEmail,
            version: candidate.version,
            updated_at: candidate.updatedAt,
          })
          .where("id", "=", candidate.id)
          .executeTakeFirst();

        if (Number(updated.numUpdatedRows) === 0) {
          throw new Error(`Candidate not found: ${candidate.id}`);
        }
      });
    },
  };
}

async function withApplicationWriteSavepoint(
  trx: Trx,
  work: () => Promise<void>,
): Promise<ApplicationWriteResult> {
  await sql`savepoint application_write`.execute(trx);
  try {
    await work();
    await sql`release savepoint application_write`.execute(trx);
    return { ok: true };
  } catch (error) {
    await sql`rollback to savepoint application_write`.execute(trx);
    if (isApplicationConflict(error)) {
      return { ok: false, code: "application_conflict" };
    }
    throw error;
  }
}

async function withEvaluationWriteSavepoint(
  trx: Trx,
  work: () => Promise<void>,
): Promise<EvaluationWriteResult> {
  await sql`savepoint evaluation_write`.execute(trx);
  try {
    await work();
    await sql`release savepoint evaluation_write`.execute(trx);
    return { ok: true };
  } catch (error) {
    await sql`rollback to savepoint evaluation_write`.execute(trx);
    if (isSupersedeConflict(error)) {
      return { ok: false, code: "supersede_conflict" };
    }
    throw error;
  }
}

function mapApplicationRow(row: {
  id: string;
  candidate_id: string;
  job_id: string;
  current_stage_id: string;
  resume_snapshot: string;
  status: Application["status"];
  screening_answers: unknown;
  version: number;
  created_at: Date;
  updated_at: Date;
}): Application {
  return {
    id: row.id,
    candidateId: row.candidate_id,
    jobId: row.job_id,
    currentStageId: row.current_stage_id,
    resumeSnapshot: row.resume_snapshot,
    status: row.status,
    screeningAnswers: mapScreeningAnswers(row.screening_answers),
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function createApplicationsStore(trx: Trx): ApplicationsStore {
  return {
    insert(application) {
      return withApplicationWriteSavepoint(trx, async () => {
        await trx
          .insertInto("applications")
          .values({
            id: application.id,
            candidate_id: application.candidateId,
            job_id: application.jobId,
            current_stage_id: application.currentStageId,
            resume_snapshot: application.resumeSnapshot,
            status: application.status,
            screening_answers: screeningAnswersPersistenceValue(
              application.screeningAnswers,
            ),
            version: application.version,
            created_at: application.createdAt,
            updated_at: application.updatedAt,
          })
          .execute();
      });
    },
    async getForUpdate(applicationId) {
      const row = await trx
        .selectFrom("applications")
        .selectAll()
        .where("id", "=", applicationId)
        .forUpdate()
        .executeTakeFirst();
      return row === undefined ? null : mapApplicationRow(row);
    },
    async get(applicationId) {
      const row = await trx
        .selectFrom("applications")
        .selectAll()
        .where("id", "=", applicationId)
        .executeTakeFirst();
      return row === undefined ? null : mapApplicationRow(row);
    },
    async findByCandidateAndJob(candidateId, jobId) {
      const row = await trx
        .selectFrom("applications")
        .selectAll()
        .where("candidate_id", "=", candidateId)
        .where("job_id", "=", jobId)
        .executeTakeFirst();
      return row === undefined ? null : mapApplicationRow(row);
    },
    async save(application) {
      const updated = await trx
        .updateTable("applications")
        .set({
          current_stage_id: application.currentStageId,
          status: application.status,
          version: application.version,
          updated_at: application.updatedAt,
        })
        .where("id", "=", application.id)
        .executeTakeFirst();

      if (Number(updated.numUpdatedRows) === 0) {
        throw new Error(`Application not found: ${application.id}`);
      }
    },
    async insertStageTransition(input) {
      await trx
        .insertInto("stage_transitions")
        .values({
          id: input.transition.id,
          application_id: input.transition.applicationId,
          job_id: input.jobId,
          from_stage_id: input.transition.fromStageId,
          to_stage_id: input.transition.toStageId,
          actor_id: input.transition.actorId,
          occurred_at: input.transition.occurredAt,
        })
        .execute();
    },
    async insertDecision(decision) {
      await trx
        .insertInto("application_decisions")
        .values({
          id: decision.id,
          application_id: decision.applicationId,
          kind: decision.kind,
          justification: decision.justification,
          actor_id: decision.actorId,
          occurred_at: decision.occurredAt,
          stage_transition_id: decision.stageTransitionId,
        })
        .execute();

      if (decision.citedEvaluationIds.length > 0) {
        await trx
          .insertInto("application_decision_cited_evaluations")
          .values(
            decision.citedEvaluationIds.map((evaluationId) => ({
              decision_id: decision.id,
              evaluation_id: evaluationId,
            })),
          )
          .execute();
      }
    },
    async filterEvaluationIdsForApplication(applicationId, evaluationIds) {
      if (evaluationIds.length === 0) {
        return [];
      }

      const rows = await trx
        .selectFrom("evaluations")
        .select("id")
        .where("application_id", "=", applicationId)
        .where("id", "in", [...evaluationIds])
        .execute();

      return rows.map((row) => row.id);
    },
    async getEvaluation(evaluationId) {
      const row = await trx
        .selectFrom("evaluations")
        .selectAll()
        .where("id", "=", evaluationId)
        .executeTakeFirst();
      if (row === undefined) {
        return null;
      }

      const responses = await trx
        .selectFrom("evaluation_responses")
        .selectAll()
        .where("evaluation_id", "=", evaluationId)
        .orderBy("criterion_id", "asc")
        .execute();

      return {
        id: row.id,
        applicationId: row.application_id,
        stageId: row.stage_id,
        actorId: row.actor_id,
        recommendation: row.recommendation,
        responses: responses.map((response) => ({
          criterionId: response.criterion_id,
          score: response.score,
          evidence: response.evidence,
        })),
        supersedesEvaluationId: row.supersedes_evaluation_id,
        recordedAt: row.recorded_at,
      };
    },
    async hasEvaluationSuccessor(evaluationId) {
      const row = await trx
        .selectFrom("evaluations")
        .select("id")
        .where("supersedes_evaluation_id", "=", evaluationId)
        .executeTakeFirst();
      return row !== undefined;
    },
    insertEvaluation(evaluation) {
      return withEvaluationWriteSavepoint(trx, async () => {
        const application = await trx
          .selectFrom("applications")
          .select("job_id")
          .where("id", "=", evaluation.applicationId)
          .executeTakeFirst();
        if (application === undefined) {
          throw new Error(`Application not found: ${evaluation.applicationId}`);
        }

        await trx
          .insertInto("evaluations")
          .values({
            id: evaluation.id,
            application_id: evaluation.applicationId,
            job_id: application.job_id,
            stage_id: evaluation.stageId,
            actor_id: evaluation.actorId,
            recommendation: evaluation.recommendation,
            supersedes_evaluation_id: evaluation.supersedesEvaluationId,
            recorded_at: evaluation.recordedAt,
          })
          .execute();

        if (evaluation.responses.length > 0) {
          await trx
            .insertInto("evaluation_responses")
            .values(
              evaluation.responses.map((response) => ({
                evaluation_id: evaluation.id,
                criterion_id: response.criterionId,
                job_id: application.job_id,
                stage_id: evaluation.stageId,
                score: response.score,
                evidence: response.evidence,
              })),
            )
            .execute();
        }
      });
    },
    async filterRecruiterIds(actorIds) {
      if (actorIds.length === 0) {
        return [];
      }
      const rows = await trx
        .selectFrom("actors")
        .select("id")
        .where("id", "in", [...actorIds])
        .where("type", "=", "recruiter")
        .execute();
      return rows.map((row) => row.id);
    },
    async insertInterview(interview) {
      const application = await trx
        .selectFrom("applications")
        .select("job_id")
        .where("id", "=", interview.applicationId)
        .executeTakeFirst();
      if (application === undefined) {
        throw new Error(`Application not found: ${interview.applicationId}`);
      }

      await trx
        .insertInto("interview_records")
        .values({
          id: interview.id,
          application_id: interview.applicationId,
          job_id: application.job_id,
          stage_id: interview.stageId,
          actor_id: interview.actorId,
          summary: interview.summary,
          occurred_at: interview.occurredAt,
          recorded_at: interview.recordedAt,
        })
        .execute();

      if (interview.participants.length > 0) {
        await trx
          .insertInto("interview_participant_snapshots")
          .values(
            interview.participants.map((participant, position) => ({
              interview_record_id: interview.id,
              position,
              name: participant.name,
              role: participant.role,
              actor_id: participant.actorId,
            })),
          )
          .execute();
      }
    },
    async insertApplicationNote(note) {
      const application = await trx
        .selectFrom("applications")
        .select("job_id")
        .where("id", "=", note.applicationId)
        .executeTakeFirst();
      if (application === undefined) {
        throw new Error(`Application not found: ${note.applicationId}`);
      }

      await trx
        .insertInto("application_notes")
        .values({
          id: note.id,
          application_id: note.applicationId,
          job_id: application.job_id,
          stage_id: note.stageId,
          actor_id: note.actorId,
          text: note.text,
          recorded_at: note.recordedAt,
        })
        .execute();
    },
  };
}

async function loadJob(trx: Trx, jobId: string): Promise<Job | null> {
  const row = await trx
    .selectFrom("jobs")
    .selectAll()
    .where("id", "=", jobId)
    .forUpdate()
    .executeTakeFirst();

  if (row === undefined) {
    return null;
  }

  const stageRows = await trx
    .selectFrom("stages")
    .selectAll()
    .where("job_id", "=", jobId)
    .orderBy("position", "asc")
    .execute();

  const criterionRows = await trx
    .selectFrom("criteria")
    .selectAll()
    .where("job_id", "=", jobId)
    .orderBy("position", "asc")
    .execute();

  const screeningRows = await trx
    .selectFrom("screening_questions")
    .selectAll()
    .where("job_id", "=", jobId)
    .orderBy("position", "asc")
    .execute();

  return mapJobRow({
    row,
    stageRows,
    criterionRows,
    screeningRows,
  });
}

function jobColumnValues(job: Job) {
  return {
    title: job.title,
    description: job.description,
    status: job.status,
    version: job.version,
    updated_at: job.updatedAt,
    configuration_frozen_at: job.configurationFrozenAt,
    sourced_from_template_id: job.sourcedFromTemplateId,
    sourced_from_job_id: job.sourcedFromJobId,
    department: job.department,
    employment_type: job.employmentType,
    seniority: job.seniority,
    headcount: job.headcount,
    responsibilities: job.responsibilities,
    requirements: job.requirements,
    nice_to_haves: job.niceToHaves,
    work_mode: job.workMode,
    location: job.location,
    timezone: job.timezone,
    currency: job.currency,
    salary_min: job.salaryMin,
    salary_max: job.salaryMax,
    pay_period: job.payPeriod,
    benefits_summary: job.benefitsSummary,
    business_justification: job.businessJustification,
    target_hire_date: job.targetHireDate,
    cost_center: job.costCenter,
    hiring_manager_name: job.hiringManagerName,
    backup_recruiter_note: job.backupRecruiterNote,
  };
}

function createJobsStore(trx: Trx): JobsStore {
  return {
    async insert(job: Job) {
      await trx
        .insertInto("jobs")
        .values({
          id: job.id,
          created_at: job.createdAt,
          ...jobColumnValues(job),
        })
        .execute();

      await replaceStagesAndCriteria(trx, job);
      await replaceScreeningQuestions(trx, job);
    },
    getForUpdate(jobId) {
      return loadJob(trx, jobId);
    },
    async save(job: Job) {
      const updated = await trx
        .updateTable("jobs")
        .set(jobColumnValues(job))
        .where("id", "=", job.id)
        .executeTakeFirst();

      if (Number(updated.numUpdatedRows) === 0) {
        throw new Error(`Job not found: ${job.id}`);
      }

      await syncStagesAndCriteria(trx, job);
      await syncScreeningQuestions(trx, job);
    },
  };
}

function jobTemplateColumnValues(template: JobTemplate) {
  return {
    name: template.name,
    version: template.version,
    updated_at: template.updatedAt,
    title: template.title,
    description: template.description,
    department: template.department,
    employment_type: template.employmentType,
    seniority: template.seniority,
    headcount: template.headcount,
    responsibilities: template.responsibilities,
    requirements: template.requirements,
    nice_to_haves: template.niceToHaves,
    work_mode: template.workMode,
    location: template.location,
    timezone: template.timezone,
    currency: template.currency,
    salary_min: template.salaryMin,
    salary_max: template.salaryMax,
    pay_period: template.payPeriod,
    benefits_summary: template.benefitsSummary,
    business_justification: template.businessJustification,
    target_hire_date: template.targetHireDate,
    cost_center: template.costCenter,
    hiring_manager_name: template.hiringManagerName,
    backup_recruiter_note: template.backupRecruiterNote,
  };
}

async function loadJobTemplate(
  trx: Trx,
  templateId: string,
): Promise<JobTemplate | null> {
  const row = await trx
    .selectFrom("job_templates")
    .selectAll()
    .where("id", "=", templateId)
    .forUpdate()
    .executeTakeFirst();

  if (row === undefined) {
    return null;
  }

  const stageRows = await trx
    .selectFrom("job_template_stages")
    .selectAll()
    .where("job_template_id", "=", templateId)
    .orderBy("position", "asc")
    .execute();

  const criterionRows = await trx
    .selectFrom("job_template_criteria")
    .selectAll()
    .where("job_template_id", "=", templateId)
    .orderBy("position", "asc")
    .execute();

  const screeningRows = await trx
    .selectFrom("job_template_screening_questions")
    .selectAll()
    .where("job_template_id", "=", templateId)
    .orderBy("position", "asc")
    .execute();

  return mapJobTemplateRow({
    row,
    stageRows,
    criterionRows,
    screeningRows,
  });
}

async function replaceJobTemplateChildren(
  trx: Trx,
  template: JobTemplate,
): Promise<void> {
  if (template.stages.length > 0) {
    await trx
      .insertInto("job_template_stages")
      .values(
        template.stages.map((stage) => ({
          id: stage.id,
          job_template_id: template.id,
          name: stage.name,
          normalized_name: stage.normalizedName,
          position: stage.position,
        })),
      )
      .execute();
  }

  if (template.criteria.length > 0) {
    await trx
      .insertInto("job_template_criteria")
      .values(
        template.criteria.map((criterion) => ({
          id: criterion.id,
          job_template_id: template.id,
          stage_id: criterion.stageId,
          name: criterion.name,
          normalized_name: criterion.normalizedName,
          description: criterion.description,
          position: criterion.position,
        })),
      )
      .execute();
  }

  if (template.screeningQuestions.length > 0) {
    await trx
      .insertInto("job_template_screening_questions")
      .values(
        template.screeningQuestions.map((question) => ({
          id: question.id,
          job_template_id: template.id,
          prompt: question.prompt,
          position: question.position,
          ...screeningQuestionPersistenceValues(question),
        })),
      )
      .execute();
  }
}

async function syncJobTemplateChildren(
  trx: Trx,
  template: JobTemplate,
): Promise<void> {
  await trx
    .deleteFrom("job_template_criteria")
    .where("job_template_id", "=", template.id)
    .execute();
  await trx
    .deleteFrom("job_template_screening_questions")
    .where("job_template_id", "=", template.id)
    .execute();
  await trx
    .deleteFrom("job_template_stages")
    .where("job_template_id", "=", template.id)
    .execute();
  await replaceJobTemplateChildren(trx, template);
}

function createJobTemplatesStore(trx: Trx): JobTemplatesStore {
  return {
    async insert(template: JobTemplate) {
      await trx
        .insertInto("job_templates")
        .values({
          id: template.id,
          created_at: template.createdAt,
          ...jobTemplateColumnValues(template),
        })
        .execute();

      await replaceJobTemplateChildren(trx, template);
    },
    getForUpdate(templateId) {
      return loadJobTemplate(trx, templateId);
    },
    async save(template: JobTemplate) {
      const updated = await trx
        .updateTable("job_templates")
        .set(jobTemplateColumnValues(template))
        .where("id", "=", template.id)
        .executeTakeFirst();

      if (Number(updated.numUpdatedRows) === 0) {
        throw new Error(`Job Template not found: ${template.id}`);
      }

      await syncJobTemplateChildren(trx, template);
    },
  };
}

async function syncStagesAndCriteria(trx: Trx, job: Job): Promise<void> {
  const existingStages = await trx
    .selectFrom("stages")
    .select("id")
    .where("job_id", "=", job.id)
    .execute();
  const nextStageIds = new Set(job.stages.map((stage) => stage.id));

  // Move retained Stages out of the unique (job_id, position) space before
  // applying the destination order, so swaps cannot collide mid-update.
  if (existingStages.length > 0) {
    await trx
      .updateTable("stages")
      .set({ position: sql`position + 100000` })
      .where("job_id", "=", job.id)
      .execute();
  }

  for (const stage of job.stages) {
    const existing = existingStages.find((row) => row.id === stage.id);
    if (existing === undefined) {
      await trx
        .insertInto("stages")
        .values({
          id: stage.id,
          job_id: job.id,
          name: stage.name,
          normalized_name: stage.normalizedName,
          position: stage.position,
        })
        .execute();
    } else {
      await trx
        .updateTable("stages")
        .set({
          name: stage.name,
          normalized_name: stage.normalizedName,
          position: stage.position,
        })
        .where("id", "=", stage.id)
        .execute();
    }
  }

  const removedStageIds = existingStages
    .map((row) => row.id)
    .filter((stageId) => !nextStageIds.has(stageId));
  if (removedStageIds.length > 0) {
    await trx
      .deleteFrom("criteria")
      .where("stage_id", "in", removedStageIds)
      .execute();
    await trx
      .deleteFrom("stages")
      .where("id", "in", removedStageIds)
      .execute();
  }

  const existingCriteria = await trx
    .selectFrom("criteria")
    .selectAll()
    .where("job_id", "=", job.id)
    .execute();
  const nextCriterionIds = new Set(
    job.criteria.map((criterion) => criterion.id),
  );

  if (existingCriteria.length > 0) {
    await trx
      .updateTable("criteria")
      .set({ position: sql`position + 100000` })
      .where("job_id", "=", job.id)
      .execute();
  }

  for (const criterion of job.criteria) {
    const existing = existingCriteria.find((row) => row.id === criterion.id);
    if (existing === undefined) {
      await trx
        .insertInto("criteria")
        .values({
          id: criterion.id,
          job_id: job.id,
          stage_id: criterion.stageId,
          name: criterion.name,
          normalized_name: criterion.normalizedName,
          description: criterion.description,
          position: criterion.position,
        })
        .execute();
    } else {
      await trx
        .updateTable("criteria")
        .set({
          stage_id: criterion.stageId,
          name: criterion.name,
          normalized_name: criterion.normalizedName,
          description: criterion.description,
          position: criterion.position,
        })
        .where("id", "=", criterion.id)
        .execute();
    }
  }

  const removedCriterionIds = existingCriteria
    .map((row) => row.id)
    .filter((criterionId) => !nextCriterionIds.has(criterionId));
  if (removedCriterionIds.length > 0) {
    await trx
      .deleteFrom("criteria")
      .where("id", "in", removedCriterionIds)
      .execute();
  }
}

async function replaceStagesAndCriteria(trx: Trx, job: Job): Promise<void> {
  if (job.stages.length > 0) {
    await trx
      .insertInto("stages")
      .values(
        job.stages.map((stage) => ({
          id: stage.id,
          job_id: job.id,
          name: stage.name,
          normalized_name: stage.normalizedName,
          position: stage.position,
        })),
      )
      .execute();
  }

  if (job.criteria.length > 0) {
    await trx
      .insertInto("criteria")
      .values(
        job.criteria.map((criterion) => ({
          id: criterion.id,
          job_id: job.id,
          stage_id: criterion.stageId,
          name: criterion.name,
          normalized_name: criterion.normalizedName,
          description: criterion.description,
          position: criterion.position,
        })),
      )
      .execute();
  }
}

async function replaceScreeningQuestions(trx: Trx, job: Job): Promise<void> {
  if (job.screeningQuestions.length === 0) {
    return;
  }

  await trx
    .insertInto("screening_questions")
    .values(
      job.screeningQuestions.map((question) => ({
        id: question.id,
        job_id: job.id,
        prompt: question.prompt,
        position: question.position,
        ...screeningQuestionPersistenceValues(question),
      })),
    )
    .execute();
}

async function syncScreeningQuestions(trx: Trx, job: Job): Promise<void> {
  await trx
    .deleteFrom("screening_questions")
    .where("job_id", "=", job.id)
    .execute();
  await replaceScreeningQuestions(trx, job);
}

function createAuditStore(trx: Trx): AuditStore {
  return {
    async insert(entry: AuditEntry) {
      await trx
        .insertInto("audit_entries")
        .values({
          operation_id: entry.operationId,
          occurred_at: entry.occurredAt,
          operation_name: entry.operationName,
          operation_version: entry.operationVersion,
          actor_id: entry.actorId,
          delegated_recruiter_id: entry.delegatedRecruiterId,
          correlation_id: entry.correlationId,
          causation_id: entry.causationId,
          result: entry.result,
          rejection_code: entry.rejectionCode,
          payload: entry.payload,
        })
        .execute();

      if (entry.resources.length > 0) {
        await trx
          .insertInto("audit_entry_resources")
          .values(
            entry.resources.map((resource) => ({
              operation_id: entry.operationId,
              resource_type: resource.resourceType,
              resource_id: resource.resourceId,
            })),
          )
          .execute();
      }
    },
  };
}

function createIdempotencyStore(
  trx: Trx,
  now: () => Date,
): IdempotencyStore {
  return {
    async begin(input) {
      const lock = await sql<{ locked: boolean }>`
        select pg_try_advisory_xact_lock(
          hashtext(${`${input.actorId}:${input.key}`})
        ) as locked
      `.execute(trx);

      const locked = lock.rows[0]?.locked === true;
      if (!locked) {
        return { kind: "in_progress" };
      }

      await trx
        .deleteFrom("idempotency_records")
        .where("expires_at", "<", now())
        .execute();

      const existing = await trx
        .selectFrom("idempotency_records")
        .selectAll()
        .where("actor_id", "=", input.actorId)
        .where("idempotency_key", "=", input.key)
        .executeTakeFirst();

      if (existing === undefined) {
        return { kind: "acquired" };
      }

      if (existing.fingerprint !== input.fingerprint) {
        return { kind: "fingerprint_mismatch" };
      }

      return {
        kind: "replay",
        record: {
          actorId: existing.actor_id,
          key: existing.idempotency_key,
          fingerprint: existing.fingerprint,
          expiresAt: existing.expires_at,
          resultEnvelope: existing.result_envelope,
        },
      };
    },
    async complete(record: IdempotencyRecord) {
      await trx
        .insertInto("idempotency_records")
        .values({
          actor_id: record.actorId,
          idempotency_key: record.key,
          fingerprint: record.fingerprint,
          expires_at: record.expiresAt,
          result_envelope: record.resultEnvelope,
        })
        .execute();
    },
  };
}

function createCandidateAccessStore(trx: Trx): CandidateAccessStore {
  return {
    async saveChallenge(challenge) {
      await trx
        .deleteFrom("candidate_access_challenges")
        .where("normalized_email", "=", challenge.normalizedEmail)
        .execute();
      await trx
        .insertInto("candidate_access_challenges")
        .values({
          id: challenge.id,
          email: challenge.email,
          normalized_email: challenge.normalizedEmail,
          token_hash: challenge.tokenHash,
          expires_at: challenge.expiresAt,
          created_at: challenge.createdAt,
        })
        .execute();
    },
    async findChallengeByNormalizedEmail(normalizedEmail) {
      const row = await trx
        .selectFrom("candidate_access_challenges")
        .selectAll()
        .where("normalized_email", "=", normalizedEmail)
        .executeTakeFirst();
      if (row === undefined) {
        return null;
      }
      return {
        id: row.id,
        email: row.email,
        normalizedEmail: row.normalized_email,
        tokenHash: row.token_hash,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
      };
    },
    async deleteChallenge(challengeId) {
      await trx
        .deleteFrom("candidate_access_challenges")
        .where("id", "=", challengeId)
        .execute();
    },
    async insertSession(session) {
      await trx
        .insertInto("candidate_access_sessions")
        .values({
          id: session.id,
          candidate_id: session.candidateId,
          token_hash: session.tokenHash,
          expires_at: session.expiresAt,
          created_at: session.createdAt,
          revoked_at: session.revokedAt,
        })
        .execute();
    },
    async findSessionByTokenHash(tokenHash) {
      const row = await trx
        .selectFrom("candidate_access_sessions")
        .selectAll()
        .where("token_hash", "=", tokenHash)
        .executeTakeFirst();
      if (row === undefined) {
        return null;
      }
      return {
        id: row.id,
        candidateId: row.candidate_id,
        tokenHash: row.token_hash,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
        revokedAt: row.revoked_at,
      };
    },
    async saveSession(session) {
      const updated = await trx
        .updateTable("candidate_access_sessions")
        .set({
          revoked_at: session.revokedAt,
        })
        .where("id", "=", session.id)
        .executeTakeFirst();
      if (Number(updated.numUpdatedRows) === 0) {
        throw new Error(`Access session not found: ${session.id}`);
      }
    },
  };
}

export function createPostgresTransactionManager(
  database: AtsDatabase,
  options: { now?: () => Date } = {},
): TransactionManager {
  const now = options.now ?? (() => new Date());
  return {
    run(work) {
      return database.transaction().execute(async (trx) => {
        const uow: UnitOfWork = {
          jobs: createJobsStore(trx),
          jobTemplates: createJobTemplatesStore(trx),
          candidates: createCandidatesStore(trx),
          candidateAccess: createCandidateAccessStore(trx),
          applications: createApplicationsStore(trx),
          audit: createAuditStore(trx),
          idempotency: createIdempotencyStore(trx, now),
        };
        return work(uow);
      });
    },
  };
}
