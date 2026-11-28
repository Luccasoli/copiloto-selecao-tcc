import type { CandidateCatalogRow } from "../../application/candidates/candidate-catalog-item.js";
import {
  normalizeCandidateEmail,
  normalizeCandidateName,
  type Candidate,
} from "../../domain/candidates/candidate.js";
import type { MemoryState } from "./transaction-manager.js";

export function createMemoryCandidateQueries(state: MemoryState): {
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
    listCandidates(input) {
      let candidates = [...state.candidates.values()];

      if (input.q !== undefined) {
        const needle = normalizeCandidateName(input.q);
        const emailNeedle = normalizeCandidateEmail(input.q);
        candidates = candidates.filter(
          (candidate) =>
            candidate.normalizedName.includes(needle) ||
            candidate.normalizedEmail.includes(emailNeedle),
        );
      }

      candidates.sort((left, right) => {
        const byTime = right.createdAt.getTime() - left.createdAt.getTime();
        if (byTime !== 0) {
          return byTime;
        }
        return right.id < left.id ? -1 : right.id > left.id ? 1 : 0;
      });

      if (input.cursor !== null) {
        const cursorTime = input.cursor.createdAt.getTime();
        const cursorId = input.cursor.id;
        candidates = candidates.filter((candidate) => {
          const createdAt = candidate.createdAt.getTime();
          if (createdAt < cursorTime) {
            return true;
          }
          if (createdAt > cursorTime) {
            return false;
          }
          return candidate.id < cursorId;
        });
      }

      const pageItems = candidates.slice(0, input.limit);
      const hasMore = candidates.length > input.limit;

      return Promise.resolve({
        data: pageItems.map((candidate) => {
          let applicationCount = 0;
          for (const application of state.applications.values()) {
            if (application.candidateId === candidate.id) {
              applicationCount += 1;
            }
          }
          return {
            id: candidate.id,
            createdAt: candidate.createdAt,
            name: candidate.name,
            email: candidate.email,
            applicationCount,
          };
        }),
        hasMore,
      });
    },
    getCandidate(candidateId) {
      const candidate = state.candidates.get(candidateId);
      if (candidate === undefined) {
        return Promise.resolve(null);
      }
      return Promise.resolve({ ...candidate });
    },
  };
}
