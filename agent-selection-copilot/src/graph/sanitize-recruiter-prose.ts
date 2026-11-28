/** Minimum length after cleanup before we keep the text (else fallback). */
const MIN_USABLE_LENGTH = 12;

/**
 * CJK Unified Ideographs (+ Ext A, Compatibility) and common CJK/fullwidth
 * punctuation that often leaks with Chinese model output.
 */
const CJK_AND_FULLWIDTH_REGEX =
  /[\u3000-\u303F\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/gu;

/**
 * Trailing JSON debris models sometimes append to prose fields
 * (e.g. `”}]`, `"]}`, `"}]`).
 */
const TRAILING_JSON_JUNK_REGEX = /[\s]*["'”’]+[\s]*[}\]]+[\s]*$/u;

const LOOSE_TRAILING_BRACKETS_REGEX = /[\s]*[}\]]+[\s]*$/u;

const FALLBACKS = {
  evidence: "Evidência indisponível; revise o currículo e as respostas.",
  alertMessage: "Alerta indisponível; revise notas e evidências.",
  recommendationRationale:
    "Justificativa indisponível; revise notas e alertas.",
} as const;

export type RecruiterProseKind = keyof typeof FALLBACKS;

function stripCjkAndFullwidth(text: string): string {
  return text.replace(CJK_AND_FULLWIDTH_REGEX, "");
}

function stripTrailingJsonJunk(text: string): string {
  let result = text.trimEnd();
  for (let i = 0; i < 4; i += 1) {
    const next = result
      .replace(TRAILING_JSON_JUNK_REGEX, "")
      .replace(LOOSE_TRAILING_BRACKETS_REGEX, "")
      .trimEnd();
    if (next === result) {
      break;
    }
    result = next;
  }
  return result;
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

/**
 * Sanitize LLM prose meant for recruiter-facing cards: strip CJK leakage and
 * trailing JSON junk. Returns a short pt-BR fallback when the result is unusable.
 */
export function sanitizeRecruiterProse(
  raw: string,
  kind: RecruiterProseKind,
): string {
  const cleaned = collapseWhitespace(
    stripTrailingJsonJunk(stripCjkAndFullwidth(raw)),
  );
  if (cleaned.length < MIN_USABLE_LENGTH) {
    return FALLBACKS[kind];
  }
  return cleaned;
}
