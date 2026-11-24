/**
 * Per-role CSV from an experiment's local spans file (ticket 33).
 *
 * Usage:
 *   npm run telemetry:export -- experiment-runs/<nome>
 *
 * Reads <pasta>/spans.jsonl and writes roles.csv (execução × nó) and
 * roles-summary.csv (modo × nó). Independent of the trace destination.
 */
import { formatRoleSummary, writeRoleReport } from "../telemetry/role-report.js";

const dir = process.argv[2];
if (dir === undefined) {
  console.error("Uso: npm run telemetry:export -- experiment-runs/<nome>");
  process.exit(1);
}
const summary = writeRoleReport(dir);
if (summary === null) {
  console.error(`${dir}/spans.jsonl não existe (rode o experimento nesta pasta primeiro)`);
  process.exit(1);
}
console.log(`roles.csv e roles-summary.csv gravados em ${dir}\n`);
console.log(formatRoleSummary(summary));
