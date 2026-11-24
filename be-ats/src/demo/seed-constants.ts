/**
 * Deterministic synthetic identities for local demo/seed only.
 * Tokens are intentionally insecure and must never be used outside disposable environments.
 */

export const SEED_CLOCK = new Date("2026-07-01T12:00:00.000Z");

export const SEED_RECRUITER_ADA = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  displayName: "Ada Recruiter (synthetic)",
  token: "seed-token-ada-recruiter",
} as const;

export const SEED_RECRUITER_BEN = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  displayName: "Ben Recruiter (synthetic)",
  token: "seed-token-ben-recruiter",
} as const;

export const SEED_AUTOMATION = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  displayName: "Catalog Automation (synthetic)",
  token: "seed-token-catalog-automation",
  allowedOperations: ["createCandidate", "listCandidates", "getCandidate"] as const,
} as const;

export const SEED_INACTIVE_RECRUITER = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  displayName: "Dana Inactive (synthetic)",
  token: "seed-token-dana-inactive",
} as const;

export const SEED_PORTAL = {
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  displayName: "Candidate Portal Automation (synthetic)",
  token: "seed-token-candidate-portal",
  allowedOperations: [
    "requestCandidateAccess",
    "verifyCandidateAccess",
    "revokeCandidateAccessSession",
    "getJobApplyProjection",
    "createCandidateApplication",
    "listMyApplications",
    "getMyApplication",
  ] as const,
} as const;

/**
 * Dedicated automation for the selection copiloto agent runtime.
 * Bearer stays in the runtime env/vault — not handed to the recruiter portal.
 */
export const SEED_SELECTION_COPILOT = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Selection Copilot Automation (synthetic)",
  token: "seed-token-selection-copilot",
  allowedOperations: [
    "listApplications",
    "getApplication",
    "getJob",
    "submitEvaluation",
  ] as const,
} as const;

/**
 * Dedicated automation for the Job creation copiloto agent runtime.
 * Bearer stays in the runtime env/vault — not handed to the recruiter or candidate portal.
 */
export const SEED_JOB_CREATION_COPILOT = {
  id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  displayName: "Job Creation Copilot Automation (synthetic)",
  token: "seed-token-job-creation-copilot",
  allowedOperations: [
    "listJobs",
    "getJob",
    "listJobTemplates",
    "getJobTemplate",
    "createJob",
    "createJobFromTemplate",
    "duplicateJob",
    "updateJobBasics",
    "updateJobRoleDetails",
    "updateJobLocationWorkMode",
    "updateJobCompensation",
    "updateJobRequisition",
    "updateJobHiringTeam",
    "updateJobCandidateForm",
    "reconfigureHiringProcess",
    "reconfigureEvaluationRubric",
    "openJob",
    "suggestJobSources",
    "suggestEvaluationRubric",
  ] as const,
} as const;

/**
 * Deterministic Job id for the seeded open role (`Senior Backend Engineer (Platform)`).
 * Stable deep link for candidate portal demo: `/apply/<SEED_OPEN_JOB_ID>`.
 * Draft `createJob` consumes five generator ids (job + three stages + operationId);
 * the open Job entity id is therefore the sixth.
 */
export const SEED_OPEN_JOB_ID = "10000000-0000-4000-8000-000000000006";

/** Prefixed UUID factory used by seed so generated IDs stay deterministic. */
export function createSeedIdGenerator(start = 1): () => string {
  let next = start;
  return () => {
    const hex = next.toString(16).padStart(12, "0");
    next += 1;
    return `10000000-0000-4000-8000-${hex}`;
  };
}
