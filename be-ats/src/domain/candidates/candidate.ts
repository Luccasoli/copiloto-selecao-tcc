export interface Candidate {
  id: string;
  name: string;
  normalizedName: string;
  email: string;
  normalizedEmail: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export function normalizeCandidateName(name: string): string {
  return name.trim().toLowerCase();
}

export function normalizeCandidateEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  if (trimmed.length === 0) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export type CreateCandidateResult =
  | { ok: true; candidate: Candidate }
  | { ok: false; code: "invalid_input" };

export function createCandidate(input: {
  name: string;
  email: string;
  createId: () => string;
  now: () => Date;
}): CreateCandidateResult {
  if (input.name.trim().length === 0 || !isValidEmail(input.email)) {
    return { ok: false, code: "invalid_input" };
  }

  const createdAt = input.now();
  return {
    ok: true,
    candidate: {
      id: input.createId(),
      name: input.name,
      normalizedName: normalizeCandidateName(input.name),
      email: input.email,
      normalizedEmail: normalizeCandidateEmail(input.email),
      version: 1,
      createdAt,
      updatedAt: createdAt,
    },
  };
}

export type UpdateCandidateResult =
  | { ok: true; candidate: Candidate }
  | { ok: false; code: "version_conflict" | "invalid_input" };

export function updateCandidate(input: {
  candidate: Candidate;
  expectedVersion: number;
  name?: string;
  email?: string;
  now: () => Date;
}): UpdateCandidateResult {
  if (input.expectedVersion !== input.candidate.version) {
    return { ok: false, code: "version_conflict" };
  }

  if (input.name === undefined && input.email === undefined) {
    return { ok: false, code: "invalid_input" };
  }

  const name = input.name ?? input.candidate.name;
  const email = input.email ?? input.candidate.email;

  if (name.trim().length === 0 || !isValidEmail(email)) {
    return { ok: false, code: "invalid_input" };
  }

  return {
    ok: true,
    candidate: {
      ...input.candidate,
      name,
      normalizedName: normalizeCandidateName(name),
      email,
      normalizedEmail: normalizeCandidateEmail(email),
      version: input.candidate.version + 1,
      updatedAt: input.now(),
    },
  };
}
