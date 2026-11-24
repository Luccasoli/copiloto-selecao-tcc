import type { AuditListFilters } from "../../application/audit/audit-list-cursor.js";
import type { AuditEntry } from "../../application/persistence/unit-of-work.js";
import type { AtsDatabase } from "./database.js";

export function createPostgresAuditQueries(database: AtsDatabase): {
  listAuditEntries(input: {
    filters: AuditListFilters;
    limit: number;
    cursor: { occurredAt: Date; operationId: string } | null;
  }): Promise<{
    data: AuditEntry[];
    hasMore: boolean;
  }>;
} {
  return {
    async listAuditEntries(input) {
      const filters = input.filters;
      let query = database
        .selectFrom("audit_entries")
        .selectAll("audit_entries")
        .orderBy("audit_entries.occurred_at", "desc")
        .orderBy("audit_entries.operation_id", "desc")
        .limit(input.limit + 1);

      if (filters.actorType !== undefined) {
        const actorType = filters.actorType;
        query = query.where((eb) =>
          eb.exists(
            eb
              .selectFrom("actors")
              .select("actors.id")
              .whereRef("actors.id", "=", "audit_entries.actor_id")
              .where("actors.type", "=", actorType),
          ),
        );
      }

      if (
        filters.resourceType !== undefined ||
        filters.resourceId !== undefined
      ) {
        const resourceType = filters.resourceType;
        const resourceId = filters.resourceId;
        query = query.where((eb) => {
          let resources = eb
            .selectFrom("audit_entry_resources")
            .select("audit_entry_resources.operation_id")
            .whereRef(
              "audit_entry_resources.operation_id",
              "=",
              "audit_entries.operation_id",
            );
          if (resourceType !== undefined) {
            resources = resources.where(
              "audit_entry_resources.resource_type",
              "=",
              resourceType,
            );
          }
          if (resourceId !== undefined) {
            resources = resources.where(
              "audit_entry_resources.resource_id",
              "=",
              resourceId,
            );
          }
          return eb.exists(resources);
        });
      }

      if (filters.occurredFrom !== undefined) {
        query = query.where(
          "audit_entries.occurred_at",
          ">=",
          filters.occurredFrom,
        );
      }
      if (filters.occurredTo !== undefined) {
        query = query.where(
          "audit_entries.occurred_at",
          "<=",
          filters.occurredTo,
        );
      }
      if (filters.actorId !== undefined) {
        query = query.where("audit_entries.actor_id", "=", filters.actorId);
      }
      if (filters.operationName !== undefined) {
        query = query.where(
          "audit_entries.operation_name",
          "=",
          filters.operationName,
        );
      }
      if (filters.result !== undefined) {
        query = query.where("audit_entries.result", "=", filters.result);
      }
      if (filters.correlationId !== undefined) {
        query = query.where(
          "audit_entries.correlation_id",
          "=",
          filters.correlationId,
        );
      }

      if (input.cursor !== null) {
        const cursorTime = input.cursor.occurredAt;
        const cursorId = input.cursor.operationId;
        query = query.where((eb) =>
          eb.or([
            eb("audit_entries.occurred_at", "<", cursorTime),
            eb.and([
              eb("audit_entries.occurred_at", "=", cursorTime),
              eb("audit_entries.operation_id", "<", cursorId),
            ]),
          ]),
        );
      }

      const rows = await query.execute();
      const hasMore = rows.length > input.limit;
      const pageRows = hasMore ? rows.slice(0, input.limit) : rows;

      if (pageRows.length === 0) {
        return { data: [], hasMore: false };
      }

      const operationIds = pageRows.map((row) => row.operation_id);
      const resourceRows = await database
        .selectFrom("audit_entry_resources")
        .select(["operation_id", "resource_type", "resource_id"])
        .where("operation_id", "in", operationIds)
        .orderBy("resource_type", "asc")
        .orderBy("resource_id", "asc")
        .execute();

      const resourcesByOperation = new Map<
        string,
        Array<{ resourceType: string; resourceId: string }>
      >();
      for (const resource of resourceRows) {
        const bucket =
          resourcesByOperation.get(resource.operation_id) ?? [];
        bucket.push({
          resourceType: resource.resource_type,
          resourceId: resource.resource_id,
        });
        resourcesByOperation.set(resource.operation_id, bucket);
      }

      const data: AuditEntry[] = pageRows.map((row) => ({
        operationId: row.operation_id,
        operationName: row.operation_name,
        operationVersion: row.operation_version,
        actorId: row.actor_id,
        delegatedRecruiterId: row.delegated_recruiter_id,
        correlationId: row.correlation_id,
        causationId: row.causation_id,
        occurredAt: row.occurred_at,
        result: row.result,
        rejectionCode: row.rejection_code,
        resources: resourcesByOperation.get(row.operation_id) ?? [],
        payload: row.payload,
      }));

      return { data, hasMore };
    },
  };
}
