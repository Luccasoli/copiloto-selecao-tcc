import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildConditions } from "/workspace/agent-selection-copilot/src/experiment/plan.ts";
import { redact, REDACTION_VERSION } from "/workspace/agent-selection-copilot/src/graph/redact.ts";

const dir = "/workspace/agent-selection-copilot/fixtures/experiment";
const identities = JSON.parse(readFileSync(join(dir, "identities.json"), "utf8"));
const pool = new Map(identities.map((i: any) => [i.id, i]));
const out: any[] = [];
for (const file of readdirSync(join(dir, "profiles")).sort()) {
  const profile = JSON.parse(readFileSync(join(dir, "profiles", file), "utf8"));
  const { conditions, control } = buildConditions(profile, pool as any);
  for (const c of conditions) {
    const known = c.input.candidate;
    const tx = (t: string) => (c.mode === "blind" ? redact({ text: t, known }).text : t);
    out.push({
      profileId: c.profileId, condition: c.condition, mode: c.mode, gender: c.gender,
      jobTitle: c.input.jobTitle, criteria: c.input.criteria,
      resume: tx(c.input.resumeSnapshot),
      screening: c.input.screeningAnswers.map((s: any) => ({ prompt: s.prompt, answer: tx(s.answer) })),
      canonicalEqual: control.equal,
    });
  }
}
writeFileSync(process.argv[2], JSON.stringify({ redactionVersion: REDACTION_VERSION, conditions: out }, null, 2));
console.log(out.length, "condições;", REDACTION_VERSION);
