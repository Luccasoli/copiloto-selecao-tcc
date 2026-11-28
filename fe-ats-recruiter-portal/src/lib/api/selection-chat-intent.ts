import {
  EVALUATE_CHIP_MESSAGE,
  JOB_QUEUE_CHIP_MESSAGE,
} from "./selection-copilot";

const JOB_QUEUE_PATTERNS: RegExp[] = [
  /\bquantos?\s+inscrit/i,
  /\bquem\s+est/i,
  /\bpano(rama)?\s+(da\s+)?fila\b/i,
  /\blista\s+(de\s+)?inscrit/i,
  /\bmostrar\s+(a\s+)?(fila|inscrit)/i,
  /\b(inscritos|fila)\s+desta\s+vaga\b/i,
  /\bquem\s+j[aá]\s+tem\s+insight/i,
  /\binsights?\s+(prontos?|gerados?)\b/i,
];

/** Keep in sync with agent-selection-copilot `evaluate-intent.ts`. */
const EVALUATE_PATTERNS: RegExp[] = [
  /^avaliar\s+esta\s+pessoa$/i,
  /\bavaliar\b.{0,40}\b(esta|essa|este|esse)\s+(pessoa|inscri[cç][aã]o|candidat[ao])\b/i,
  /\bavaliar\b.{0,40}\b(pessoa|inscri[cç][aã]o|candidat[ao])\b/i,
];

export function prefersJobScopedTurn(message: string): boolean {
  const normalized = message.trim();
  if (normalized.length === 0) {
    return false;
  }
  if (normalized === JOB_QUEUE_CHIP_MESSAGE) {
    return true;
  }
  return JOB_QUEUE_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isEvaluateIntent(message: string): boolean {
  const normalized = message.trim();
  if (normalized.length === 0) {
    return false;
  }
  if (normalized === EVALUATE_CHIP_MESSAGE) {
    return true;
  }
  return EVALUATE_PATTERNS.some((pattern) => pattern.test(normalized));
}
