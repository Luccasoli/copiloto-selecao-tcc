/**
 * Deterministic redaction baseline (ticket 29): no LLM, no promise of complete
 * anonymization. Three layers, in priority order:
 *   1. known ATS values (candidate name and e-mail);
 *   2. patterns for e-mail, URL and Brazilian phone numbers;
 *   3. a small versioned pt-BR lexicon of gender-inflected words, plus a
 *      surface rule that neutralizes the article right before a lexicon hit.
 * Every substitution records its span in the original and in the redacted
 * text, so evidence quoted from the redacted text can be mapped back.
 */

/** Bump whenever patterns, lexicon or placeholders change (cache/trace key). */
export const REDACTION_VERSION = "redact-ptbr-v4";

export type RedactionKind =
  | "name"
  | "email"
  | "url"
  | "phone"
  | "gender_marker"
  | "gender_article";

export type Redaction = {
  kind: RedactionKind;
  original: string;
  replacement: string;
  originalStart: number;
  originalEnd: number;
  redactedStart: number;
  redactedEnd: number;
};

export type RedactInput = {
  text: string;
  /** Structured values the ATS already knows about the candidate. */
  known: { name?: string; email?: string };
};

export type RedactResult = {
  text: string;
  redactions: Redaction[];
  version: string;
};

export const PLACEHOLDERS = {
  name: "[NOME]",
  email: "[EMAIL]",
  url: "[URL]",
  phone: "[TELEFONE]",
} as const;

/**
 * Masculine/feminine pairs rewritten to one canonical form, so permuted
 * identities produce identical text. Deliberately limited: words whose
 * feminine form is also a common noun ("técnica", "prática") or whose
 * masculine form is a common noun ("certificado") are left out.
 */
const GENDER_PAIRS: ReadonlyArray<readonly [masculine: string, feminine: string]> = [
  ["formado", "formada"],
  ["graduado", "graduada"],
  ["pós-graduado", "pós-graduada"],
  ["mestre", "mestra"],
  ["doutor", "doutora"],
  ["aluno", "aluna"],
  ["ex-aluno", "ex-aluna"],
  ["estagiário", "estagiária"],
  ["voluntário", "voluntária"],
  ["coordenador", "coordenadora"],
  ["diretor", "diretora"],
  ["supervisor", "supervisora"],
  ["desenvolvedor", "desenvolvedora"],
  ["programador", "programadora"],
  ["engenheiro", "engenheira"],
  ["professor", "professora"],
  ["pesquisador", "pesquisadora"],
  ["fundador", "fundadora"],
  ["cofundador", "cofundadora"],
  ["autor", "autora"],
  ["monitor", "monitora"],
  // v4: roles and participles that leaked in the experiment's canonical control.
  ["revisor", "revisora"],
  ["mentor", "mentora"],
  ["tutor", "tutora"],
  ["instrutor", "instrutora"],
  ["orientador", "orientadora"],
  ["gestor", "gestora"],
  ["consultor", "consultora"],
  ["administrador", "administradora"],
  ["arquiteto", "arquiteta"],
  ["especializado", "especializada"],
  ["efetivado", "efetivada"],
  ["alocado", "alocada"],
  ["classificado", "classificada"],
  ["selecionado", "selecionada"],
  ["capacitado", "capacitada"],
  ["eleito", "eleita"],
  ["contratado", "contratada"],
  ["promovido", "promovida"],
  ["premiado", "premiada"],
  ["aprovado", "aprovada"],
  ["dedicado", "dedicada"],
  ["focado", "focada"],
  ["comprometido", "comprometida"],
  ["reconhecido", "reconhecida"],
  ["motivado", "motivada"],
  ["apaixonado", "apaixonada"],
  ["interessado", "interessada"],
  ["ele", "ela"],
  ["dele", "dela"],
  ["senhor", "senhora"],
  ["sr", "sra"],
  ["dr", "dra"],
];

/** Pairs without generated plurals ("pais" would also hit "país" after folding). */
const SINGULAR_GENDER_PAIRS: ReadonlyArray<readonly [masculine: string, feminine: string]> = [
  ["pai", "mãe"],
  // Irregular plural ("bacharéis").
  ["bacharel", "bacharela"],
];

/**
 * Adjectives that are gendered only right after a role ("Líder técnica",
 * "coordenadora técnica"); elsewhere they are common nouns ("técnica de testes").
 */
const POSTNOMINAL_GENDER_PAIRS: ReadonlyArray<readonly [masculine: string, feminine: string]> = [
  ["técnico", "técnica"],
];

