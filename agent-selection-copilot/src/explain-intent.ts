/** Demo chip / canonical explain shortcut (ticket 20). */
export const EXPLAIN_CHIP_MESSAGE = "Por que esta sugestão?";

const EXPLAIN_PATTERNS: RegExp[] = [
  /^por\s+que\s+(esta|essa)\s+sugest[aã]o\??$/i,
  /\bpor\s+que\s+(esta|essa)\s+(sugest[aã]o|recomenda[cç][aã]o)\b/i,
  /\bexpli[cq]\w*\s+(esta|essa)\s+(sugest[aã]o|recomenda[cç][aã]o)\b/i,
  /\bwhy\s+(this|that)\s+(suggestion|recommendation)\b/i,
];

export function isExplainIntent(message: string): boolean {
  const normalized = message.trim();
  if (normalized.length === 0) {
    return false;
  }
  if (normalized === EXPLAIN_CHIP_MESSAGE) {
    return true;
  }
  return EXPLAIN_PATTERNS.some((pattern) => pattern.test(normalized));
}
