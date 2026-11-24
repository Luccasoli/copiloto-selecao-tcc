import type { ApplicationCatalogRow } from "../../application/applications/application-catalog-item.js";
import type { ApplicationDetail } from "../../application/applications/application-detail-representation.js";
import type {
  ApplicationDecision,
  ApplicationStatus,
  StageTransition,
} from "../../domain/applications/application.js";
import type { ApplicationNote } from "../../domain/application-notes/application-note.js";
import type { Evaluation } from "../../domain/evaluations/evaluation.js";
import type {
  InterviewParticipantSnapshot,
  InterviewRecord,
} from "../../domain/interviews/interview.js";
import type { Job } from "../../domain/jobs/job.js";
import { mapJobRow } from "./job-mapper.js";
import { mapScreeningAnswers } from "./screening-answer-mapper.js";
import { sql } from "kysely";
import type { AtsDatabase } from "./database.js";

export function createPostgresApplicationQueries(database: AtsDatabase): {
  listApplications(input: {
    jobId?: string;
    candidateId?: string;
    status?: ApplicationStatus;
    currentStageId?: string;
    limit: number;
    cursor: { createdAt: Date; id: string } | null;
  }): Promise<{
    data: ApplicationCatalogRow[];
    hasMore: boolean;
  }>;
  getApplicationDetail(applicationId: string): Promise<ApplicationDetail | null>;
} {
  return {
    async listApplications(input) {
      let query = database
        .selectFrom("applications")
        .innerJoin("candidates", "candidates.id", "applications.candidate_id")
        .innerJoin("jobs", "jobs.id", "applications.job_id")
        .innerJoin("stages", "stages.id", "applications.current_stage_id")
        .select([
          "applications.id",
          "applications.created_at",
          "applications.candidate_id",
          "applications.job_id",
          "applications.status",
          "applications.current_stage_id",
          "stages.name as current_stage_name",
          "candidates.name as candidate_name",
          "candidates.email as candidate_email",
          "jobs.title as job_title",
        ])
        .orderBy("applications.created_at", "desc")
        .orderBy("applications.id", "desc")
        .limit(input.limit + 1);

      if (input.jobId !== undefined) {
        query = query.where("applications.job_id", "=", input.jobId);
      }
      if (input.candidateId !== undefined) {
        query = query.where("applications.candidate_id", "=", input.candidateId);
      }
      if (input.status !== undefined) {
        query = query.where("applications.status", "=", input.status);
      }
      if (input.currentStageId !== undefined) {
        query = query.where(
          "applications.current_stage_id",
          "=",
          input.currentStageId,
        );
      }

      if (input.cursor !== null) {
        const cursorTime = input.cursor.createdAt;
        const cursorId = input.cursor.id;
        query = query.where((eb) =>
          eb.or([
            eb("applications.created_at", "<", cursorTime),
            eb.and([
              eb("applications.created_at", "=", cursorTime),
              eb("applications.id", "<", cursorId),
            ]),
          ]),
        );
      }

      const rows = await query.execute();
      const hasMore = rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;

      return {
        data: pageRows.map((row) => ({
          id: row.id,
          createdAt: row.created_at,
          candidateId: row.candidate_id,
          jobId: row.job_id,
          status: row.status,
          currentStageId: row.current_stage_id,
          currentStageName: row.current_stage_name,
          candidateName: row.candidate_name,
          candidateEmail: row.candidate_email,
          jobTitle: row.job_title,
        })),
        hasMore,
      };
    },
    async getApplicationDetail(applicationId) {
      return database
        .transaction()
        .setIsolationLevel("repeatable read")
        .execute(async (trx) => {
          await sql`set transaction read only`.execute(trx);

          const applicationRow = await trx
            .selectFrom("applications")
            .selectAll()
            .where("id", "=", applicationId)
            .executeTakeFirst();

          if (applicationRow === undefined) {
            return null;
          }

          const candidateRow = await trx
            .selectFrom("candidates")
            .selectAll()
            .where("id", "=", applicationRow.candidate_id)
            .executeTakeFirst();
          const jobRow = await trx
            .selectFrom("jobs")
            .selectAll()
            .where("id", "=", applicationRow.job_id)
            .executeTakeFirst();

          if (candidateRow === undefined || jobRow === undefined) {
            return null;
          }

          const stageRows = await trx
            .selectFrom("stages")
            .selectAll()
            .where("job_id", "=", applicationRow.job_id)
            .orderBy("position", "asc")
            .execute();

          const criterionRows = await trx
            .selectFrom("criteria")
            .selectAll()
            .where("job_id", "=", applicationRow.job_id)
            .orderBy("position", "asc")
            .execute();

          const screeningRows = await trx
            .selectFrom("screening_questions")
            .selectAll()
            .where("job_id", "=", applicationRow.job_id)
            .orderBy("position", "asc")
            .execute();

          const transitionRows = await trx
            .selectFrom("stage_transitions")
            .selectAll()
            .where("application_id", "=", applicationId)
            .orderBy("occurred_at", "asc")
            .orderBy("id", "asc")
            .execute();

          const decisionRows = await trx
            .selectFrom("application_decisions")
            .selectAll()
            .where("application_id", "=", applicationId)
            .orderBy("occurred_at", "asc")
            .orderBy("id", "asc")
            .execute();

          const citedRows =
            decisionRows.length === 0
              ? []
              : await trx
                  .selectFrom("application_decision_cited_evaluations")
                  .select(["decision_id", "evaluation_id"])
                  .where(
                    "decision_id",
                    "in",
                    decisionRows.map((row) => row.id),
                  )
                  .orderBy("evaluation_id", "asc")
                  .execute();

          const citedByDecision = new Map<string, string[]>();
          for (const cited of citedRows) {
            const bucket = citedByDecision.get(cited.decision_id) ?? [];
            bucket.push(cited.evaluation_id);
            citedByDecision.set(cited.decision_id, bucket);
          }

          const evaluationRows = await trx
            .selectFrom("evaluations")
            .selectAll()
            .where("application_id", "=", applicationId)
            .orderBy("recorded_at", "asc")
            .orderBy("id", "asc")
            .execute();

          const responseRows =
            evaluationRows.length === 0
              ? []
              : await trx
                  .selectFrom("evaluation_responses")
                  .selectAll()
                  .where(
                    "evaluation_id",
                    "in",
                    evaluationRows.map((row) => row.id),
                  )
                  .orderBy("criterion_id", "asc")
                  .execute();

          const responsesByEvaluation = new Map<
            string,
            Array<{ criterionId: string; score: number; evidence: string }>
          >();
          for (const response of responseRows) {
            const bucket =
              responsesByEvaluation.get(response.evaluation_id) ?? [];
            bucket.push({
              criterionId: response.criterion_id,
              score: response.score,
              evidence: response.evidence,
            });
            responsesByEvaluation.set(response.evaluation_id, bucket);
          }

          const interviewRows = await trx
            .selectFrom("interview_records")
            .selectAll()
            .where("application_id", "=", applicationId)
            .orderBy("occurred_at", "asc")
            .orderBy("id", "asc")
            .execute();

          const participantRows =
            interviewRows.length === 0
              ? []
              : await trx
                  .selectFrom("interview_participant_snapshots")
                  .selectAll()
                  .where(
                    "interview_record_id",
                    "in",
                    interviewRows.map((row) => row.id),
                  )
                  .orderBy("position", "asc")
                  .execute();

          const participantsByInterview = new Map<
            string,
            InterviewParticipantSnapshot[]
          >();
          for (const participant of participantRows) {
            const bucket =
              participantsByInterview.get(participant.interview_record_id) ??
              [];
            bucket.push({
              name: participant.name,
              role: participant.role,
              actorId: participant.actor_id,
            });
            participantsByInterview.set(
              participant.interview_record_id,
              bucket,
            );
          }

          const noteRows = await trx
            .selectFrom("application_notes")
            .selectAll()
            .where("application_id", "=", applicationId)
            .orderBy("recorded_at", "asc")
            .orderBy("id", "asc")
            .execute();

          const job: Job = mapJobRow({
            row: jobRow,
            stageRows,
            criterionRows,
            screeningRows,
          });

          const stageTransitions: StageTransition[] = transitionRows.map(
            (row) => ({
              id: row.id,
              applicationId: row.application_id,
              fromStageId: row.from_stage_id,
              toStageId: row.to_stage_id,
              actorId: row.actor_id,
              occurredAt: row.occurred_at,
            }),
          );

          const decisions: ApplicationDecision[] = decisionRows.map((row) => ({
            id: row.id,
            applicationId: row.application_id,
            kind: row.kind,
            justification: row.justification,
            actorId: row.actor_id,
            occurredAt: row.occurred_at,
            citedEvaluationIds: citedByDecision.get(row.id) ?? [],
            stageTransitionId: row.stage_transition_id,
          }));

          const evaluations: Evaluation[] = evaluationRows.map((row) => ({
            id: row.id,
            applicationId: row.application_id,
            stageId: row.stage_id,
            actorId: row.actor_id,
            recommendation: row.recommendation,
            responses: responsesByEvaluation.get(row.id) ?? [],
            supersedesEvaluationId: row.supersedes_evaluation_id,
            recordedAt: row.recorded_at,
          }));

          const interviews: InterviewRecord[] = interviewRows.map((row) => ({
            id: row.id,
            applicationId: row.application_id,
            stageId: row.stage_id,
            actorId: row.actor_id,
            summary: row.summary,
            occurredAt: row.occurred_at,
            recordedAt: row.recorded_at,
            participants: participantsByInterview.get(row.id) ?? [],
          }));

          const notes: ApplicationNote[] = noteRows.map((row) => ({
            id: row.id,
            applicationId: row.application_id,
            stageId: row.stage_id,
            actorId: row.actor_id,
            text: row.text,
            recordedAt: row.recorded_at,
          }));

          return {
            application: {
              id: applicationRow.id,
              candidateId: applicationRow.candidate_id,
              jobId: applicationRow.job_id,
              resumeSnapshot: applicationRow.resume_snapshot,
              status: applicationRow.status,
              currentStageId: applicationRow.current_stage_id,
              screeningAnswers: mapScreeningAnswers(
                applicationRow.screening_answers,
              ),
              version: applicationRow.version,
              createdAt: applicationRow.created_at,
              updatedAt: applicationRow.updated_at,
            },
            candidate: {
              id: candidateRow.id,
              name: candidateRow.name,
              normalizedName: candidateRow.normalized_name,
              email: candidateRow.email,
              normalizedEmail: candidateRow.normalized_email,
              version: candidateRow.version,
              createdAt: candidateRow.created_at,
              updatedAt: candidateRow.updated_at,
            },
            job,
            stageTransitions,
            decisions,
            evaluations,
            interviews,
            notes,
          };
        });
    },
  };
}
