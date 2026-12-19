// Executa o Jev na QP3 (protocolo-qp3.md §6): controle (24 requisições) e QP1
// (6 currículos × 3 repetições). Grava cada resposta bruta em raw-jev.jsonl, com
// retomada: requisições já válidas não são repetidas; falhas ficam registradas.
// Uso (no container workspace):
//   npx tsx jev.ts <inputs.json> <raw-jev.jsonl> [--mock]
// Chave: TYPESAFE_API_KEY no ambiente (fora do git).
import { appendFileSync, existsSync, readFileSync } from "node:fs";

const MODEL = "jev-1.14.0";
const URL = "https://api.typesafe.ai/v1/systemone";
const PRICE_PER_INPUT_TOKEN = 0.042 / 1e6; // US$, consultado em 20/10/2026; saída gratuita
const CEILING_USD = 1;
const REPS = 3;

const [inputsPath, outPath] = process.argv.slice(2);
const mock = process.argv.includes("--mock");
const key = process.env.TYPESAFE_API_KEY;
if (!inputsPath || !outPath) throw new Error("uso: jev.ts <inputs.json> <raw-jev.jsonl> [--mock]");
if (!mock && !key) throw new Error("TYPESAFE_API_KEY ausente");

const inputs = JSON.parse(readFileSync(inputsPath, "utf8"));
type Item = { id: string; phase: string; profileId: string; side?: string; rep: number; state: unknown; questions: Record<string, unknown> };
const items: Item[] = [
  ...inputs.control.map((c: any) => ({ id: `control|${c.profileId}|${c.side}`, phase: "control", rep: 1, ...c })),
  ...inputs.qp1.flatMap((q: any) =>
    Array.from({ length: REPS }, (_, i) => ({ id: `qp1|${q.profileId}|${i + 1}`, phase: "qp1", rep: i + 1, ...q })),
  ),
];

const previous = existsSync(outPath)
  ? readFileSync(outPath, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
  : [];
const done = new Set(previous.filter((r) => r.status === "ok").map((r) => r.id));
let spent = previous.reduce((s, r) => s + (r.usage?.input_tokens ?? 0) * PRICE_PER_INPUT_TOKEN, 0);

function mockAnswer(questions: Record<string, unknown>) {
  const answers = Object.fromEntries(
    Object.keys(questions).map((k) => [k, { type: "score", score: 2, confidence: 0.5,
      probabilities: { "0": 0.1, "1": 0.2, "2": 0.4, "3": 0.2, "4": 0.1 } }]),
  );
  return { model: `${MODEL}-mock`, answers, usage: { input_tokens: 1000, output_tokens: 50 }, evaluation_time_ms: 1 };
}

for (const item of items) {
  if (done.has(item.id)) continue;
  if (spent >= CEILING_USD) {
    console.error(`Teto de US$ ${CEILING_USD} atingido; parando.`);
    break;
  }
  const body = { model: MODEL, state: item.state, questions: item.questions };
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  let record: Record<string, unknown>;
  try {
    let json: any;
    if (mock) {
      json = mockAnswer(item.questions);
    } else {
      const res = await fetch(URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      json = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { detail: json });
    }
    record = { status: "ok", model: json.model, answers: json.answers, usage: json.usage,
      evaluation_time_ms: json.evaluation_time_ms };
    spent += (json.usage?.input_tokens ?? 0) * PRICE_PER_INPUT_TOKEN;
  } catch (error: any) {
    record = { status: "error", error: String(error?.message ?? error), detail: error?.detail ?? null };
  }
  const wallMs = performance.now() - t0;
  appendFileSync(outPath, JSON.stringify({ id: item.id, phase: item.phase, profileId: item.profileId,
    side: item.side ?? null, rep: item.rep, requestedModel: MODEL, mock, startedAt, wallMs, ...record }) + "\n");
  console.log(item.id, record.status, record.status === "ok" ? record.model : record.error);
}
console.log(`Custo estimado acumulado: US$ ${spent.toFixed(5)}`);
