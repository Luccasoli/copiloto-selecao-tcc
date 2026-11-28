/** Demo chip / canonical evaluate shortcut (ticket 17). */
export const EVALUATE_CHIP_MESSAGE = "Avaliar esta pessoa";

const EVALUATE_PATTERNS: RegExp[] = [
  /^avaliar\s+esta\s+pessoa$/i,
  /\bavaliar\b.{0,40}\b(esta|essa|este|esse)\s+(pessoa|inscri[cç][aã]o|candidat[ao])\b/i,
  /\bavaliar\b.{0,40}\b(pessoa|inscri[cç][aã]o|candidat[ao])\b/i,
];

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