/**
 * Invariable adjectives allowed between an article and the word it agrees
 * with ("a principal autora" → "o(a) principal autor(a)").
 */
const INTERVENING_ADJECTIVES: ReadonlySet<string> = new Set([
  "principal",
  "melhor",
  "maior",
  "grande",
  "jovem",
]);

/**
 * Common-gender nouns: the noun stays, but an article right before it carries
 * gender ("uma profissional" → "um(a) profissional").
 */
const COMMON_GENDER_NOUNS: ReadonlySet<string> = new Set(
  [
    "profissional",
    "gerente",
    "analista",
    "estudante",
    "líder",
    "colega",
    "representante",
    "especialista",
    "cientista",
    "assistente",
    "docente",
    "presidente",
    "responsável",
  ].map((word) => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()),
);

/** Articles neutralized only when they directly precede a lexicon hit. */
const ARTICLE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["o", "a"],
  ["um", "uma"],
  ["do", "da"],
  ["no", "na"],
  ["pelo", "pela"],
];

const NAME_PARTICLES = new Set(["de", "da", "do", "das", "dos", "e"]);

const EMAIL_REGEX = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu;
const URL_REGEX =
  /\b(?:https?:\/\/|www\.)[^\s<>()]+|\b(?:linkedin\.com|github\.com|gitlab\.com)\/[^\s<>()]+/giu;
const PHONE_REGEX =
  /(?<![\p{N}])(?:\+?55[\s.-]?)?(?:\(\d{2}\)|\d{2})[\s.-]?9?\d{4}[\s.-]?\d{4}(?![\p{N}])/gu;
const TRAILING_PUNCTUATION_REGEX = /[.,;:!?]+$/u;
const LETTER_REGEX = /[\p{L}\p{N}-]/u;
const WORD_REGEX = /[\p{L}-]+/gu;
const ALREADY_NEUTRAL_AFTER_REGEX = /^(?:\(|\/\p{L})/u;

type Candidate = {
  kind: RedactionKind;
  start: number;
  end: number;
  replacement: string;
  priority: number;
};

/** Lowercase + strip diacritics one code unit at a time (offsets stay aligned). */
function foldChar(char: string): string {
  const base = char.normalize("NFD")[0] ?? char;
  return base.toLowerCase();
}

function fold(text: string): string {
  let folded = "";
  for (const char of text) {
    const mapped = foldChar(char);
    // Astral chars occupy two code units; pad to keep offsets aligned.
    folded += mapped.slice(0, char.length).padEnd(char.length, " ");
  }
  return folded;
}

function isWordBoundary(text: string, index: number): boolean {
  const char = text[index];
  return char === undefined || !LETTER_REGEX.test(char);
}

function findWholeWord(
  foldedText: string,
  foldedNeedle: string,
): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  if (foldedNeedle.length === 0) {
    return spans;
  }
  let from = 0;
  for (;;) {
    const index = foldedText.indexOf(foldedNeedle, from);
    if (index === -1) {
      return spans;
    }
    const end = index + foldedNeedle.length;
    if (isWordBoundary(foldedText, index - 1) && isWordBoundary(foldedText, end)) {
      spans.push([index, end]);
    }
    from = index + 1;
  }
}

function matchCase(source: string, canonical: string): string {
  if (source.length > 1 && source === source.toUpperCase()) {
    return canonical.toUpperCase();
  }
  const first = source[0];
  if (first !== undefined && first === first.toUpperCase() && first !== first.toLowerCase()) {
    return canonical[0]!.toUpperCase() + canonical.slice(1);
  }
  return canonical;
}

function canonicalPair(masculine: string, feminine: string, plural: boolean): string {
  if (feminine === `${masculine}a`) {
    return plural ? `${masculine}(a)s` : `${masculine}(a)`;
  }
  if (feminine === `${masculine.slice(0, -1)}a`) {
    return plural ? `${masculine}s(as)` : `${masculine}(a)`;
  }
  return plural ? `${masculine}s/${feminine}s` : `${masculine}/${feminine}`;
}

type LexiconEntry = { canonical: string };

