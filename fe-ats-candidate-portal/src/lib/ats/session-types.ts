/** Candidate Access Session held by the portal (not an Actor Bearer). */
export type CandidateAccessSession = {
  email: string;
  name: string;
  candidateId: string;
  sessionId: string;
  sessionToken: string;
  expiresAt: string;
  loggedInAt: number;
};

export function isCandidateAccessSession(value: unknown): value is CandidateAccessSession {
  if (value == null || typeof value !== "object") return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.email === "string" &&
    typeof o.name === "string" &&
    typeof o.candidateId === "string" &&
    typeof o.sessionId === "string" &&
    typeof o.sessionToken === "string" &&
    typeof o.expiresAt === "string" &&
    typeof o.loggedInAt === "number"
  );
}
