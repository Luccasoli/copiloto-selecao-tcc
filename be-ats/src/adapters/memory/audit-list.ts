import type { AuditListFilters } from "../../application/audit/audit-list-cursor.js";
import type { AuditEntry } from "../../application/persistence/unit-of-work.js";
import type { Actor } from "../../domain/actors/actor.js";
import type { MemoryState } from "./transaction-manager.js";

export function createMemoryAuditQueries(
  state: MemoryState,
  actorsById: Map<string, Actor>,
): {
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
    listAuditEntries(input) {
      let entries = [...state.auditEntries.values()].map(cloneAuditEntry);

      const filters = input.filters;
      if (filters.occurredFrom !== undefined) {
        const from = filters.occurredFrom.getTime();
        entries = entries.filter(
          (entry) => entry.occurredAt.getTime() >= from,
        );
      }
      if (filters.occurredTo !== undefined) {
        const to = filters.occurredTo.getTime();
        entries = entries.filter((entry) => entry.occurredAt.getTime() <= to);
      }
      if (filters.actorId !== undefined) {
        entries = entries.filter(
          (entry) => entry.actorId === filters.actorId,
        );
      }
      if (filters.actorType !== undefined) {
        entries = entries.filter((entry) => {
          const actor = actorsById.get(entry.actorId);
          return actor?.type === filters.actorType;
        });
      }
      if (filters.operationName !== undefined) {
        entries = entries.filter(
          (entry) => entry.operationName === filters.operationName,
        );
      }
      if (filters.result !== undefined) {
        entries = entries.filter((entry) => entry.result === filters.result);
      }
      if (filters.correlationId !== undefined) {
        entries = entries.filter(
          (entry) => entry.correlationId === filters.correlationId,
        );
      }
      if (
        filters.resourceType !== undefined ||
        filters.resourceId !== undefined
      ) {
        entries = entries.filter((entry) =>
          entry.resources.some((resource) => {
            if (
              filters.resourceType !== undefined &&
              resource.resourceType !== filters.resourceType
            ) {
              return false;
            }
            if (
              filters.resourceId !== undefined &&
              resource.resourceId !== filters.resourceId
            ) {
              return false;
            }
            return true;
          }),
        );
      }

      entries.sort((left, right) => {
        const byTime =
          right.occurredAt.getTime() - left.occurredAt.getTime();
        if (byTime !== 0) {
          return byTime;
        }
        return right.operationId < left.operationId
          ? -1
          : right.operationId > left.operationId
            ? 1
            : 0;
      });

      if (input.cursor !== null) {
        const cursorTime = input.cursor.occurredAt.getTime();
        const cursorId = input.cursor.operationId;
        entries = entries.filter((entry) => {
          const occurredAt = entry.occurredAt.getTime();
          if (occurredAt < cursorTime) {
            return true;
          }
          if (occurredAt > cursorTime) {
            return false;
          }
          return entry.operationId < cursorId;
        });
      }

      const pageItems = entries.slice(0, input.limit);
      const hasMore = entries.length > input.limit;

      return Promise.resolve({
        data: pageItems,
        hasMore,
      });
    },
  };
}

function cloneAuditEntry(entry: AuditEntry): AuditEntry {
  return {
    ...entry,
    resources: entry.resources.map((resource) => ({ ...resource })),
    payload: structuredClone(entry.payload),
  };
}
