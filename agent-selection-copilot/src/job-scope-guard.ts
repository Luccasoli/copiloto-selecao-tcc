import { isEvaluateIntent } from "./evaluate-intent.js";
import { isExplainIntent } from "./explain-intent.js";

/** Patterns that imply resume/screening/evaluation depth for one applicant. */
const DEEP_SCOPE_PATTERNS: RegExp[] = [
  /\bcurr[ií]culo\b/i,
  /\bresume\b/i,
  /\bcv\b/i,
  /\btriagem\b.{0,30}\b(dela|dele|desta|desse|deste|essa|esse|esta|este|pessoa|candidat)/i,
  /\b(da|de)\s+triagem\b.{0,30}\b(dela|dele|desta|desse|deste|essa|esse|esta|este|pessoa|candidat)/i,
  /\brespostas?\s+(da|de)\s+triagem\b.{0,30}\b(dela|dele|desta|desse|deste|essa|esse|esta|este|pessoa|candidat)/i,
  /\banalis(ar|e)\b.{0,40}\b(inscri[cç][aã]o|candidat[ao]|pessoa|esta|essa|esse|este|triagem)\b/i,
  /\bexperi[eê]ncia\s+(de|do|da)\s+(candidat|pessoa|inscri)/i,
  /\bcompet[eê]ncia\b.{0,30}\b(dela|dele|desta|desse|deste|essa|esse|esta|este|pessoa|candidat)/i,
  /\bevid[eê]ncia\b.{0,30}\b(dela|dele|desta|desse|deste|essa|esse|esta|este|pessoa|candidat)/i,
  /\bnota\s+(para|da|de)\b/i,
];

/** Bulk/cross-resume asks that exceed job-scoped metadata volume (ticket 20). */
const OVERLY_BROAD_PATTERNS: RegExp[] = [
  /\bavaliar\s+(tod[oa]s|a\s+fila|os\s+inscrit|todas\s+as\s+pessoas)/i,
  /\banalisa(r|e)\s+(tod[oa]s|os\s+curr[ií]culos|todas?\s+as?\s+inscri)/i,
  /\b(compar(ar|e)|cruz(ar|e))\s+.{0,40}\b(curr[ií]culos?|resumes?|todos)\b/i,
  /\b(todos?\s+os\s+curr[ií]culos|all\s+resumes)\b/i,
  /\benviar\s+(todos?\s+os\s+)?curr[ií]culos?\s+ao\s+(modelo|llm)\b/i,
];

export function requiresApplicationScope(message: string): boolean {
  const normalized = message.trim();
  if (normalized.length === 0) {
    return false;
  }
  if (isExplainIntent(normalized) || isEvaluateIntent(normalized)) {
    return true;
  }
  return DEEP_SCOPE_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isOverlyBroadRequest(message: string): boolean {
  const normalized = message.trim();
  if (normalized.length === 0) {
    return false;
  }
  return OVERLY_BROAD_PATTERNS.some((pattern) => pattern.test(normalized));
}
