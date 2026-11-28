/** Chat shortcut and natural-language form of the Confirmar button (FOCO: Confirmar pelo chat). */
export const CONFIRM_CHIP_MESSAGE = "Confirmar esta avaliação";

/** Any negation or hold-off word cancels a confirmation: writing needs an unambiguous yes. */
const NEGATION =
  /\b(n[aã]o|nunca|jamais|esper\w*|aguard\w*|cancel\w*|depois|mais\s+tarde|ainda)\b|\bmas\b/i;

/** Questions about confirming ("como confirmo…?") are not a confirmation. */
const QUESTION = /\?\s*$|^\s*(como|quando|onde|por\s*que|o\s*que|qual)\b/i;

const CONFIRM_PATTERNS: RegExp[] = [
  /^\s*(ok[,.!]?\s*)?(aceito|concordo)\b/i,
  /\bpode\s+(salvar|gravar|confirmar|registrar)\b/i,
  /\b(confirm(a|ar|o|e)|salv(a|ar|e)|grav(a|ar|e)|registr(a|ar|e))\b.{0,30}\b(avalia[cç][aã]o|sugest[aã]o|isso)\b/i,
];

/** Negation or question: never a confirmation, whoever classified the message. */
export function isHoldOrQuestion(message: string): boolean {
  return NEGATION.test(message) || QUESTION.test(message);
}

export function isConfirmIntent(message: string): boolean {
  const normalized = message.trim();
  if (normalized.length === 0) {
    return false;
  }
  if (normalized === CONFIRM_CHIP_MESSAGE) {
    return true;
  }
  if (isHoldOrQuestion(normalized)) {
    return false;
  }
  return CONFIRM_PATTERNS.some((pattern) => pattern.test(normalized));
}
