import { randomUUID } from "node:crypto";

import type { AuditKey, AuditRecord, AuditStore } from "./types.js";

function sameKey(record: AuditRecord, key: AuditKey): boolean {
  return (
    record.applicationId === key.applicationId &&
    record.stageId === key.stageId &&
    record.criteriaVersion === key.criteriaVersion &&
    record.redactionVersion === key.redactionVersion &&
    record.configKey === key.configKey &&
    record.inputsHash === key.inputsHash
  );
}

export function createMemoryAuditStore(): AuditStore {
  const byId = new Map<string, AuditRecord>();
  let sequence = 0;

  function update(id: string, patch: Partial<AuditRecord>): AuditRecord | null {
    const current = byId.get(id);
    if (current === undefined || current.status !== "auditando") {
      return null;
    }
    const now = new Date().toISOString();
    const next = { ...current, ...patch, updatedAt: now, finishedAt: now };
    byId.set(id, next);
    return next;
  }

  return {
    async create(input) {
      const now = new Date(Date.now() + sequence++).toISOString();
      const record: AuditRecord = {
        ...input,
        id: randomUUID(),
        status: "auditando",
        originalEvaluation: null,
        blindEvaluation: null,
        blindReused: null,
        comparison: null,
        cost: null,
        latencyMs: null,
        errorDetail: null,
        createdAt: now,
        updatedAt: now,
        finishedAt: null,
      };
      byId.set(record.id, record);
      return record;
    },

    async get(id) {
      return byId.get(id) ?? null;
    },

    async latest(key) {
      let latest: AuditRecord | null = null;
      for (const record of byId.values()) {
        if (sameKey(record, key) && (latest === null || record.createdAt > latest.createdAt)) {
          latest = record;
        }
      }
      return latest;
    },

    async complete(id, input) {
      return update(id, { ...input, status: "pronto" });
    },

    async fail(id, errorDetail) {
      return update(id, { status: "falha", errorDetail });
    },

    async failStale(errorDetail) {
      let count = 0;
      for (const record of byId.values()) {
        if (update(record.id, { status: "falha", errorDetail }) !== null) {
          count += 1;
        }
      }
      return count;
    },
  };
}
