import type { Pool } from "pg";
import { randomUUID } from "node:crypto";

import type {
  InsightKey,
  InsightRecord,
  InsightStatus,
  InsightStore,
  InsightSuggestedEvaluation,
  InsightCost,
  UpsertInsightInput,
} from "./types.js";

type InsightRow = {
  id: string;
  job_id: string;
  application_id: string;
  stage_id: string;
  criteria_version: number;
  status: InsightStatus;
  suggested_evaluation: InsightSuggestedEvaluation | null;
  cost: InsightCost | null;
  error_detail: string | null;
  confirmed_evaluation_id: string | null;
  redaction_version: string | null;
  config_key: string | null;
  inputs_hash: string | null;
  created_at: Date;
  updated_at: Date;
};

function rowToRecord(row: InsightRow): InsightRecord {
  return {
    id: row.id,
    jobId: row.job_id,
    applicationId: row.application_id,
    stageId: row.stage_id,
    criteriaVersion: row.criteria_version,
    status: row.status,
    suggestedEvaluation: row.suggested_evaluation,
    cost: row.cost,
    errorDetail: row.error_detail,
    confirmedEvaluationId: row.confirmed_evaluation_id,
    redactionVersion: row.redaction_version,
    configKey: row.config_key,
    inputsHash: row.inputs_hash,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

const MIGRATE_SQL = `
CREATE SCHEMA IF NOT EXISTS selection_copilot;

CREATE TABLE IF NOT EXISTS selection_copilot.insights (
  id UUID PRIMARY KEY,
  job_id UUID NOT NULL,
  application_id UUID NOT NULL,
  stage_id UUID NOT NULL,
  criteria_version INTEGER NOT NULL,
  status TEXT NOT NULL,
  suggested_evaluation JSONB,
  cost JSONB,
  error_detail TEXT,
  confirmed_evaluation_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (application_id, stage_id, criteria_version)
);

CREATE INDEX IF NOT EXISTS insights_application_idx
  ON selection_copilot.insights (application_id);

CREATE INDEX IF NOT EXISTS insights_job_idx
  ON selection_copilot.insights (job_id);

ALTER TABLE selection_copilot.insights
  ADD COLUMN IF NOT EXISTS confirmed_evaluation_id UUID;

ALTER TABLE selection_copilot.insights
  ADD COLUMN IF NOT EXISTS redaction_version TEXT;

ALTER TABLE selection_copilot.insights
  ADD COLUMN IF NOT EXISTS config_key TEXT;

ALTER TABLE selection_copilot.insights
  ADD COLUMN IF NOT EXISTS inputs_hash TEXT;
`;

export async function migrateInsightSchema(pool: Pool): Promise<void> {
  await pool.query(MIGRATE_SQL);
}

export function createPostgresInsightStore(pool: Pool): InsightStore {
  return {
    async get(key: InsightKey) {
      const result = await pool.query<InsightRow>(
        `SELECT *
         FROM selection_copilot.insights
         WHERE application_id = $1
           AND stage_id = $2
           AND criteria_version = $3`,
        [key.applicationId, key.stageId, key.criteriaVersion],
      );
      const row = result.rows[0];
      return row === undefined ? null : rowToRecord(row);
    },

    async getById(id) {
      const result = await pool.query<InsightRow>(
        `SELECT * FROM selection_copilot.insights WHERE id = $1`,
        [id],
      );
      const row = result.rows[0];
      return row === undefined ? null : rowToRecord(row);
    },

    async upsert(input: UpsertInsightInput) {
      const existing = await this.get(input);
      const id = existing?.id ?? randomUUID();
      const suggestedEvaluation =
        input.suggestedEvaluation !== undefined
          ? input.suggestedEvaluation
          : (existing?.suggestedEvaluation ?? null);
      const cost =
        input.cost !== undefined ? input.cost : (existing?.cost ?? null);
      const errorDetail =
        input.errorDetail !== undefined
          ? input.errorDetail
          : (existing?.errorDetail ?? null);
      const confirmedEvaluationId =
        input.confirmedEvaluationId !== undefined
          ? input.confirmedEvaluationId
          : input.status === "pronto" ||
              input.status === "analisando" ||
              input.status === "falha"
            ? null
            : (existing?.confirmedEvaluationId ?? null);
      const redactionVersion =
        input.redactionVersion !== undefined
          ? input.redactionVersion
          : (existing?.redactionVersion ?? null);
      const configKey =
        input.configKey !== undefined ? input.configKey : (existing?.configKey ?? null);
      const inputsHash =
        input.inputsHash !== undefined ? input.inputsHash : (existing?.inputsHash ?? null);

      const result = await pool.query<InsightRow>(
        `INSERT INTO selection_copilot.insights (
           id, job_id, application_id, stage_id, criteria_version,
           status, suggested_evaluation, cost, error_detail, confirmed_evaluation_id,
           redaction_version, config_key, inputs_hash
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11, $12, $13
         )
         ON CONFLICT (application_id, stage_id, criteria_version)
         DO UPDATE SET
           job_id = EXCLUDED.job_id,
           status = EXCLUDED.status,
           suggested_evaluation = EXCLUDED.suggested_evaluation,
           cost = EXCLUDED.cost,
           error_detail = EXCLUDED.error_detail,
           confirmed_evaluation_id = EXCLUDED.confirmed_evaluation_id,
           redaction_version = EXCLUDED.redaction_version,
           config_key = EXCLUDED.config_key,
           inputs_hash = EXCLUDED.inputs_hash,
           updated_at = NOW()
         RETURNING *`,
        [
          id,
          input.jobId,
          input.applicationId,
          input.stageId,
          input.criteriaVersion,
          input.status,
          JSON.stringify(suggestedEvaluation),
          JSON.stringify(cost),
          errorDetail,
          confirmedEvaluationId,
          redactionVersion,
          configKey,
          inputsHash,
        ],
      );
      const row = result.rows[0];
      if (row === undefined) {
        throw new Error("Insight upsert returned no row");
      }
      return rowToRecord(row);
    },

    async invalidateForApplication(applicationId, keepStageId) {
      if (keepStageId === undefined) {
        const result = await pool.query(
          `DELETE FROM selection_copilot.insights WHERE application_id = $1`,
          [applicationId],
        );
        return result.rowCount ?? 0;
      }
      const result = await pool.query(
        `DELETE FROM selection_copilot.insights
         WHERE application_id = $1 AND stage_id <> $2`,
        [applicationId, keepStageId],
      );
      return result.rowCount ?? 0;
    },

    async deleteById(id) {
      const result = await pool.query(
        `DELETE FROM selection_copilot.insights WHERE id = $1`,
        [id],
      );
      return (result.rowCount ?? 0) > 0;
    },

    async listByJob(jobId, options) {
      const applicationIds = options?.applicationIds;
      if (applicationIds !== undefined && applicationIds.length === 0) {
        return [];
      }
      if (applicationIds !== undefined) {
        const result = await pool.query<InsightRow>(
          `SELECT *
           FROM selection_copilot.insights
           WHERE job_id = $1
             AND application_id = ANY($2::uuid[])
           ORDER BY updated_at DESC`,
          [jobId, [...applicationIds]],
        );
        return result.rows.map(rowToRecord);
      }
      const result = await pool.query<InsightRow>(
        `SELECT *
         FROM selection_copilot.insights
         WHERE job_id = $1
         ORDER BY updated_at DESC`,
        [jobId],
      );
      return result.rows.map(rowToRecord);
    },

    async claimForConfirm(id) {
      const result = await pool.query<InsightRow>(
        `UPDATE selection_copilot.insights
         SET status = 'confirmando', updated_at = NOW()
         WHERE id = $1 AND status = 'pronto'
         RETURNING *`,
        [id],
      );
      const row = result.rows[0];
      return row === undefined ? null : rowToRecord(row);
    },

    async markConfirmed(id, evaluationId) {
      const result = await pool.query<InsightRow>(
        `UPDATE selection_copilot.insights
         SET status = 'confirmado',
             confirmed_evaluation_id = $2,
             updated_at = NOW()
         WHERE id = $1 AND status = 'confirmando'
         RETURNING *`,
        [id, evaluationId],
      );
      const row = result.rows[0];
      return row === undefined ? null : rowToRecord(row);
    },

    async releaseConfirmClaim(id) {
      const result = await pool.query<InsightRow>(
        `UPDATE selection_copilot.insights
         SET status = 'pronto', updated_at = NOW()
         WHERE id = $1 AND status = 'confirmando'
         RETURNING *`,
        [id],
      );
      const row = result.rows[0];
      return row === undefined ? null : rowToRecord(row);
    },

    async releaseStaleConfirmClaims() {
      const result = await pool.query(
        `UPDATE selection_copilot.insights
         SET status = 'pronto', updated_at = NOW()
         WHERE status = 'confirmando'`,
      );
      return result.rowCount ?? 0;
    },
  };
}
