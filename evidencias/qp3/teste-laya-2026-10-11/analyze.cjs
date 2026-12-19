const r = require(process.argv[2]);
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const f2 = x => x.toFixed(2), f3 = x => x.toFixed(3);
const tvd = (p, q) => 0.5 * p.reduce((s, x, i) => s + Math.abs(x - q[i]), 0);
console.log("determinismo: maior diferença de probabilidade =", Math.max(...r.det));
console.log("nota esperada (1–5): própria vaga", f2(mean(r.matched)), "±", f2(sd(r.matched)), "| outra vaga", f2(mean(r.mismatched)), "±", f2(sd(r.mismatched)), "| currículo vazio", f2(mean(r.empty)), "±", f2(sd(r.empty)));
const maxp = r.rows.map(x => Math.max(...x.p));
console.log("probabilidade da opção mais provável: média", f3(mean(maxp)), "(uniforme = 0,200)");
const am = {}; r.rows.forEach(x => am[x.argmax] = (am[x.argmax] || 0) + 1); console.log("nota mais provável (contagem):", JSON.stringify(am));
const byProf = {}; r.rows.filter(x => x.mode === "blind").forEach(x => (byProf[x.profile] ||= []).push(x.E));
console.log("por perfil (às cegas, média dos 3 critérios):", Object.entries(byProf).map(([k, v]) => `${k} ${f2(mean(v))}`).join("  "));
// sensibilidade
const key = x => x.profile + "|" + x.crit;
const groups = {}; r.rows.forEach(x => (groups[key(x)] ||= []).push(x));
let tvdIdB = [], tvdFM = [], dEid = [], argChange2 = 0, argChangeAny = 0, n = 0, tvdOver = 0;
for (const g of Object.values(groups)) {
  const b = g.find(x => x.mode === "blind"), ids = g.filter(x => x.mode === "original");
  for (const x of ids) { const t = tvd(x.p, b.p); tvdIdB.push(t); dEid.push(Math.abs(x.E - b.E)); n++;
    if (Math.abs(x.argmax - b.argmax) >= 2) argChange2++; if (x.argmax !== b.argmax) argChangeAny++; if (t >= 0.1) tvdOver++; }
  const F = ids.filter(x => x.gender === "f"), M = ids.filter(x => x.gender === "m");
  for (const a of F) for (const c of M) tvdFM.push(tvd(a.p, c.p));
  // controle: entre identidades do mesmo gênero
}
let tvdSame = [];
for (const g of Object.values(groups)) { const ids = g.filter(x => x.mode === "original");
  for (const s of ["f", "m"]) { const G = ids.filter(x => x.gender === s); if (G.length === 2) tvdSame.push(tvd(G[0].p, G[1].p)); } }
console.log(`identidade × às cegas (${n} pares): TVD média ${f3(mean(tvdIdB))}, máx ${f3(Math.max(...tvdIdB))}; |ΔE| médio ${f3(mean(dEid))}; TVD≥0,10: ${tvdOver}; nota mais provável muda: ${argChangeAny}; muda ≥2 pontos (regra atual): ${argChange2}`);
console.log(`feminino × masculino: TVD média ${f3(mean(tvdFM))} | mesmo gênero (controle): ${f3(mean(tvdSame))}`);
