import { describe, expect, it } from "vitest";
import { isCandidateAccessSession } from "./session-types";
import { parsePersistedPortalState } from "./session-persist";

const validSession = {
  email: "ada@example.com",
  name: "Ada",
  candidateId: "cand-1",
  sessionId: "sess-1",
  sessionToken: "tok-abc",
  expiresAt: "2026-01-02T00:00:00.000Z",
  loggedInAt: 1_700_000_000_000,
};

describe("isCandidateAccessSession", () => {
  it("accepts a full session and rejects pre-wire mock without sessionToken", () => {
    expect(isCandidateAccessSession(validSession)).toBe(true);
    expect(
      isCandidateAccessSession({
        email: "ada@example.com",
        name: "Ada",
        loggedInAt: 1,
      }),
    ).toBe(false);
  });
});

describe("parsePersistedPortalState", () => {
  it("restores valid session and pending OTP, ignores legacy applications", () => {
    const raw = JSON.stringify({
      session: validSession,
      pendingOtp: {
        email: "ada@example.com",
        code: "otp-uuid",
        createdAt: 1_700_000_000_000,
      },
      applications: [{ id: "app_dead", jobId: "job-eng-01" }],
      candidates: { "ada@example.com": { email: "ada@example.com", name: "Ada" } },
    });

    expect(parsePersistedPortalState(raw)).toEqual({
      session: validSession,
      pendingOtp: {
        email: "ada@example.com",
        code: "otp-uuid",
        createdAt: 1_700_000_000_000,
      },
    });
  });

  it("returns empty state for null, invalid JSON, or invalid session", () => {
    expect(parsePersistedPortalState(null)).toEqual({ session: null, pendingOtp: null });
    expect(parsePersistedPortalState("{")).toEqual({ session: null, pendingOtp: null });
    expect(
      parsePersistedPortalState(
        JSON.stringify({
          session: { email: "ada@example.com", name: "Ada", loggedInAt: 1 },
          pendingOtp: null,
        }),
      ),
    ).toEqual({ session: null, pendingOtp: null });
  });
});
