import { randomUUID } from "node:crypto";
import type { Pool } from "pg";

import type { AuditComparison } from "../graph/audit-comparator.js";
import type { InsightSuggestedEvaluation } from "../insights/types.js";
import type { AuditCost, AuditRecord, AuditStatus, AuditStore } from "./types.js";

type AuditRow = {
  id: string;
  job_id: string;
  application_id: string;
  stage_id: string;
  criteria_version: number;
  redaction_version: string;
  config_key: string | null;
  inputs_hash: string | null;
  status: AuditStatus;
  original_evaluation: InsightSuggestedEvaluation | null;
  blind_evaluation: InsightSuggestedEvaluation | null;
  blind_reused: boolean | null;
  comparison: AuditComparison | null;
  cost: AuditCost | null;
  latency_ms: number | null;
  error_detail: string | null;
  created_at: Date;
  updated_at: Date;
  finished_at: Date | null;
};

function rowToRecord(row: AuditRow): AuditRecord {
  return {
    id: row.id,
    jobId: row.job_id,
    applicationId: row.application_id,
    stageId: row.stage_id,
    criteriaVersion: row.criteria_version,
    redactionVersion: row.redaction_version,
    configKey: row.config_key,
    // Audits from before ticket 35 have no hash and never match a new key.
    inputsHash: row.inputs_hash ?? "",
    status: row.status,
    originalEvaluation: row.original_evaluation,
    blindEvaluation: row.blind_evaluation,
    blindReused: row.blind_reused,
    comparison: row.comparison,
    cost: row.cost,
    latencyMs: row.latency_ms,
    errorDetail: row.error_detail,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    finishedAt: row.finished_at?.toISOString() ?? null,
  };
}

const MIGRATE_SQL = `
CREATE SCHEMA IF NOT EXISTS selection_copilot;

CREATE TABLE IF NOT EXISTS selection_copilot.audits (
  id UUID PRIMARY KEY,
  job_id UUID NOT NULL,
  application_id UUID NOT NULL,
  stage_id UUID NOT NULL,
  criteria_version INTEGER NOT NULL,
  redaction_version TEXT NOT NULL,
  status TEXT NOT NULL,
  original_evaluation JSONB,
  blind_evaluation JSONB,
  blind_reused BOOLEAN,
  comparison JSONB,
  cost JSONB,
  latency_ms INTEGER,
  error_detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS audits_application_idx
  ON selection_copilot.audits (application_id, stage_id, criteria_version, redaction_version, created_at DESC);

ALTER TABLE selection_copilot.audits
  ADD COLUMN IF NOT EXISTS config_key TEXT;

ALTER TABLE selection_copilot.audits
  ADD COLUMN IF NOT EXISTS inputs_hash TEXT;
`;

export async function migrateAuditSchema(pool: Pool): Promise<void> {
  await pool.query(MIGRATE_SQL);
}

export function createPostgresAuditStore(pool: Pool): AuditStore {
  async function one(sql: string, params: unknown[]): Promise<AuditRecord | null> {
    const result = await pool.query<AuditRow>(sql, params);
    const row = result.rows[0];
    return row === undefined ? null : rowToRecord(row);
  }

  return {
    async create(input) {
      const record = await one(
        `INSERT INTO selection_copilot.audits (
           id, job_id, application_id, stage_id, criteria_version, redaction_version,
           config_key, inputs_hash, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'auditando')
         RETURNING *`,
        [
          randomUUID(),
          input.jobId,
          input.applicationId,
          input.stageId,
          input.criteriaVersion,
          input.redactionVersion,
          input.configKey,
          input.inputsHash,
        ],
      );
      if (record === null) {
        throw new Error("Audit insert returned no row");
      }
      return record;
    },

    async get(id) {
      return one(`SELECT * FROM selection_copilot.audits WHERE id = $1`, [id]);
    },

    async latest(key) {
      return one(
        `SELECT * FROM selection_copilot.audits
         WHERE application_id = $1 AND stage_id = $2
           AND criteria_version = $3 AND redaction_version = $4
           AND config_key IS NOT DISTINCT FROM $5 AND inputs_hash = $6
         ORDER BY created_at DESC
         LIMIT 1`,
        [
          key.applicationId,
          key.stageId,
          key.criteriaVersion,
          key.redactionVersion,
          key.configKey,
          key.inputsHash,
        ],
      );
    },

    async complete(id, input) {
      return one(
        `UPDATE selection_copilot.audits
         SET status = 'pronto',
             original_evaluation = $2::jsonb,
             blind_evaluation = $3::jsonb,
             blind_reused = $4,
             comparison = $5::jsonb,
             cost = $6::jsonb,
             latency_ms = $7,
             updated_at = NOW(),
             finished_at = NOW()
         WHERE id = $1 AND status = 'auditando'
         RETURNING *`,
        [
          id,
          JSON.stringify(input.originalEvaluation),
          JSON.stringify(input.blindEvaluation),
          input.blindReused,
          JSON.stringify(input.comparison),
          JSON.stringify(input.cost),
          Math.round(input.latencyMs),
        ],
      );
    },

    async fail(id, errorDetail) {
      return one(
        `UPDATE selection_copilot.audits
         SET status = 'falha', error_detail = $2, updated_at = NOW(), finished_at = NOW()
         WHERE id = $1 AND status = 'auditando'
         RETURNING *`,
        [id, errorDetail],
      );
    },

    async failStale(errorDetail) {
      const result = await pool.query(
        `UPDATE selection_copilot.audits
         SET status = 'falha', error_detail = $1, updated_at = NOW(), finished_at = NOW()
         WHERE status = 'auditando'`,
        [errorDetail],
      );
      return result.rowCount ?? 0;
    },
  };
}
