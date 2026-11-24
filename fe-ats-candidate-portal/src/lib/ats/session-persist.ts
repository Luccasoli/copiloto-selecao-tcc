import { isCandidateAccessSession, type CandidateAccessSession } from "./session-types";

export type PendingOtp = {
  email: string;
  code: string;
  createdAt: number;
};

export type PersistedPortalState = {
  session: CandidateAccessSession | null;
  pendingOtp: PendingOtp | null;
};

function isPendingOtp(value: unknown): value is PendingOtp {
  if (value == null || typeof value !== "object") return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.email === "string" && typeof o.code === "string" && typeof o.createdAt === "number"
  );
}

/** Parse localStorage payload — session + demo OTP only (legacy applications ignored). */
export function parsePersistedPortalState(raw: string | null): PersistedPortalState {
  if (raw == null) return { session: null, pendingOtp: null };
  try {
    const parsed = JSON.parse(raw) as Partial<{
      session: unknown;
      pendingOtp: unknown;
    }>;
    return {
      session: isCandidateAccessSession(parsed.session) ? parsed.session : null,
      pendingOtp: isPendingOtp(parsed.pendingOtp) ? parsed.pendingOtp : null,
    };
  } catch {
    return { session: null, pendingOtp: null };
  }
}

export function serializePersistedPortalState(state: PersistedPortalState): string {
  return JSON.stringify({
    session: state.session,
    pendingOtp: state.pendingOtp,
  });
}
