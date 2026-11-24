import { describe, expect, it } from "vitest";

import {
  evaluateRedaction,
  formatRedactionReport,
  type RedactionCase,
} from "../src/graph/redaction-metrics.js";
import { REDACTION_VERSION } from "../src/graph/redact.js";

const feminine: RedactionCase = {
  id: "f",
  group: "p1",
  known: { name: "Ana Souza" },
  text: "Sou a Ana Souza, formada na UECE e admirada pela equipe formada em 2020.",
  gold: {
    identity: ["Ana Souza", "Ana"],
    gender: ["a Ana", { text: "formada", occurrence: 1 }, "admirada"],
  },
  preserve: ["UECE", "2020"],
  quotes: [{ redacted: "formado(a) na UECE", original: "formada na UECE" }],
};

const masculine: RedactionCase = {
  ...feminine,
  id: "m",
  known: { name: "Bruno Lima" },
  text: "Sou o Bruno Lima, formado na UECE e admirado pela equipe formada em 2020.",
  gold: { identity: ["Bruno Lima"], gender: ["o Bruno", "formado", "admirado"] },
  quotes: [],
};

describe("evaluateRedaction", () => {
  it("computes recall/precision per category and lists leaks and false positives", () => {
    const report = evaluateRedaction([feminine]);

    expect(report.version).toBe(REDACTION_VERSION);
    // "Ana" inside "Ana Souza" is one mention, not two.
    expect(report.identity).toMatchObject({ gold: 1, recall: 1, precision: 1 });
    // "a Ana" counts as covered even though the space between words is not redacted.
    expect(report.gender.gold).toBe(3);
    expect(report.gender.recall).toBe(2 / 3);
    expect(report.falseNegatives).toEqual([
      { caseId: "f", category: "gender", text: "admirada" },
    ]);
    expect(report.falsePositives).toEqual([
      {
        caseId: "f",
        category: "gender",
        original: "formada",
        replacement: "formado(a)",
        effect: "possível quebra sintática",
      },
    ]);
  });

  it("measures preservation, evidence mapping and canonical equality per group", () => {
    const report = evaluateRedaction([feminine, masculine]);

    expect(report.preservation).toMatchObject({ total: 4, kept: 4, rate: 1 });
    expect(report.evidence).toMatchObject({ total: 1, mapped: 1, rate: 1 });
    // "admirada" × "admirado" is not in the lexicon, so the group diverges.
    expect(report.canonical).toEqual({ groups: 1, equal: 0, divergent: ["p1"] });
  });

  it("returns null ratios when there is nothing to measure", () => {
    const report = evaluateRedaction([
      { id: "empty", known: {}, text: "Node e PostgreSQL.", gold: { identity: [], gender: [] } },
    ]);
    expect(report.identity.recall).toBeNull();
    expect(report.identity.precision).toBeNull();
    expect(report.evidence.rate).toBeNull();
  });

  it("formats a markdown report with the version and every section", () => {
    const text = formatRedactionReport(evaluateRedaction([feminine, masculine]));
    expect(text).toContain(`\`${REDACTION_VERSION}\``);
    expect(text).toContain("| Revocação |");
    expect(text).toContain("## Falsos negativos (vazamentos)");
    expect(text).toContain('"admirada"');
    expect(text).toContain("- `p1`");
  });
});
