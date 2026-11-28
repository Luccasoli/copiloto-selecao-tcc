import { sql } from "kysely";

import type { CandidateCatalogRow } from "../../application/candidates/candidate-catalog-item.js";
import {
  normalizeCandidateEmail,
  normalizeCandidateName,
  type Candidate,
} from "../../domain/candidates/candidate.js";
import type { AtsDatabase } from "./database.js";

export function createPostgresCandidateQueries(database: AtsDatabase): {
  listCandidates(input: {
    q?: string;
    limit: number;
    cursor: { createdAt: Date; id: string } | null;
  }): Promise<{
    data: CandidateCatalogRow[];
    hasMore: boolean;
  }>;
  getCandidate(candidateId: string): Promise<Candidate | null>;
} {
  return {
    async listCandidates(input) {
      let query = database
        .selectFrom("candidates")
        .select([
          "candidates.id",
          "candidates.created_at",
          "candidates.name",
          "candidates.email",
          sql<number>`(
            select count(*)::int
            from applications
            where applications.candidate_id = candidates.id
          )`.as("application_count"),
        ])
        .orderBy("candidates.created_at", "desc")
        .orderBy("candidates.id", "desc")
        .limit(input.limit + 1);

      if (input.q !== undefined) {
        const nameNeedle = normalizeCandidateName(input.q);
        const emailNeedle = normalizeCandidateEmail(input.q);
        query = query.where(
          sql<boolean>`strpos(normalized_name, ${nameNeedle}) > 0
            or strpos(normalized_email, ${emailNeedle}) > 0`,
        );
      }

      if (input.cursor !== null) {
        const cursorTime = input.cursor.createdAt;
        const cursorId = input.cursor.id;
        query = query.where((eb) =>
          eb.or([
            eb("candidates.created_at", "<", cursorTime),
            eb.and([
              eb("candidates.created_at", "=", cursorTime),
              eb("candidates.id", "<", cursorId),
            ]),
          ]),
        );
      }

      const rows = await query.execute();
      const hasMore = rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;

      return {
        data: pageRows.map((row) => ({
          id: row.id,
          createdAt: row.created_at,
          name: row.name,
          email: row.email,
          applicationCount: row.application_count,
        })),
        hasMore,
      };
    },
    async getCandidate(candidateId) {
      const row = await database
        .selectFrom("candidates")
        .selectAll()
        .where("id", "=", candidateId)
        .executeTakeFirst();

      if (row === undefined) {
        return null;
      }

      return {
        id: row.id,
        name: row.name,
        normalizedName: row.normalized_name,
        email: row.email,
        normalizedEmail: row.normalized_email,
        version: row.version,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    },
  };
}
