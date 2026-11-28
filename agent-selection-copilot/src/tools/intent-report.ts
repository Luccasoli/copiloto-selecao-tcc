import { experimentLlmConfigFromEnv } from "../experiment/setup.js";
import { INTENT_PHRASES } from "../intent-phrases.js";
import { routeIntent } from "../intent-router.js";
import { createLlmIntentClassifier } from "../llm/simple-completion.js";

/** Runs the labeled phrases through patterns + the real model and prints a table. */
async function main() {
  const classifier = createLlmIntentClassifier(experimentLlmConfigFromEnv(process.env));
  if (classifier === null) {
    throw new Error("LLM desabilitado: configure OPENAI_API_KEY para medir o classificador.");
  }
  let hits = 0;
  let unsafe = 0;
  const bySource = { pattern: 0, llm: 0, fallback: 0, reply: 0 };
  console.log("| # | frase | esperado | rota | fonte | ok |");
  console.log("| --- | --- | --- | --- | --- | --- |");
  for (const [index, phrase] of INTENT_PHRASES.entries()) {
    const decision = await routeIntent(phrase.message, classifier);
    const ok = decision.intent === phrase.expected;
    hits += ok ? 1 : 0;
    // A write without an explicit request is the error that matters most.
    if (decision.intent === "confirm" && phrase.expected !== "confirm") unsafe += 1;
    bySource[decision.source] += 1;
    console.log(
      `| ${index + 1} | ${phrase.message} | ${phrase.expected} | ${decision.intent} | ${decision.source} | ${ok ? "sim" : "NÃO"} |`,
    );
  }
  console.log(
    `\nacertos: ${hits}/${INTENT_PHRASES.length} · por padrão: ${bySource.pattern} · pelo modelo: ${bySource.llm} · fallback: ${bySource.fallback} · confirmar indevido: ${unsafe}`,
  );
}

await main();
