/** Chip / canonical shortcut for the sensitivity audit (ticket 30). */
export const AUDIT_CHIP_MESSAGE = "Auditar sensibilidade deste perfil";

const AUDIT_PATTERNS: RegExp[] = [
  /\baudit(?:ar|e|oria)\b/i,
  /\bsensibilidade\b.{0,40}\b(perfil|identidade|inscri[cç][aã]o)\b/i,
];

export function isAuditIntent(message: string): boolean {
  const normalized = message.trim();
  if (normalized.length === 0) {
    return false;
  }
  return normalized === AUDIT_CHIP_MESSAGE || AUDIT_PATTERNS.some((pattern) => pattern.test(normalized));
}
