import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCandidateCommands } from "./candidate-commands";
import { candidateKeys } from "./candidate-queries";
import type { Candidate } from "./types";

vi.mock("../api/candidates", () => ({
  createCandidate: vi.fn(),
  updateCandidate: vi.fn(),
  listCandidates: vi.fn(),
  getCandidate: vi.fn(),
}));

import {
  createCandidate as createCandidateApi,
  updateCandidate as updateCandidateApi,
} from "../api/candidates";

const createMock = vi.mocked(createCandidateApi);
const updateMock = vi.mocked(updateCandidateApi);
const ACTOR = "ada";

describe("createCandidateCommands", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    createMock.mockReset();
    updateMock.mockReset();
  });

  it("createCandidate writes detail cache and prepends catalog row", async () => {
    createMock.mockResolvedValue({
      ok: true,
      data: {
        id: "cand-new",
        name: "Ada",
        email: "ada@example.com",
        version: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      etag: '"candidate:cand-new:1"',
      status: 201,
    });
    queryClient.setQueryData(candidateKeys.list(ACTOR), [
      { id: "cand-old", name: "Old", email: "old@example.com", applicationCount: 1 },
    ]);

    const commands = createCandidateCommands({ queryClient, actorId: ACTOR });
    const result = await commands.createCandidate({ name: "  Ada  ", email: "Ada@Example.com" });

    expect(result.ok).toBe(true);
    expect(createMock).toHaveBeenCalledWith(ACTOR, { name: "Ada", email: "ada@example.com" });
    expect(
      queryClient.getQueryData<Candidate>(candidateKeys.detail(ACTOR, "cand-new")),
    ).toMatchObject({
      id: "cand-new",
      email: "ada@example.com",
    });
    expect(queryClient.getQueryData(candidateKeys.list(ACTOR))).toEqual([
      { id: "cand-new", name: "Ada", email: "ada@example.com", applicationCount: 0 },
      { id: "cand-old", name: "Old", email: "old@example.com", applicationCount: 1 },
    ]);
  });

  it("updateCandidate refreshes detail cache", async () => {
    updateMock.mockResolvedValue({
      ok: true,
      data: {
        id: "cand-1",
        name: "Ada L",
        email: "ada@example.com",
        version: 2,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
      etag: '"candidate:cand-1:2"',
      status: 200,
    });

    const commands = createCandidateCommands({ queryClient, actorId: ACTOR });
    const result = await commands.updateCandidate("cand-1", { name: "Ada L" });

    expect(result.ok).toBe(true);
    expect(updateMock).toHaveBeenCalledWith(ACTOR, "cand-1", { name: "Ada L" });
    expect(queryClient.getQueryData<Candidate>(candidateKeys.detail(ACTOR, "cand-1"))?.name).toBe(
      "Ada L",
    );
  });
});
