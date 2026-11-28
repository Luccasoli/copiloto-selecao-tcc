import { sql } from "kysely";

import type { JobListRow } from "../../application/jobs/job-catalog-item.js";
import type { Job, JobStatus } from "../../domain/jobs/job.js";
import type { AtsDatabase } from "./database.js";
import { mapJobRow } from "./job-mapper.js";

export function createPostgresJobQueries(database: AtsDatabase): {
  listJobs(input: {
    status?: JobStatus;
    limit: number;
    cursor: { createdAt: Date; id: string } | null;
  }): Promise<{
    data: JobListRow[];
    hasMore: boolean;
  }>;
  getJob(jobId: string): Promise<Job | null>;
} {
  return {
    async listJobs(input) {
      let query = database
        .selectFrom("jobs")
        .select(["id", "created_at"])
        .orderBy("created_at", "desc")
        .orderBy("id", "desc")
        .limit(input.limit + 1);

      if (input.status !== undefined) {
        query = query.where("status", "=", input.status);
      }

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

      const [jobs, counts] = await Promise.all([
        loadJobsByIds(database, ids),
        loadApplicationCountsByJobIds(database, ids),
      ]);

      return {
        data: jobs.map((job) => ({
          job,
          applicationCount: counts.get(job.id) ?? 0,
        })),
        hasMore,
      };
    },
    async getJob(jobId) {
      const jobs = await loadJobsByIds(database, [jobId]);
      return jobs[0] ?? null;
    },
  };
}

async function loadApplicationCountsByJobIds(
  database: AtsDatabase,
  ids: string[],
): Promise<Map<string, number>> {
  const rows = await database
    .selectFrom("applications")
    .select(["job_id", sql<number>`count(*)::int`.as("application_count")])
    .where("job_id", "in", ids)
    .groupBy("job_id")
    .execute();

  return new Map(rows.map((row) => [row.job_id, row.application_count]));
}

async function loadJobsByIds(
  database: AtsDatabase,
  ids: string[],
): Promise<Job[]> {
  return database
    .transaction()
    .setIsolationLevel("repeatable read")
    .execute(async (trx) => {
      await sql`set transaction read only`.execute(trx);

      const rows = await trx
        .selectFrom("jobs")
        .selectAll()
        .where("id", "in", ids)
        .execute();

      const rowsById = new Map(rows.map((row) => [row.id, row]));

      const stageRows = await trx
        .selectFrom("stages")
        .selectAll()
        .where("job_id", "in", ids)
        .orderBy("position", "asc")
        .execute();

      const criterionRows = await trx
        .selectFrom("criteria")
        .selectAll()
        .where("job_id", "in", ids)
        .orderBy("position", "asc")
        .execute();

      const screeningRows = await trx
        .selectFrom("screening_questions")
        .selectAll()
        .where("job_id", "in", ids)
        .orderBy("position", "asc")
        .execute();

      const stagesByJob = groupBy(stageRows, (row) => row.job_id);
      const criteriaByJob = groupBy(criterionRows, (row) => row.job_id);
      const screeningByJob = groupBy(screeningRows, (row) => row.job_id);

      const jobs: Job[] = [];
      for (const id of ids) {
        const row = rowsById.get(id);
        if (row === undefined) {
          continue;
        }
        jobs.push(
          mapJobRow({
            row,
            stageRows: stagesByJob.get(id) ?? [],
            criterionRows: criteriaByJob.get(id) ?? [],
            screeningRows: screeningByJob.get(id) ?? [],
          }),
        );
      }
      return jobs;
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
