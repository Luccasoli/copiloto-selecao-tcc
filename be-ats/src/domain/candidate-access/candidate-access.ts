import { normalizeCandidateEmail } from "../candidates/candidate.js";

export const CANDIDATE_ACCESS_CHALLENGE_TTL_MS = 15 * 60 * 1000;
export const CANDIDATE_ACCESS_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export interface CandidateAccessChallenge {
  id: string;
  email: string;
  normalizedEmail: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface CandidateAccessSession {
  id: string;
  candidateId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  revokedAt: Date | null;
}

export type IssueAccessChallengeResult =
  | { ok: true; challenge: CandidateAccessChallenge; plaintextToken: string }
  | { ok: false; code: "invalid_input" };

export type VerifyAccessChallengeResult =
  | { ok: true; challenge: CandidateAccessChallenge }
  | { ok: false; code: "access_challenge_invalid" | "access_challenge_expired" };

export type ResolveAccessSessionResult =
  | { ok: true; session: CandidateAccessSession }
  | {
      ok: false;
      code:
        | "candidate_access_session_invalid"
        | "candidate_access_session_expired";
      session: CandidateAccessSession | null;
    };

function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (trimmed.length === 0) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function issueAccessChallenge(input: {
  email: string;
  createId: () => string;
  createAccessToken: () => string;
  hashToken: (token: string) => string;
  now: () => Date;
}): IssueAccessChallengeResult {
  if (!isValidEmail(input.email)) {
    return { ok: false, code: "invalid_input" };
  }

  const createdAt = input.now();
  const plaintextToken = input.createAccessToken();
  return {
    ok: true,
    plaintextToken,
    challenge: {
      id: input.createId(),
      email: input.email,
      normalizedEmail: normalizeCandidateEmail(input.email),
      tokenHash: input.hashToken(plaintextToken),
      expiresAt: new Date(
        createdAt.getTime() + CANDIDATE_ACCESS_CHALLENGE_TTL_MS,
      ),
      createdAt,
    },
  };
}

export function verifyAccessChallenge(input: {
  challenge: CandidateAccessChallenge | null;
  token: string;
  hashToken: (token: string) => string;
  now: () => Date;
}): VerifyAccessChallengeResult {
  if (input.challenge === null) {
    return { ok: false, code: "access_challenge_invalid" };
  }

  const now = input.now();
  if (input.challenge.expiresAt.getTime() <= now.getTime()) {
    return { ok: false, code: "access_challenge_expired" };
  }

  if (input.challenge.tokenHash !== input.hashToken(input.token)) {
    return { ok: false, code: "access_challenge_invalid" };
  }

  return { ok: true, challenge: input.challenge };
}

export function issueAccessSession(input: {
  candidateId: string;
  createId: () => string;
  createAccessToken: () => string;
  hashToken: (token: string) => string;
  now: () => Date;
}): { session: CandidateAccessSession; plaintextToken: string } {
  const createdAt = input.now();
  const plaintextToken = input.createAccessToken();
  return {
    plaintextToken,
    session: {
      id: input.createId(),
      candidateId: input.candidateId,
      tokenHash: input.hashToken(plaintextToken),
      expiresAt: new Date(
        createdAt.getTime() + CANDIDATE_ACCESS_SESSION_TTL_MS,
      ),
      createdAt,
      revokedAt: null,
    },
  };
}

export function resolveAccessSession(input: {
  session: CandidateAccessSession | null;
  now: () => Date;
}): ResolveAccessSessionResult {
  if (input.session === null || input.session.revokedAt !== null) {
    return {
      ok: false,
      code: "candidate_access_session_invalid",
      session: input.session,
    };
  }

  if (input.session.expiresAt.getTime() <= input.now().getTime()) {
    return {
      ok: false,
      code: "candidate_access_session_expired",
      session: input.session,
    };
  }

  return { ok: true, session: input.session };
}

export function revokeAccessSession(input: {
  session: CandidateAccessSession;
  now: () => Date;
}): CandidateAccessSession {
  return {
    ...input.session,
    revokedAt: input.now(),
  };
}
