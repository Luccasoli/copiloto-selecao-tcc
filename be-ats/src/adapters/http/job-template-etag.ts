export function buildJobTemplateEtag(input: {
  templateId: string;
  version: number;
}): string {
  return `"job_template:${input.templateId}:${String(input.version)}"`;
}

export type ParseJobTemplateIfMatchResult =
  | { ok: true; templateId: string; version: number }
  | { ok: false; code: "if_match_required" | "invalid_if_match" };

export function parseJobTemplateIfMatch(
  value: string | undefined,
): ParseJobTemplateIfMatchResult {
  if (value === undefined || value.trim().length === 0) {
    return { ok: false, code: "if_match_required" };
  }

  const match =
    /^"job_template:([0-9a-f-]{36}):([1-9][0-9]*)"$/i.exec(value.trim());
  if (match === null || match[1] === undefined || match[2] === undefined) {
    return { ok: false, code: "invalid_if_match" };
  }

  return {
    ok: true,
    templateId: match[1],
    version: Number(match[2]),
  };
}
