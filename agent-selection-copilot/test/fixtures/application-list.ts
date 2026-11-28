import type { ApplicationListItem } from "../../src/ats-types.js";
import {
  FIXTURE_APPLICATION_ID,
  FIXTURE_JOB_ID,
  FIXTURE_STAGE_SCREENING_ID,
} from "./application-detail.js";

export function fixtureApplicationListItem(
  overrides: Partial<ApplicationListItem> = {},
): ApplicationListItem {
  return {
    id: FIXTURE_APPLICATION_ID,
    candidateId: "40000000-0000-4000-8000-000000000001",
    jobId: FIXTURE_JOB_ID,
    status: "active",
    currentStageId: FIXTURE_STAGE_SCREENING_ID,
    currentStageName: "Screening",
    candidateName: "Jane Doe",
    candidateEmail: "jane@example.com",
    jobTitle: "Senior Backend Engineer (Platform)",
    ...overrides,
  };
}
