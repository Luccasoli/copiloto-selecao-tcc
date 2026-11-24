import type { ApplicationStatus } from "../../domain/applications/application.js";

export function toCandidateApplicationStatusLabel(input: {
  status: ApplicationStatus;
  screeningKnockout: boolean;
}): string {
  if (input.screeningKnockout) {
    return "Screening knockout";
  }

  switch (input.status) {
    case "active":
      return "Active";
    case "hired":
      return "Hired";
    case "rejected":
      return "Rejected";
    case "withdrawn":
      return "Withdrawn";
  }
}
