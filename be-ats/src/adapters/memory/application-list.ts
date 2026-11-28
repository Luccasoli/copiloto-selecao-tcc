import type { ApplicationCatalogRow } from "../../application/applications/application-catalog-item.js";
import type { ApplicationDetail } from "../../application/applications/application-detail-representation.js";
import type {
  ApplicationDecision,
  ApplicationStatus,
  StageTransition,
} from "../../domain/applications/application.js";
import type { ApplicationNote } from "../../domain/application-notes/application-note.js";
import type { Evaluation } from "../../domain/evaluations/evaluation.js";
import type { InterviewRecord } from "../../domain/interviews/interview.js";
import type { MemoryState } from "./transaction-manager.js";

export function createMemoryApplicationQueries(state: MemoryState): {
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
    listApplications(input) {
      let applications = [...state.applications.values()];
      if (input.jobId !== undefined) {
        applications = applications.filter(
          (application) => application.jobId === input.jobId,
        );
      }
      if (input.candidateId !== undefined) {
        applications = applications.filter(
          (application) => application.candidateId === input.candidateId,
        );
      }
      if (input.status !== undefined) {
        applications = applications.filter(
          (application) => application.status === input.status,
        );
      }
      if (input.currentStageId !== undefined) {
        applications = applications.filter(
          (application) => application.currentStageId === input.currentStageId,
        );
      }

      applications.sort((left, right) => {
        const byTime = right.createdAt.getTime() - left.createdAt.getTime();
        if (byTime !== 0) {
          return byTime;
        }
        return right.id < left.id ? -1 : right.id > left.id ? 1 : 0;
      });

      if (input.cursor !== null) {
        const cursorTime = input.cursor.createdAt.getTime();
        const cursorId = input.cursor.id;
        applications = applications.filter((application) => {
          const createdAt = application.createdAt.getTime();
          if (createdAt < cursorTime) {
            return true;
          }
          if (createdAt > cursorTime) {
            return false;
          }
          return application.id < cursorId;
        });
      }

      const pageItems = applications.slice(0, input.limit);
      const hasMore = applications.length > input.limit;

      const data: ApplicationCatalogRow[] = [];
      for (const application of pageItems) {
        const candidate = state.candidates.get(application.candidateId);
        const job = state.jobs.get(application.jobId);
        if (candidate === undefined || job === undefined) {
          continue;
        }
        const stage = job.stages.find(
          (entry) => entry.id === application.currentStageId,
        );
        if (stage === undefined) {
          continue;
        }
        data.push({
          id: application.id,
          createdAt: application.createdAt,
          candidateId: application.candidateId,
          jobId: application.jobId,
          status: application.status,
          currentStageId: application.currentStageId,
          currentStageName: stage.name,
          candidateName: candidate.name,
          candidateEmail: candidate.email,
          jobTitle: job.title,
        });
      }

      return Promise.resolve({ data, hasMore });
    },
    getApplicationDetail(applicationId) {
      const application = state.applications.get(applicationId);
      if (application === undefined) {
        return Promise.resolve(null);
      }

      const candidate = state.candidates.get(application.candidateId);
      const job = state.jobs.get(application.jobId);
      if (candidate === undefined || job === undefined) {
        return Promise.resolve(null);
      }

      const stageTransitions: StageTransition[] = [];
      for (const entry of state.stageTransitions.values()) {
        if (entry.transition.applicationId === applicationId) {
          stageTransitions.push({ ...entry.transition });
        }
      }

      const decisions: ApplicationDecision[] = [];
      for (const decision of state.applicationDecisions.values()) {
        if (decision.applicationId === applicationId) {
          decisions.push({
            ...decision,
            citedEvaluationIds: [...decision.citedEvaluationIds],
          });
        }
      }

      const evaluations: Evaluation[] = [];
      for (const evaluation of state.evaluations.values()) {
        if (evaluation.applicationId === applicationId) {
          evaluations.push({
            ...evaluation,
            responses: evaluation.responses.map((response) => ({
              ...response,
            })),
          });
        }
      }

      const interviews: InterviewRecord[] = [];
      for (const interview of state.interviews.values()) {
        if (interview.applicationId === applicationId) {
          interviews.push({
            ...interview,
            participants: interview.participants.map((participant) => ({
              ...participant,
            })),
          });
        }
      }

      const notes: ApplicationNote[] = [];
      for (const note of state.applicationNotes.values()) {
        if (note.applicationId === applicationId) {
          notes.push({ ...note });
        }
      }

      const detail: ApplicationDetail = {
        application: { ...application },
        candidate: { ...candidate },
        job: {
          ...job,
          stages: job.stages.map((stage) => ({ ...stage })),
          criteria: job.criteria.map((criterion) => ({ ...criterion })),
        },
        stageTransitions,
        decisions,
        evaluations,
        interviews,
        notes,
      };
      return Promise.resolve(detail);
    },
  };
}
