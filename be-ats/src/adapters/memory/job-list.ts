import type { Job, JobStatus } from "../../domain/jobs/job.js";
import type { JobListRow } from "../../application/jobs/job-catalog-item.js";
import type { MemoryState } from "./transaction-manager.js";

export function createMemoryJobQueries(state: MemoryState): {
  listJobs(input: {
    status?: JobStatus;
    limit: number;
    cursor: { createdAt: Date; id: string } | null;
  }): Promise<{
    data: JobListRow[];
    hasMore: boolean;
  }>;
  getJob(jobId: string): Promise<Job | null>;
} {
  return {
    listJobs(input) {
      let jobs = [...state.jobs.values()];
      if (input.status !== undefined) {
        jobs = jobs.filter((job) => job.status === input.status);
      }

      jobs.sort((left, right) => {
        const byTime = right.createdAt.getTime() - left.createdAt.getTime();
        if (byTime !== 0) {
          return byTime;
        }
        return right.id < left.id ? -1 : right.id > left.id ? 1 : 0;
      });

      if (input.cursor !== null) {
        const cursorTime = input.cursor.createdAt.getTime();
        const cursorId = input.cursor.id;
        jobs = jobs.filter((job) => {
          const createdAt = job.createdAt.getTime();
          if (createdAt < cursorTime) {
            return true;
          }
          if (createdAt > cursorTime) {
            return false;
          }
          return job.id < cursorId;
        });
      }

      const pageItems = jobs.slice(0, input.limit);
      const hasMore = jobs.length > input.limit;

      return Promise.resolve({
        data: pageItems.map((job) => {
          let applicationCount = 0;
          for (const application of state.applications.values()) {
            if (application.jobId === job.id) {
              applicationCount += 1;
            }
          }
          return {
            job: {
              ...job,
              stages: job.stages.map((stage) => ({ ...stage })),
              criteria: job.criteria.map((criterion) => ({ ...criterion })),
              screeningQuestions: job.screeningQuestions.map((question) => ({
                ...question,
              })),
            },
            applicationCount,
          };
        }),
        hasMore,
      });
    },
    getJob(jobId) {
      const job = state.jobs.get(jobId);
      if (job === undefined) {
        return Promise.resolve(null);
      }

      return Promise.resolve({
        ...job,
        stages: job.stages.map((stage) => ({ ...stage })),
        criteria: job.criteria.map((criterion) => ({ ...criterion })),
        screeningQuestions: job.screeningQuestions.map((question) => ({
          ...question,
        })),
      });
    },
  };
}
