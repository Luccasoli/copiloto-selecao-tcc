import type { RedactResult } from "./redact.js";

/**
 * Maps evidence quoted from the redacted text back to the original text
 * (ticket 29, corte 3). Deterministic; returns null when the quote cannot be
 * found — the miss rate is an anonymizer metric, not an error.
 */

export type EvidenceSource = {
  original: string;
  redaction: RedactResult;
};

const MIN_NEEDLE_LENGTH = 4;
const WRAPPING_QUOTES_REGEX = /^["'“”‘’«»]+|["'“”‘’«»]+$/gu;
const TRAILING_ELLIPSIS_REGEX = /(?:\.\.\.|…)+$/u;
const LEADING_ELLIPSIS_REGEX = /^(?:\.\.\.|…)+/u;

function foldChar(char: string): string {
  return (char.normalize("NFD")[0] ?? char).toLowerCase();
}

/** Case/accent-folded text with whitespace runs collapsed, plus index map. */
function normalizeWithMap(text: string): { normalized: string; map: number[] } {
  let normalized = "";
  const map: number[] = [];
  let pendingSpace = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (/\s/u.test(char)) {
      pendingSpace = normalized.length > 0;
      continue;
    }
    if (pendingSpace) {
      normalized += " ";
      map.push(index);
      pendingSpace = false;
    }
    normalized += foldChar(char);
    map.push(index);
  }
  return { normalized, map };
}

function cleanNeedle(evidence: string): string {
  return evidence
    .trim()
    .replace(WRAPPING_QUOTES_REGEX, "")
    .replace(TRAILING_ELLIPSIS_REGEX, "")
    .replace(LEADING_ELLIPSIS_REGEX, "")
    .trim();
}

/** [start, end) in the redacted text → [start, end) in the original text. */
export function toOriginalSpan(
  redaction: RedactResult,
  start: number,
  end: number,
): [number, number] {
  return [mapOffset(redaction, start, "start"), mapOffset(redaction, end, "end")];
}

function mapOffset(
  redaction: RedactResult,
  offset: number,
  side: "start" | "end",
): number {
  let delta = 0;
  for (const item of redaction.redactions) {
    if (offset <= item.redactedStart) {
      break;
    }
    if (offset < item.redactedEnd) {
      // Inside a placeholder: widen to the whole original value.
      return side === "start" ? item.originalStart : item.originalEnd;
    }
    delta = item.originalEnd - item.redactedEnd;
  }
  return offset + delta;
}

export function locateEvidence(
  evidence: string,
  sources: readonly EvidenceSource[],
): string | null {
  const needle = normalizeWithMap(cleanNeedle(evidence)).normalized;
  if (needle.length < MIN_NEEDLE_LENGTH) {
    return null;
  }
  for (const source of sources) {
    const haystack = normalizeWithMap(source.redaction.text);
    const index = haystack.normalized.indexOf(needle);
    if (index === -1) {
      continue;
    }
    const redactedStart = haystack.map[index]!;
    const redactedEnd = haystack.map[index + needle.length - 1]! + 1;
    const [start, end] = toOriginalSpan(source.redaction, redactedStart, redactedEnd);
    return source.original.slice(start, end);
  }
  return null;
}
