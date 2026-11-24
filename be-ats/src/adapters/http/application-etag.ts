export function buildApplicationEtag(input: {
  applicationId: string;
  version: number;
}): string {
  return `"application:${input.applicationId}:${String(input.version)}"`;
}

export type ParseApplicationIfMatchResult =
  | { ok: true; applicationId: string; version: number }
  | { ok: false; code: "if_match_required" | "invalid_if_match" };

export function parseApplicationIfMatch(
  value: string | undefined,
): ParseApplicationIfMatchResult {
  if (value === undefined || value.trim().length === 0) {
    return { ok: false, code: "if_match_required" };
  }

  const match =
    /^"application:([0-9a-f-]{36}):([1-9][0-9]*)"$/i.exec(value.trim());
  if (match === null || match[1] === undefined || match[2] === undefined) {
    return { ok: false, code: "invalid_if_match" };
  }

  return {
    ok: true,
    applicationId: match[1],
    version: Number(match[2]),
  };
}
