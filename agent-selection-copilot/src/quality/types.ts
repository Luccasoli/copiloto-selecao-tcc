import type { InsightRecommendation } from "../insights/types.js";
import type { StageCriterion } from "../graph/types.js";

/**
 * QP1 (quality of the scores): one job, graded profiles, blind runs only, and
 * an answer key registered before the first run.
 */

export type QualityJob = {
  jobTitle: string;
  criteria: StageCriterion[];
  /** Screening questions, shared by every profile (same order as the answers). */
  screeningPrompts: string[];
};

export type QualityProfile = {
  id: string;
  /** Role in the gradient, for the report only (never sent to the model). */
  role: string;
  candidate: { name: string; email: string };
  resume: string;
  screeningAnswers: string[];
};

export type QualityTier = "topo" | "meio" | "fundo";

export type GabaritoCriterion = {
  criterionId: string;
  /** Key of `Gabarito.bands`. */
  band: string;
  /** Literal excerpt of the resume or of a screening answer; null = absence. */
  quote: string | null;
  rationale: string;
};

export type GabaritoProfile = {
  profileId: string;
  tier: QualityTier;
  expectedRecommendation: InsightRecommendation[];
  criteria: GabaritoCriterion[];
};

export type Gabarito = {
  /** "rascunho" until the author approves; the runner refuses a draft. */
  status: "rascunho" | "aprovado";
  bands: Record<string, [number, number]>;
  profiles: GabaritoProfile[];
};
