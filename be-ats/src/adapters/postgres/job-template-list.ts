import { sql } from "kysely";

import type { JobTemplate } from "../../domain/job-templates/job-template.js";
import type { AtsDatabase } from "./database.js";
import { mapJobTemplateRow } from "./job-template-mapper.js";

export function createPostgresJobTemplateQueries(database: AtsDatabase): {
  listJobTemplates(input: {
    limit: number;
    cursor: { createdAt: Date; id: string } | null;
  }): Promise<{
    data: JobTemplate[];
    hasMore: boolean;
  }>;
  getJobTemplate(templateId: string): Promise<JobTemplate | null>;
} {
  return {
    async listJobTemplates(input) {
      let query = database
        .selectFrom("job_templates")
        .select(["id", "created_at"])
        .orderBy("created_at", "desc")
        .orderBy("id", "desc")
        .limit(input.limit + 1);

      if (input.cursor !== null) {
        const cursorTime = input.cursor.createdAt;
        const cursorId = input.cursor.id;
        query = query.where((eb) =>
          eb.or([
            eb("created_at", "<", cursorTime),
            eb.and([
              eb("created_at", "=", cursorTime),
              eb("id", "<", cursorId),
            ]),
          ]),
        );
      }

      const rows = await query.execute();
      const hasMore = rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;
      const ids = pageRows.map((row) => row.id);

      if (ids.length === 0) {
        return { data: [], hasMore: false };
      }

      const data = await loadJobTemplatesByIds(database, ids);
      return { data, hasMore };
    },
    async getJobTemplate(templateId) {
      const templates = await loadJobTemplatesByIds(database, [templateId]);
      return templates[0] ?? null;
    },
  };
}

async function loadJobTemplatesByIds(
  database: AtsDatabase,
  ids: string[],
): Promise<JobTemplate[]> {
  return database
    .transaction()
    .setIsolationLevel("repeatable read")
    .execute(async (trx) => {
      await sql`set transaction read only`.execute(trx);

      const rows = await trx
        .selectFrom("job_templates")
        .selectAll()
        .where("id", "in", ids)
        .execute();

      const rowsById = new Map(rows.map((row) => [row.id, row]));

      const stageRows = await trx
        .selectFrom("job_template_stages")
        .selectAll()
        .where("job_template_id", "in", ids)
        .orderBy("position", "asc")
        .execute();

      const criterionRows = await trx
        .selectFrom("job_template_criteria")
        .selectAll()
        .where("job_template_id", "in", ids)
        .orderBy("position", "asc")
        .execute();

      const screeningRows = await trx
        .selectFrom("job_template_screening_questions")
        .selectAll()
        .where("job_template_id", "in", ids)
        .orderBy("position", "asc")
        .execute();

      const stagesByTemplate = groupBy(stageRows, (row) => row.job_template_id);
      const criteriaByTemplate = groupBy(
        criterionRows,
        (row) => row.job_template_id,
      );
      const screeningByTemplate = groupBy(
        screeningRows,
        (row) => row.job_template_id,
      );

      const templates: JobTemplate[] = [];
      for (const id of ids) {
        const row = rowsById.get(id);
        if (row === undefined) {
          continue;
        }
        templates.push(
          mapJobTemplateRow({
            row,
            stageRows: stagesByTemplate.get(id) ?? [],
            criterionRows: criteriaByTemplate.get(id) ?? [],
            screeningRows: screeningByTemplate.get(id) ?? [],
          }),
        );
      }
      return templates;
    });
}

function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const bucket = grouped.get(key);
    if (bucket === undefined) {
      grouped.set(key, [item]);
    } else {
      bucket.push(item);
    }
  }
  return grouped;
}
