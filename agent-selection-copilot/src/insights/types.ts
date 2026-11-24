export type InsightStatus =
  | "analisando"
  | "pronto"
  | "falha"
  | "reprovado_na_triagem"
  | "confirmando"
  | "confirmado";

export type InsightRecommendation =
  | "strong_no"
  | "no"
  | "yes"
  | "strong_yes";

export type InsightCriterionScore = {
  criterionId: string;
  criterionName: string;
  score: number;
  evidence: string;
  supportedByText: boolean;
  /**
   * `evidence` located in the original (non-redacted) text; set only after the
   * last LLM role (ticket 29). null = not found or not a quote; absent on
   * insights created before blind evaluation.
   */
  originalEvidence?: string | null;
};

export type InsightAlert = {
  code: string;
  message: string;
  criterionId?: string;
};

export type InsightCost = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export type InsightSuggestedEvaluation = {
  recommendation: InsightRecommendation;
  /** Short Consolidador justification (pt-BR); does not rewrite scores. */
  recommendationRationale: string;
  responses: InsightCriterionScore[];
  alerts: InsightAlert[];
};

export type InsightRecord = {
  id: string;
  jobId: string;
  applicationId: string;
  stageId: string;
  /** Job version at analysis time (criteria version proxy). */
  criteriaVersion: number;
  status: InsightStatus;
  suggestedEvaluation: InsightSuggestedEvaluation | null;
  cost: InsightCost | null;
  errorDetail: string | null;
  /** Set when status is confirmado (Confirm idempotency). */
  confirmedEvaluationId: string | null;
  /** Redactor version the graph read (ticket 29); null = identity visible. */
  redactionVersion: string | null;
  /** Model + sampling + prompts that produced the suggestion (ticket 30). */
  configKey: string | null;
  /** Graph version + hash of the text the roles read (ticket 35). */
  inputsHash: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InsightKey = {
  applicationId: string;
  stageId: string;
  criteriaVersion: number;
};

export type UpsertInsightInput = {
  jobId: string;
  applicationId: string;
  stageId: string;
  criteriaVersion: number;
  status: InsightStatus;
  suggestedEvaluation?: InsightSuggestedEvaluation | null;
  cost?: InsightCost | null;
  errorDetail?: string | null;
  confirmedEvaluationId?: string | null;
  redactionVersion?: string | null;
  configKey?: string | null;
  inputsHash?: string | null;
};

export type InsightStore = {
  get(key: InsightKey): Promise<InsightRecord | null>;
  getById(id: string): Promise<InsightRecord | null>;
  upsert(input: UpsertInsightInput): Promise<InsightRecord>;
  /** Soft-drop insights for this application on other stages (or any stage). */
  invalidateForApplication(
    applicationId: string,
    keepStageId?: string,
  ): Promise<number>;
  /** Hard-delete by id (Descartar / cleanup). Returns false if missing. */
  deleteById(id: string): Promise<boolean>;
  /** Insights for a job (ticket 20 NL / list column). Optional page filter. */
  listByJob(
    jobId: string,
    options?: { applicationIds?: readonly string[] },
  ): Promise<InsightRecord[]>;
  /** CAS pronto → confirmando. Returns null if not claimable. */
  claimForConfirm(id: string): Promise<InsightRecord | null>;
  /** CAS confirmando → confirmado + evaluationId. */
  markConfirmed(
    id: string,
    evaluationId: string,
  ): Promise<InsightRecord | null>;
  /** CAS confirmando → pronto (release after failed ATS write). */
  releaseConfirmClaim(id: string): Promise<InsightRecord | null>;
  /**
   * Startup recovery: every `confirmando` back to `pronto`. A claim left by a
   * process that died between claim and mark would otherwise lock the card.
   * Safe because the ATS write uses a content-derived idempotency key: a
   * reconfirmation with the same content returns the evaluation already
   * written. Returns how many were released.
   */
  releaseStaleConfirmClaims(): Promise<number>;
};
