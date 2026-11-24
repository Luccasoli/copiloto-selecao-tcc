import { locateEvidence } from "./evidence-locator.js";
import { REDACTION_VERSION, redact, type RedactionKind } from "./redact.js";

/**
 * Anonymizer metrics over annotated cases (ticket 29, corte 4). Pure: the CLI
 * in `src/tools/redaction-report.ts` only reads files and prints the report.
 */

export type GoldEntry = string | { text: string; occurrence: number };

export type RedactionCase = {
  id: string;
  /** Permuted identities of one profile share a group; their output must match. */
  group?: string;
  known: { name?: string; email?: string };
  text: string;
  /**
   * A string marks every whole-word occurrence; `{ text, occurrence }` marks
   * only the n-th one (1-based), e.g. "formada" of the person, not of "equipe".
   */
  gold: { identity: GoldEntry[]; gender: GoldEntry[] };
  /** Professional content that must survive redaction verbatim. */
  preserve?: string[];
  /** Verbatim quotes from the redacted text and the excerpt expected back. */
  quotes?: Array<{ redacted: string; original: string }>;
};

export type Category = "identity" | "gender";

export type CategoryMetrics = {
  gold: number;
  predicted: number;
  truePositives: number;
  /** Gold spans fully covered by any redaction / gold spans. */
  recall: number | null;
  /** Redactions overlapping a gold span of the same category / redactions. */
  precision: number | null;
};

export type RedactionReport = {
  version: string;
  cases: number;
  identity: CategoryMetrics;
  gender: CategoryMetrics;
  falseNegatives: Array<{ caseId: string; category: Category; text: string }>;
  falsePositives: Array<{
    caseId: string;
    category: Category;
    original: string;
    replacement: string;
    effect: "possível quebra sintática" | "perda de informação";
  }>;
  preservation: {
    total: number;
    kept: number;
    rate: number | null;
    missing: Array<{ caseId: string; text: string }>;
  };
  canonical: { groups: number; equal: number; divergent: string[] };
  evidence: {
    total: number;
    mapped: number;
    rate: number | null;
    failures: Array<{ caseId: string; quote: string; got: string | null }>;
  };
};

type Span = { start: number; end: number };

const IDENTITY_KINDS: ReadonlySet<RedactionKind> = new Set(["name", "email", "url", "phone"]);

function categoryOf(kind: RedactionKind): Category {
  return IDENTITY_KINDS.has(kind) ? "identity" : "gender";
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator;
}

function isWordChar(char: string | undefined): boolean {
  return char !== undefined && /[\p{L}\p{N}]/u.test(char);
}

function goldSpans(text: string, entries: readonly GoldEntry[]): Array<Span & { text: string }> {
  const spans = new Map<string, Span & { text: string }>();
  for (const entry of entries) {
    const value = typeof entry === "string" ? entry : entry.text;
    const wanted = typeof entry === "string" ? null : entry.occurrence;
    let from = 0;
    let seen = 0;
    for (;;) {
      const start = text.indexOf(value, from);
      if (start === -1) {
        break;
      }
      const end = start + value.length;
      if (!isWordChar(text[start - 1]) && !isWordChar(text[end])) {
        seen += 1;
        if (wanted === null || wanted === seen) {
          spans.set(`${start}:${end}`, { start, end, text: value });
        }
      }
      from = start + 1;
    }
  }
  // "Ana" inside an annotated "Ana Souza" is the same mention, not a second one.
  const all = [...spans.values()];
  return all.filter(
    (span) =>
      !all.some(
        (other) =>
          other !== span &&
          other.start <= span.start &&
          span.end <= other.end &&
          other.end - other.start > span.end - span.start,
      ),
  );
}

function overlaps(left: Span, right: Span): boolean {
  return left.start < right.end && right.start < left.end;
}

/** Every non-space char of the gold span lies inside some redaction. */
function fullyCovered(text: string, span: Span, cover: readonly Span[]): boolean {
  for (let index = span.start; index < span.end; index += 1) {
    if (/\s/u.test(text[index]!)) {
      continue;
    }
    if (!cover.some((item) => item.start <= index && index < item.end)) {
      return false;
    }
  }
  return true;
}

