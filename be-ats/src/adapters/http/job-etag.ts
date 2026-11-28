export function buildJobEtag(input: {
  jobId: string;
  version: number;
}): string {
  return `"job:${input.jobId}:${String(input.version)}"`;
}

export type ParseIfMatchResult =
  | { ok: true; jobId: string; version: number }
  | { ok: false; code: "if_match_required" | "invalid_if_match" };

export function parseJobIfMatch(
  value: string | undefined,
): ParseIfMatchResult {
  if (value === undefined || value.trim().length === 0) {
    return { ok: false, code: "if_match_required" };
  }

  const match = /^"job:([0-9a-f-]{36}):([1-9][0-9]*)"$/i.exec(value.trim());
  if (match === null || match[1] === undefined || match[2] === undefined) {
    return { ok: false, code: "invalid_if_match" };
  }

  return {
    ok: true,
    jobId: match[1],
    version: Number(match[2]),
  };
}
