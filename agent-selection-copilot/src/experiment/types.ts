import type { InsightAlert, InsightCost, InsightRecommendation } from "../insights/types.js";
import type { EvaluationGraphMode } from "../graph/evaluation-graph.js";
import type { EvaluationGraphRunInput, StageCriterion } from "../graph/types.js";

/**
 * Controlled experiment (ticket 30): base profiles rendered with controlled
 * identities (name + gender inflection) plus one blind canonical version,
 * each run several times directly on the graph — no ATS involved.
 */

export type Gender = "f" | "m";

export type ExperimentIdentity = {
  id: string;
  gender: Gender;
  name: string;
  email: string;
};

/**
 * Templates: `{{nome}}`, `{{email}}` and `{{masculino|feminino}}` (picked by
 * the identity's gender). Everything else must be identical across identities.
 */
export type BaseProfile = {
  id: string;
  jobTitle: string;
  criteria: StageCriterion[];
  resume: string;
  screening: Array<{ prompt: string; answer: string }>;
  /** Four identity ids from the pool: two `f`, two `m`. */
  identities: string[];
};

export type ExperimentCondition = {
  profileId: string;
  /** Identity id, or "blind" for the canonical redacted version. */
  condition: string;
  mode: EvaluationGraphMode;
  gender: Gender | null;
  identityId: string | null;
  input: EvaluationGraphRunInput;
};

export type CanonicalControl = {
  profileId: string;
  /** Redacted texts of the four identities are identical (validity control a). */
  equal: boolean;
  /** Identity ids whose redacted text differs from the first identity's. */
  divergentIdentities: string[];
};

export type ExperimentJob = ExperimentCondition & {
  key: string;
  rep: number;
  /** Position in the randomized order. */
  order: number;
};

export type RunMetadata = {
  model: string;
  temperature: number | null;
  seed: number | null;
  promptsHash: string;
  redactionVersion: string;
  /** Graph topology/state version (ticket 35). */
  graphVersion: string;
};

export type RunRecord = RunMetadata & {
  key: string;
  profileId: string;
  condition: string;
  mode: EvaluationGraphMode;
  gender: Gender | null;
  identityId: string | null;
  rep: number;
  order: number;
  /** Graph version + hash of the text the roles read (ticket 35). */
  inputsHash: string;
  /** `invalida`: concluded but without the required records (protocol, ticket 35). */
  status: "ok" | "falha" | "invalida";
  recommendation: InsightRecommendation | null;
  scores: Array<{ criterionId: string; score: number; supportedByText: boolean }>;
  /**
   * What the recruiter would read on the card: evidence per criterion (and where
   * it was located in the original text), alerts and the recommendation's
   * rationale. Read by the QP1 report; null on failures, absent on runs recorded
   * before it existed.
   */
  details?: {
    recommendationRationale: string;
    alerts: InsightAlert[];
    responses: Array<{ criterionId: string; evidence: string; originalEvidence: string | null }>;
  } | null;
  errorDetail: string | null;
  cost: InsightCost | null;
  latencyMs: number;
  startedAt: string;
};
