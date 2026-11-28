import { randomUUID } from "node:crypto";

import type {
  InsightKey,
  InsightRecord,
  InsightStore,
  UpsertInsightInput,
} from "./types.js";

function keyOf(key: InsightKey): string {
  return `${key.applicationId}:${key.stageId}:${key.criteriaVersion}`;
}

export function createMemoryInsightStore(): InsightStore {
  const byKey = new Map<string, InsightRecord>();
  const keyById = new Map<string, string>();

  function write(record: InsightRecord, mapKey: string): InsightRecord {
    byKey.set(mapKey, record);
    keyById.set(record.id, mapKey);
    return record;
  }

  return {
    async get(key) {
      return byKey.get(keyOf(key)) ?? null;
    },

    async getById(id) {
      const mapKey = keyById.get(id);
      if (mapKey === undefined) {
        return null;
      }
      return byKey.get(mapKey) ?? null;
    },

    async upsert(input: UpsertInsightInput) {
      const mapKey = keyOf(input);
      const existing = byKey.get(mapKey);
      const now = new Date().toISOString();
      const record: InsightRecord = {
        id: existing?.id ?? randomUUID(),
        jobId: input.jobId,
        applicationId: input.applicationId,
        stageId: input.stageId,
        criteriaVersion: input.criteriaVersion,
        status: input.status,
        suggestedEvaluation:
          input.suggestedEvaluation !== undefined
            ? input.suggestedEvaluation
            : (existing?.suggestedEvaluation ?? null),
        cost: input.cost !== undefined ? input.cost : (existing?.cost ?? null),
        errorDetail:
          input.errorDetail !== undefined
            ? input.errorDetail
            : (existing?.errorDetail ?? null),
        confirmedEvaluationId:
          input.confirmedEvaluationId !== undefined
            ? input.confirmedEvaluationId
            : input.status === "pronto" ||
                input.status === "analisando" ||
                input.status === "falha"
              ? null
              : (existing?.confirmedEvaluationId ?? null),
        redactionVersion:
          input.redactionVersion !== undefined
            ? input.redactionVersion
            : (existing?.redactionVersion ?? null),
        configKey:
          input.configKey !== undefined ? input.configKey : (existing?.configKey ?? null),
        inputsHash:
          input.inputsHash !== undefined ? input.inputsHash : (existing?.inputsHash ?? null),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      return write(record, mapKey);
    },

    async invalidateForApplication(applicationId, keepStageId) {
      let removed = 0;
      for (const [mapKey, record] of byKey) {
        if (record.applicationId !== applicationId) {
          continue;
        }
        if (keepStageId !== undefined && record.stageId === keepStageId) {
          continue;
        }
        byKey.delete(mapKey);
        keyById.delete(record.id);
        removed += 1;
      }
      return removed;
    },

    async deleteById(id) {
      const mapKey = keyById.get(id);
      if (mapKey === undefined) {
        return false;
      }
      byKey.delete(mapKey);
      keyById.delete(id);
      return true;
    },

    async listByJob(jobId, options) {
      const idFilter =
        options?.applicationIds !== undefined
          ? new Set(options.applicationIds)
          : null;
      return [...byKey.values()]
        .filter((record) => {
          if (record.jobId !== jobId) {
            return false;
          }
          if (idFilter !== null && !idFilter.has(record.applicationId)) {
            return false;
          }
          return true;
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },

    async claimForConfirm(id) {
      const mapKey = keyById.get(id);
      if (mapKey === undefined) {
        return null;
      }
      const existing = byKey.get(mapKey);
      if (existing === undefined || existing.status !== "pronto") {
        return null;
      }
      return write(
        {
          ...existing,
          status: "confirmando",
          updatedAt: new Date().toISOString(),
        },
        mapKey,
      );
    },

    async markConfirmed(id, evaluationId) {
      const mapKey = keyById.get(id);
      if (mapKey === undefined) {
        return null;
      }
      const existing = byKey.get(mapKey);
      if (existing === undefined || existing.status !== "confirmando") {
        return null;
      }
      return write(
        {
          ...existing,
          status: "confirmado",
          confirmedEvaluationId: evaluationId,
          updatedAt: new Date().toISOString(),
        },
        mapKey,
      );
    },

    async releaseConfirmClaim(id) {
      const mapKey = keyById.get(id);
      if (mapKey === undefined) {
        return null;
      }
      const existing = byKey.get(mapKey);
      if (existing === undefined || existing.status !== "confirmando") {
        return null;
      }
      return write(
        {
          ...existing,
          status: "pronto",
          updatedAt: new Date().toISOString(),
        },
        mapKey,
      );
    },

    async releaseStaleConfirmClaims() {
      let count = 0;
      for (const [mapKey, record] of byKey) {
        if (record.status !== "confirmando") {
          continue;
        }
        write(
          { ...record, status: "pronto", updatedAt: new Date().toISOString() },
          mapKey,
        );
        count += 1;
      }
      return count;
    },
  };
}