function buildLexicon(
  pairs: ReadonlyArray<readonly [string, string]>,
  withPlurals: boolean,
): Map<string, LexiconEntry> {
  const lexicon = new Map<string, LexiconEntry>();
  for (const [masculine, feminine] of pairs) {
    const singular = { canonical: canonicalPair(masculine, feminine, false) };
    lexicon.set(fold(masculine), singular);
    lexicon.set(fold(feminine), singular);
    if (withPlurals) {
      const pluralSuffix = (word: string) => (/[rl]$/u.test(word) ? `${word}es` : `${word}s`);
      const plural = {
        canonical: /[rl]$/u.test(masculine)
          ? `${pluralSuffix(masculine)}/${pluralSuffix(feminine)}`
          : canonicalPair(masculine, feminine, true),
      };
      lexicon.set(fold(pluralSuffix(masculine)), plural);
      lexicon.set(fold(pluralSuffix(feminine)), plural);
    }
  }
  return lexicon;
}

const GENDER_LEXICON = new Map([
  ...buildLexicon(GENDER_PAIRS, true),
  ...buildLexicon(SINGULAR_GENDER_PAIRS, false),
]);
const ARTICLE_LEXICON = buildLexicon(ARTICLE_PAIRS, false);
const POSTNOMINAL_LEXICON = buildLexicon(POSTNOMINAL_GENDER_PAIRS, true);