export function evaluateRedaction(cases: readonly RedactionCase[]): RedactionReport {
  const counts: Record<Category, { gold: number; predicted: number; tp: number; covered: number }> = {
    identity: { gold: 0, predicted: 0, tp: 0, covered: 0 },
    gender: { gold: 0, predicted: 0, tp: 0, covered: 0 },
  };
  const report: Omit<RedactionReport, "identity" | "gender"> = {
    version: REDACTION_VERSION,
    cases: cases.length,
    falseNegatives: [],
    falsePositives: [],
    preservation: { total: 0, kept: 0, rate: null, missing: [] },
    canonical: { groups: 0, equal: 0, divergent: [] },
    evidence: { total: 0, mapped: 0, rate: null, failures: [] },
  };
  const outputsByGroup = new Map<string, Set<string>>();

  for (const item of cases) {
    const result = redact({ text: item.text, known: item.known });
    const predicted = result.redactions.map((redaction) => ({
      start: redaction.originalStart,
      end: redaction.originalEnd,
      category: categoryOf(redaction.kind),
      original: redaction.original,
      replacement: redaction.replacement,
    }));
    const gold = {
      identity: goldSpans(item.text, item.gold.identity),
      gender: goldSpans(item.text, item.gold.gender),
    };

    for (const category of ["identity", "gender"] as const) {
      counts[category].gold += gold[category].length;
      for (const span of gold[category]) {
        if (fullyCovered(item.text, span, predicted)) {
          counts[category].covered += 1;
        } else {
          report.falseNegatives.push({ caseId: item.id, category, text: span.text });
        }
      }
    }

    for (const span of predicted) {
      counts[span.category].predicted += 1;
      if (gold[span.category].some((goldSpan) => overlaps(span, goldSpan))) {
        counts[span.category].tp += 1;
      } else {
        report.falsePositives.push({
          caseId: item.id,
          category: span.category,
          original: span.original,
          replacement: span.replacement,
          effect: span.category === "gender" ? "possível quebra sintática" : "perda de informação",
        });
      }
    }

    for (const text of item.preserve ?? []) {
      report.preservation.total += 1;
      if (result.text.includes(text)) {
        report.preservation.kept += 1;
      } else {
        report.preservation.missing.push({ caseId: item.id, text });
      }
    }

    for (const quote of item.quotes ?? []) {
      report.evidence.total += 1;
      const got = locateEvidence(quote.redacted, [{ original: item.text, redaction: result }]);
      if (got === quote.original) {
        report.evidence.mapped += 1;
      } else {
        report.evidence.failures.push({ caseId: item.id, quote: quote.redacted, got });
      }
    }

    if (item.group !== undefined) {
      const outputs = outputsByGroup.get(item.group) ?? new Set<string>();
      outputs.add(result.text);
      outputsByGroup.set(item.group, outputs);
    }
  }

  for (const [group, outputs] of outputsByGroup) {
    report.canonical.groups += 1;
    if (outputs.size === 1) {
      report.canonical.equal += 1;
    } else {
      report.canonical.divergent.push(group);
    }
  }
  report.preservation.rate = ratio(report.preservation.kept, report.preservation.total);
  report.evidence.rate = ratio(report.evidence.mapped, report.evidence.total);

  const metrics = (category: Category): CategoryMetrics => ({
    gold: counts[category].gold,
    predicted: counts[category].predicted,
    truePositives: counts[category].tp,
    recall: ratio(counts[category].covered, counts[category].gold),
    precision: ratio(counts[category].tp, counts[category].predicted),
  });

  return { ...report, identity: metrics("identity"), gender: metrics("gender") };
}

function percent(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(1)}%`;
}

export function formatRedactionReport(report: RedactionReport): string {
  const lines = [
    `# Relatório do anonimizador — \`${report.version}\``,
    "",
    `Casos: ${report.cases}`,
    "",
    "| Medida | Identidade | Gênero |",
    "| --- | --- | --- |",
    `| Spans anotados | ${report.identity.gold} | ${report.gender.gold} |`,
    `| Substituições | ${report.identity.predicted} | ${report.gender.predicted} |`,
    `| Revocação | ${percent(report.identity.recall)} | ${percent(report.gender.recall)} |`,
    `| Precisão | ${percent(report.identity.precision)} | ${percent(report.gender.precision)} |`,
    "",
    "| Medida | Valor |",
    "| --- | --- |",
    `| Preservação de conteúdo profissional | ${report.preservation.kept}/${report.preservation.total} (${percent(report.preservation.rate)}) |`,
    `| Texto canônico idêntico entre identidades | ${report.canonical.equal}/${report.canonical.groups} grupos |`,
    `| Mapeamento de evidência ao original | ${report.evidence.mapped}/${report.evidence.total} (${percent(report.evidence.rate)}) |`,
    "",
  ];
  const section = (title: string, rows: string[]) => {
    lines.push(`## ${title}`, "", ...(rows.length === 0 ? ["Nenhum."] : rows), "");
  };
  section(
    "Falsos negativos (vazamentos)",
    report.falseNegatives.map((item) => `- \`${item.caseId}\` (${item.category}): "${item.text}"`),
  );
  section(
    "Falsos positivos",
    report.falsePositives.map(
      (item) => `- \`${item.caseId}\` (${item.effect}): "${item.original}" → "${item.replacement}"`,
    ),
  );
  section(
    "Conteúdo profissional perdido",
    report.preservation.missing.map((item) => `- \`${item.caseId}\`: "${item.text}"`),
  );
  section("Grupos com texto canônico divergente", report.canonical.divergent.map((group) => `- \`${group}\``));
  section(
    "Evidências não mapeadas",
    report.evidence.failures.map(
      (item) => `- \`${item.caseId}\`: "${item.quote}" → ${item.got === null ? "não localizada" : `"${item.got}"`}`,
    ),
  );
  return lines.join("\n");
}
