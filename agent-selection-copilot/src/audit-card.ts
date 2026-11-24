import type { AuditRecord } from "./audits/types.js";

/**
 * What the portal sees of an audit. The full original-branch suggestion stays
 * in the store: the card shows only the comparison, so the identity-aware
 * suggestion is not offered as an alternative to confirm.
 */
export type AuditView = Pick<
  AuditRecord,
  | "id"
  | "status"
  | "criteriaVersion"
  | "redactionVersion"
  | "blindReused"
  | "comparison"
  | "cost"
  | "latencyMs"
  | "createdAt"
  | "finishedAt"
> & {
  /** Safe recruiter-facing failure note (never the raw provider error). */
  failureMessage: string | null;
};

export type AuditCard = {
  kind: "audit";
  scope: {
    jobId: string;
    applicationId: string;
    delegatedRecruiterId: string;
  };
  candidate: { id: string; name: string };
  stage: { id: string; name: string };
  audit: AuditView;
  assistantMessage: string | null;
};

export const AUDIT_FAILURE_MESSAGE =
  "A auditoria não foi concluída. Você pode pedir de novo.";

export function toAuditView(record: AuditRecord): AuditView {
  return {
    id: record.id,
    status: record.status,
    criteriaVersion: record.criteriaVersion,
    redactionVersion: record.redactionVersion,
    blindReused: record.blindReused,
    comparison: record.comparison,
    cost: record.cost,
    latencyMs: record.latencyMs,
    createdAt: record.createdAt,
    finishedAt: record.finishedAt,
    failureMessage: record.status === "falha" ? AUDIT_FAILURE_MESSAGE : null,
  };
}