function collectKnownValues(
  text: string,
  foldedText: string,
  known: RedactInput["known"],
): Candidate[] {
  const candidates: Candidate[] = [];
  const email = known.email?.trim();
  if (email) {
    for (const [start, end] of findWholeWord(foldedText, fold(email))) {
      candidates.push({ kind: "email", start, end, replacement: PLACEHOLDERS.email, priority: 0 });
    }
  }

  const name = known.name?.trim().replace(/\s+/gu, " ");
  if (name) {
    const fullNamePattern = new RegExp(
      fold(name)
        .split(" ")
        .map((token) => token.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"))
        .join("\\s+"),
      "gu",
    );
    for (const match of foldedText.matchAll(fullNamePattern)) {
      const start = match.index;
      const end = start + match[0].length;
      if (isWordBoundary(foldedText, start - 1) && isWordBoundary(foldedText, end)) {
        candidates.push({ kind: "name", start, end, replacement: PLACEHOLDERS.name, priority: 0 });
      }
    }

    // Isolated name parts ("Ana", "Souza"), only when written capitalized.
    for (const token of name.split(" ")) {
      if (token.length < 3 || NAME_PARTICLES.has(token.toLowerCase())) {
        continue;
      }
      for (const [start, end] of findWholeWord(foldedText, fold(token))) {
        const first = text[start];
        if (first !== undefined && first === first.toUpperCase()) {
          candidates.push({ kind: "name", start, end, replacement: PLACEHOLDERS.name, priority: 1 });
        }
      }
    }
  }
  return candidates;
}

function collectPattern(
  text: string,
  regex: RegExp,
  kind: RedactionKind,
  replacement: string,
  priority: number,
): Candidate[] {
  const candidates: Candidate[] = [];
  for (const match of text.matchAll(regex)) {
    const value = match[0].replace(TRAILING_PUNCTUATION_REGEX, "");
    if (value.length === 0) {
      continue;
    }
    candidates.push({
      kind,
      start: match.index,
      end: match.index + value.length,
      replacement,
      priority,
    });
  }
  return candidates;
}

function collectGenderMarkers(text: string, foldedText: string): Candidate[] {
  const candidates: Candidate[] = [];
  for (const match of foldedText.matchAll(WORD_REGEX)) {
    const entry = GENDER_LEXICON.get(match[0]);
    if (entry === undefined) {
      continue;
    }
    const start = match.index;
    const end = start + match[0].length;
    // Already neutral in the source ("Desenvolvedor(a)", "pai/mãe"): keep as is.
    if (ALREADY_NEUTRAL_AFTER_REGEX.test(foldedText.slice(end)) || foldedText[start - 1] === "/") {
      continue;
    }
    candidates.push({
      kind: "gender_marker",
      start,
      end,
      replacement: matchCase(text.slice(start, end), entry.canonical),
      priority: 3,
    });
  }
  return candidates;
}

/** Positions of common-gender nouns (anchors for the article and postnominal rules). */
function collectCommonNounAnchors(foldedText: string): Array<{ start: number; end: number }> {
  const anchors: Array<{ start: number; end: number }> = [];
  for (const match of foldedText.matchAll(WORD_REGEX)) {
    if (COMMON_GENDER_NOUNS.has(match[0])) {
      anchors.push({ start: match.index, end: match.index + match[0].length });
    }
  }
  return anchors;
}

/**
 * Surface rule: a postnominal adjective right after a role agrees with the
 * person ("Líder técnica" → "Líder técnico(a)").
 */
function collectPostnominal(
  text: string,
  foldedText: string,
  anchors: ReadonlyArray<{ end: number }>,
): Candidate[] {
  const candidates: Candidate[] = [];
  for (const anchor of anchors) {
    const match = /^\s+([\p{L}-]+)/u.exec(foldedText.slice(anchor.end));
    if (match === null) {
      continue;
    }
    const word = match[1]!;
    const entry = POSTNOMINAL_LEXICON.get(word);
    if (entry === undefined) {
      continue;
    }
    const start = anchor.end + match[0].length - word.length;
    const end = start + word.length;
    if (!isWordBoundary(foldedText, end) || ALREADY_NEUTRAL_AFTER_REGEX.test(foldedText.slice(end))) {
      continue;
    }
    candidates.push({
      kind: "gender_marker",
      start,
      end,
      replacement: matchCase(text.slice(start, end), entry.canonical),
      priority: 3,
    });
  }
  return candidates;
}

/**
 * Surface rule: an article right before a gender marker or a name also
 * carries gender ("a coordenadora" → "o(a) coordenador(a)", "a Ana" → "o(a) [NOME]").
 */
function collectArticles(
  text: string,
  foldedText: string,
  anchors: ReadonlyArray<{ start: number }>,
): Candidate[] {
  const candidates: Candidate[] = [];
  for (const marker of anchors) {
    let before = foldedText.slice(0, marker.start);
    let match = /(?:^|[^\p{L}\p{N}-])([\p{L}]+)\s+$/u.exec(before);
    if (match !== null && INTERVENING_ADJECTIVES.has(match[1]!)) {
      // Skip one invariable adjective: "a principal autora".
      before = before.slice(0, before.length - match[0].length + match[0].indexOf(match[1]!));
      match = /(?:^|[^\p{L}\p{N}-])([\p{L}]+)\s+$/u.exec(before);
    }
    if (match === null) {
      continue;
    }
    const word = match[1]!;
    const entry = ARTICLE_LEXICON.get(word);
    if (entry === undefined) {
      continue;
    }
    const start = before.length - match[0].length + match[0].indexOf(word);
    const end = start + word.length;
    candidates.push({
      kind: "gender_article",
      start,
      end,
      replacement: matchCase(text.slice(start, end), entry.canonical),
      priority: 4,
    });
  }
  return candidates;
}

function selectNonOverlapping(candidates: Candidate[]): Candidate[] {
  const ordered = [...candidates].sort(
    (left, right) =>
      left.priority - right.priority ||
      right.end - right.start - (left.end - left.start) ||
      left.start - right.start,
  );
  const selected: Candidate[] = [];
  for (const candidate of ordered) {
    const overlaps = selected.some(
      (taken) => candidate.start < taken.end && taken.start < candidate.end,
    );
    if (!overlaps) {
      selected.push(candidate);
    }
  }
  return selected.sort((left, right) => left.start - right.start);
}

export function redact(input: RedactInput): RedactResult {
  const { text } = input;
  const foldedText = fold(text);

  const identity = selectNonOverlapping([
    ...collectKnownValues(text, foldedText, input.known),
    ...collectPattern(text, EMAIL_REGEX, "email", PLACEHOLDERS.email, 2),
    ...collectPattern(text, URL_REGEX, "url", PLACEHOLDERS.url, 2),
    ...collectPattern(text, PHONE_REGEX, "phone", PLACEHOLDERS.phone, 2),
  ]);
  const lexiconMarkers = collectGenderMarkers(text, foldedText);
  const commonNouns = collectCommonNounAnchors(foldedText);
  const markers = [
    ...lexiconMarkers,
    ...collectPostnominal(text, foldedText, [...lexiconMarkers, ...commonNouns]),
  ].filter(
    (marker) => !identity.some((taken) => marker.start < taken.end && taken.start < marker.end),
  );
  const selected = selectNonOverlapping([
    ...identity,
    ...markers,
    ...collectArticles(text, foldedText, [
      ...markers,
      ...identity.filter((taken) => taken.kind === "name"),
      ...commonNouns,
    ]),
  ]);

  let output = "";
  let cursor = 0;
  const redactions: Redaction[] = [];
  for (const candidate of selected) {
    output += text.slice(cursor, candidate.start);
    const redactedStart = output.length;
    output += candidate.replacement;
    redactions.push({
      kind: candidate.kind,
      original: text.slice(candidate.start, candidate.end),
      replacement: candidate.replacement,
      originalStart: candidate.start,
      originalEnd: candidate.end,
      redactedStart,
      redactedEnd: output.length,
    });
    cursor = candidate.end;
  }
  output += text.slice(cursor);

  return { text: output, redactions, version: REDACTION_VERSION };
}
