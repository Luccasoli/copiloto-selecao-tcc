import type { AuditComparison } from "../graph/audit-comparator.js";
import type { InsightCost, InsightSuggestedEvaluation } from "../insights/types.js";

/** Audit lifecycle (ticket 30): runs in background, never writes to the ATS. */
export type AuditStatus = "auditando" | "pronto" | "falha";

export type AuditCost = {
  original: InsightCost;
  blind: InsightCost;
  /** Spent by this audit: original + blind only when blind was not reused. */
  incurred: InsightCost;
};

export type AuditKey = {
  applicationId: string;
  stageId: string;
  criteriaVersion: number;
  redactionVersion: string;
  /** Model + sampling + prompts (ticket 35; was missing from the reuse key). */
  configKey: string | null;
  /** Graph version + texts read by both branches (ticket 35). */
  inputsHash: string;
};

export type AuditRecord = AuditKey & {
  id: string;
  jobId: string;
  status: AuditStatus;
  originalEvaluation: InsightSuggestedEvaluation | null;
  blindEvaluation: InsightSuggestedEvaluation | null;
  /** True when the blind branch reused the Avaliar insight (3 new calls, not 6). */
  blindReused: boolean | null;
  comparison: AuditComparison | null;
  cost: AuditCost | null;
  latencyMs: number | null;
  errorDetail: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
};

export type CompleteAuditInput = {
  originalEvaluation: InsightSuggestedEvaluation;
  blindEvaluation: InsightSuggestedEvaluation;
  blindReused: boolean;
  comparison: AuditComparison;
  cost: AuditCost;
  latencyMs: number;
};

export type AuditStore = {
  create(input: AuditKey & { jobId: string }): Promise<AuditRecord>;
  get(id: string): Promise<AuditRecord | null>;
  /** Most recent audit with this exact key (inputs, model and versions). */
  latest(key: AuditKey): Promise<AuditRecord | null>;
  /** CAS auditando → pronto. */
  complete(id: string, input: CompleteAuditInput): Promise<AuditRecord | null>;
  /** CAS auditando → falha. */
  fail(id: string, errorDetail: string): Promise<AuditRecord | null>;
  /** Boot cleanup: audits left `auditando` by a previous process → falha. */
  failStale(errorDetail: string): Promise<number>;
};
