import {
  evaluateJobSectionCompleteness,
  type Job,
} from "../../domain/jobs/job.js";
import type { JobListPage } from "../contracts/queries.js";

export type JobCatalogItem = JobListPage["data"][number];

export type JobListRow = {
  job: Job;
  applicationCount: number;
};

export function toJobCatalogItem(
  job: Job,
  applicationCount: number,
): JobCatalogItem {
  return {
    id: job.id,
    title: job.title,
    status: job.status,
    department: job.department,
    applicationCount,
    jobSections: evaluateJobSectionCompleteness(job),
  };
}
