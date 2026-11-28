/**
 * Questions about the copilot itself ("o que você consegue fazer?"). They do not
 * need the job queue: the answer is fixed text, without reading the ATS or calling
 * the model.
 */
const HELP_PATTERNS: RegExp[] = [
  /\bo\s+que\s+(vc|voc[eê]|tu)\s+(consegue|pode|sabe|faz)\b/i,
  /\bcomo\s+(vc|voc[eê])\s+(funciona|pode\s+ajudar|me\s+ajuda)\b/i,
  /\b(pra|para)\s+que\s+(vc|voc[eê])\s+serve\b/i,
  /\bquais\s+(s[aã]o\s+)?(suas|as\s+suas)\s+(fun[cç][oõ]es|capacidades)\b/i,
  /^\s*(ajuda|help)\s*[?!.]*\s*$/i,
];

export const JOB_HELP_MESSAGE =
  "No panorama da vaga, eu respondo perguntas sobre a fila: quem está inscrito, em que etapa e com qual status. " +
  "Para avaliar uma pessoa, clique em “Conversar” no quadro. Aí eu sugiro uma nota por critério com o trecho do currículo que a sustenta, " +
  "explico a sugestão, comparo o resultado com e sem a identidade da pessoa e, se você pedir, gravo a avaliação oficial, sempre depois do seu clique em Gravar.";

export function isHelpIntent(message: string): boolean {
  const normalized = message.trim();
  return normalized.length > 0 && HELP_PATTERNS.some((pattern) => pattern.test(normalized));
}
