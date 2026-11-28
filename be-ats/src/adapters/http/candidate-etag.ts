export function buildCandidateEtag(input: {
  candidateId: string;
  version: number;
}): string {
  return `"candidate:${input.candidateId}:${String(input.version)}"`;
}

export type ParseCandidateIfMatchResult =
  | { ok: true; candidateId: string; version: number }
  | { ok: false; code: "if_match_required" | "invalid_if_match" };

export function parseCandidateIfMatch(
  value: string | undefined,
): ParseCandidateIfMatchResult {
  if (value === undefined || value.trim().length === 0) {
    return { ok: false, code: "if_match_required" };
  }

  const match =
    /^"candidate:([0-9a-f-]{36}):([1-9][0-9]*)"$/i.exec(value.trim());
  if (match === null || match[1] === undefined || match[2] === undefined) {
    return { ok: false, code: "invalid_if_match" };
  }

  return {
    ok: true,
    candidateId: match[1],
    version: Number(match[2]),
  };
}
