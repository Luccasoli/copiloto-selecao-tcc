import type { ApplicationStatus } from "../../domain/applications/application.js";
import type { ApplicationListItem } from "../contracts/queries.js";

export type ApplicationCatalogRow = {
  id: string;
  createdAt: Date;
  candidateId: string;
  jobId: string;
  status: ApplicationStatus;
  currentStageId: string;
  currentStageName: string;
  candidateName: string;
  candidateEmail: string;
  jobTitle: string;
};

export type ApplicationCatalogItem = ApplicationListItem;

export function toApplicationCatalogItem(
  row: ApplicationCatalogRow,
): ApplicationCatalogItem {
  return {
    id: row.id,
    candidateId: row.candidateId,
    jobId: row.jobId,
    status: row.status,
    currentStageId: row.currentStageId,
    currentStageName: row.currentStageName,
    candidateName: row.candidateName,
    candidateEmail: row.candidateEmail,
    jobTitle: row.jobTitle,
  };
}
