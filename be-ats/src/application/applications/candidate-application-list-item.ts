import type { ApplicationDetail } from "./application-detail-representation.js";
import type { CandidateApplicationListItem } from "../contracts/queries.js";
import { toCandidateApplicationStatusLabel } from "./candidate-application-status-label.js";

export function hasScreeningKnockoutDecision(
  detail: ApplicationDetail,
): boolean {
  return detail.decisions.some(
    (decision) => decision.kind === "screening_knockout",
  );
}

export function toCandidateApplicationListItem(
  detail: ApplicationDetail,
): CandidateApplicationListItem {
  const screeningKnockout = hasScreeningKnockoutDecision(detail);
  return {
    id: detail.application.id,
    jobId: detail.application.jobId,
    jobTitle: detail.job.title,
    status: detail.application.status,
    statusLabel: toCandidateApplicationStatusLabel({
      status: detail.application.status,
      screeningKnockout,
    }),
    screeningKnockout,
  };
}
