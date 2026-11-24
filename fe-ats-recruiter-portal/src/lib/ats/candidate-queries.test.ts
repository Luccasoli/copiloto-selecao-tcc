import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../api/candidates", () => ({
  listCandidates: vi.fn(),
  getCandidate: vi.fn(),
}));

import { getCandidate, listCandidates } from "../api/candidates";
import type { CandidateCatalogDto } from "../api/candidates";
import { mapCandidateCatalogDto } from "../api/candidate-mapper";
import { candidateKeys, ensureCandidatesList } from "./candidate-queries";

const listCandidatesMock = vi.mocked(listCandidates);
const getCandidateMock = vi.mocked(getCandidate);

const ACTOR = "actor-ada";

function catalogDto(overrides: Partial<CandidateCatalogDto> = {}): CandidateCatalogDto {
  return {
    id: "cand-1",
    name: "Ada",
    email: "ada@example.com",
    applicationCount: 0,
    ...overrides,
  };
}

describe("ensureCandidatesList", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    listCandidatesMock.mockReset();
    getCandidateMock.mockReset();
  });

  it("loads the catalog projection once and does not fetch Candidate details", async () => {
    const dtos = [catalogDto({ id: "cand-a" }), catalogDto({ id: "cand-b", name: "B" })];
    listCandidatesMock.mockResolvedValue({
      ok: true,
      data: dtos,
      etag: null,
      status: 200,
    });

    const result = await ensureCandidatesList(queryClient, ACTOR);

    expect(result).toEqual(dtos.map(mapCandidateCatalogDto));
    expect(listCandidatesMock).toHaveBeenCalledTimes(1);
    expect(listCandidatesMock).toHaveBeenCalledWith(ACTOR);
    expect(getCandidateMock).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(candidateKeys.list(ACTOR))).toEqual(
      dtos.map(mapCandidateCatalogDto),
    );
  });
});
