import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAccessCommands } from "./access-commands";

vi.mock("../api/candidate-access", () => ({
  requestCandidateAccess: vi.fn(),
  getLastAccessChallenge: vi.fn(),
  verifyCandidateAccess: vi.fn(),
  revokeCandidateAccessSession: vi.fn(),
}));

import {
  getLastAccessChallenge,
  requestCandidateAccess,
  revokeCandidateAccessSession,
  verifyCandidateAccess,
} from "../api/candidate-access";

const requestMock = vi.mocked(requestCandidateAccess);
const lastMock = vi.mocked(getLastAccessChallenge);
const verifyMock = vi.mocked(verifyCandidateAccess);
const revokeMock = vi.mocked(revokeCandidateAccessSession);

describe("createAccessCommands", () => {
  beforeEach(() => {
    requestMock.mockReset();
    lastMock.mockReset();
    verifyMock.mockReset();
    revokeMock.mockReset();
  });

  it("requestAccess returns demo OTP from last-challenge", async () => {
    requestMock.mockResolvedValue({
      id: "ch-1",
      email: "ada@example.com",
      challengeExpiresAt: "2026-01-01T00:15:00.000Z",
      version: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    lastMock.mockResolvedValue({
      email: "ada@example.com",
      token: "123456",
      expiresAt: "2026-01-01T00:15:00.000Z",
    });

    const commands = createAccessCommands();
    const result = await commands.requestAccess("Ada@Example.com");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual({ code: "123456", email: "ada@example.com" });
    }
    expect(requestMock).toHaveBeenCalledWith("ada@example.com");
  });

  it("verifyAccess maps session DTO into CandidateAccessSession", async () => {
    verifyMock.mockResolvedValue({
      id: "sess-1",
      candidateId: "cand-1",
      sessionToken: "tok-abc",
      expiresAt: "2026-01-02T00:00:00.000Z",
      version: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const commands = createAccessCommands();
    const result = await commands.verifyAccess({
      email: "ada@example.com",
      token: "123456",
      name: "Ada",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toMatchObject({
        email: "ada@example.com",
        name: "Ada",
        candidateId: "cand-1",
        sessionId: "sess-1",
        sessionToken: "tok-abc",
        expiresAt: "2026-01-02T00:00:00.000Z",
      });
    }
  });

  it("revokeAccess swallows API errors", async () => {
    revokeMock.mockRejectedValue(new Error("network"));
    const commands = createAccessCommands();
    await expect(commands.revokeAccess("tok")).resolves.toBeUndefined();
  });
});
