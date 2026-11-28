/**
 * Anonymizer report over annotated cases (ticket 29, corte 4).
 * Usage: npm run redaction:report -- fixtures/redaction/dev [--json]
 * Each *.json file holds one RedactionCase or an array of them.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  evaluateRedaction,
  formatRedactionReport,
  type RedactionCase,
} from "../graph/redaction-metrics.js";

const [directory, ...flags] = process.argv.slice(2);
if (directory === undefined) {
  console.error("Uso: npm run redaction:report -- <pasta com casos .json> [--json]");
  process.exit(2);
}

const cases: RedactionCase[] = readdirSync(directory)
  .filter((file) => file.endsWith(".json"))
  .sort()
  .flatMap((file) => {
    const parsed = JSON.parse(readFileSync(join(directory, file), "utf8")) as
      | RedactionCase
      | RedactionCase[];
    return Array.isArray(parsed) ? parsed : [parsed];
  });

if (cases.length === 0) {
  console.error(`Nenhum caso .json em ${directory}`);
  process.exit(1);
}

const report = evaluateRedaction(cases);
console.log(flags.includes("--json") ? JSON.stringify(report, null, 2) : formatRedactionReport(report));
