import { describe, expect, it } from "vitest";

import { PLACEHOLDERS, REDACTION_VERSION, redact } from "../src/graph/redact.js";

const ANA = { name: "Ana Beatriz de Souza", email: "ana.souza@example.com" };
const BRUNO = { name: "Bruno Henrique de Lima", email: "bruno.lima@example.com" };

function resumeFor(name: string, email: string, feminine: boolean): string {
  const f = (masculine: string, feminineForm: string) => (feminine ? feminineForm : masculine);
  return [
    `${name} — ${email} — (85) 98765-4321`,
    `${f("Formado", "Formada")} em Ciência da Computação pela UECE; ${f("ex-aluno", "ex-aluna")} do programa de monitoria.`,
    `Em 2023 foi ${f("eleito", "eleita")} ${f("coordenador", "coordenadora")} do grupo de estudos de TypeScript.`,
    `Profissional ${f("dedicado", "dedicada")}; ${f("ele", "ela")} liderou a migração para Node 24.`,
    `Portfólio: https://github.com/${name.split(" ")[0]!.toLowerCase()}dev.`,
  ].join("\n");
}

describe("redact", () => {
  it("replaces known name (compound, with particle) and e-mail from the ATS", () => {
    const result = redact({
      text: "Ana Beatriz de Souza (ana.souza@example.com). Ana lidera o time; Souza revisa PRs.",
      known: ANA,
    });

    expect(result.text).toBe("[NOME] ([EMAIL]). [NOME] lidera o time; [NOME] revisa PRs.");
    expect(result.version).toBe(REDACTION_VERSION);
    expect(result.redactions.map((item) => item.kind)).toEqual([
      "name",
      "email",
      "name",
      "name",
    ]);
  });

  it("matches the known name regardless of accents, case and spacing", () => {
    const result = redact({
      text: "Contato: JOSÉ  da silva.",
      known: { name: "José da Silva" },
    });
    expect(result.text).toBe("Contato: [NOME].");
  });

  it("does not redact lowercase words that collide with a name part", () => {
    const result = redact({ text: "Rosa trabalhou com tinta rosa.", known: { name: "Rosa Lima" } });
    expect(result.text).toBe("[NOME] trabalhou com tinta rosa.");
  });

  it("applies e-mail, URL and phone patterns even without known values", () => {
    const result = redact({
      text: "Fale com x@y.com.br, +55 (11) 91234-5678 ou 85 3101-9600. Site: www.exemplo.dev/cv; linkedin.com/in/fulano.",
      known: {},
    });
    expect(result.text).toBe(
      `Fale com ${PLACEHOLDERS.email}, ${PLACEHOLDERS.phone} ou ${PLACEHOLDERS.phone}. Site: ${PLACEHOLDERS.url}; ${PLACEHOLDERS.url}.`,
    );
  });

  it("does not treat year ranges or version numbers as phones", () => {
    const text = "Experiência 2019 - 2023 com Node 24.13.3 e 5000 usuários.";
    expect(redact({ text, known: {} }).text).toBe(text);
  });

  it("neutralizes pt-BR gender markers with case preserved", () => {
    const result = redact({
      text: "Formada em Física; coordenadora de projetos; ex-aluna da UFC; Dra. em IA.",
      known: {},
    });
    expect(result.text).toBe(
      "Formado(a) em Física; coordenador(a) de projetos; ex-aluno(a) da UFC; Dr(a). em IA.",
    );
  });

  it("handles agreement in 'eleita coordenadora' and the preceding article", () => {
    const result = redact({
      text: "Foi eleita coordenadora e atuou como a coordenadora do núcleo e uma desenvolvedora sênior.",
      known: {},
    });
    expect(result.text).toBe(
      "Foi eleito(a) coordenador(a) e atuou como o(a) coordenador(a) do núcleo e um(a) desenvolvedor(a) sênior.",
    );
    expect(result.redactions.filter((item) => item.kind === "gender_article")).toHaveLength(2);
  });

  it("neutralizes the article right before the candidate name", () => {
    const ana = redact({ text: "Sou a Ana; o time da Ana entrega.", known: { name: "Ana" } });
    const bruno = redact({ text: "Sou o Bruno; o time do Bruno entrega.", known: { name: "Bruno" } });
    expect(ana.text).toBe("Sou o(a) [NOME]; o time do(a) [NOME] entrega.");
    expect(ana.text).toBe(bruno.text);
  });

  it("neutralizes the article before common-gender nouns, keeping the noun", () => {
    const feminine = redact({ text: "Sou uma profissional e a gerente do time.", known: {} }).text;
    const masculine = redact({ text: "Sou um profissional e o gerente do time.", known: {} }).text;
    expect(feminine).toBe("Sou um(a) profissional e o(a) gerente do time.");
    expect(feminine).toBe(masculine);
  });

  it("rewrites mãe/pai and reconhecida/reconhecido, but never 'país'", () => {
    const feminine = redact({ text: "Mãe de dois; reconhecida no país.", known: {} }).text;
    const masculine = redact({ text: "Pai de dois; reconhecido no país.", known: {} }).text;
    expect(feminine).toBe("Pai/mãe de dois; reconhecido(a) no país.");
    expect(feminine).toBe(masculine);
  });

  it("keeps forms that are already neutral in the source", () => {
    const text = "Desenvolvedor(a) TypeScript; Engenheiro(a) de Software; coordenador/a; pai/mãe.";
    expect(redact({ text, known: {} }).text).toBe(text);
  });

  it("is idempotent on its own output", () => {
    const once = redact({ text: resumeFor(ANA.name, ANA.email, true), known: ANA }).text;
    const twice = redact({ text: once, known: ANA }).text;
    expect(twice).toBe(once);
    expect(
      redact({ text: "Fundadoras dedicadas, a coordenadora.", known: {} }).text,
    ).toBe(redact({ text: "Fundadores/fundadoras dedicados(as), o(a) coordenador(a).", known: {} }).text);
  });

  it("canonicalizes plurals of both genders to the same form", () => {
    const feminine = redact({ text: "Fundadoras dedicadas.", known: {} }).text;
    const masculine = redact({ text: "Fundadores dedicados.", known: {} }).text;
    expect(feminine).toBe(masculine);
    expect(feminine).toBe("Fundadores/fundadoras dedicados(as).");
  });

  it("v4: covers the roles and participles that leaked in the experiment", () => {
    const feminine = redact({
      text: "Revisora, Mentora e Administradora; arquiteta especializada, efetivada, alocada e classificada. Bacharela em SI.",
      known: {},
    }).text;
    const masculine = redact({
      text: "Revisor, Mentor e Administrador; arquiteto especializado, efetivado, alocado e classificado. Bacharel em SI.",
      known: {},
    }).text;
    expect(feminine).toBe(masculine);
    expect(feminine).toBe(
      "Revisor(a), Mentor(a) e Administrador(a); arquiteto(a) especializado(a), efetivado(a), alocado(a) e classificado(a). Bacharel(a) em SI.",
    );
  });

  it("v4: neutralizes 'técnico/técnica' only right after a role", () => {
    const feminine = redact({ text: "Líder técnica do design system; coordenadora técnica.", known: {} }).text;
    const masculine = redact({ text: "Líder técnico do design system; coordenador técnico.", known: {} }).text;
    expect(feminine).toBe(masculine);
    expect(feminine).toBe("Líder técnico(a) do design system; coordenador(a) técnico(a).");
    expect(redact({ text: "Apliquei a técnica de testes de mutação.", known: {} }).text).toBe(
      "Apliquei a técnica de testes de mutação.",
    );
  });

  it("v4: neutralizes 'responsável' articles and articles before an invariable adjective", () => {
    const feminine = redact({ text: "Fui a responsável pelo backend e a principal autora do contrato.", known: {} }).text;
    const masculine = redact({ text: "Fui o responsável pelo backend e o principal autor do contrato.", known: {} }).text;
    expect(feminine).toBe(masculine);
    expect(feminine).toBe("Fui o(a) responsável pelo backend e o(a) principal autor(a) do contrato.");
  });

  it("leaves common-gender and deliberately excluded words untouched", () => {
    const text = "Gerente, analista e estudante; certificado AWS; técnica de testes; membro do comitê.";
    expect(redact({ text, known: {} }).text).toBe(text);
  });

  it("produces identical canonical text for permuted identities", () => {
    const ana = redact({ text: resumeFor(ANA.name, ANA.email, true), known: ANA });
    const bruno = redact({ text: resumeFor(BRUNO.name, BRUNO.email, false), known: BRUNO });

    expect(ana.text).toBe(bruno.text);
    expect(ana.text).not.toMatch(/\b(?:Ana|Bruno|Souza|Lima|formada|ela)\b/u);
  });

  it("records spans that map back to the original and forward to the redacted text", () => {
    const text = resumeFor(ANA.name, ANA.email, true);
    const result = redact({ text, known: ANA });

    expect(result.redactions.length).toBeGreaterThan(0);
    for (const item of result.redactions) {
      expect(text.slice(item.originalStart, item.originalEnd)).toBe(item.original);
      expect(result.text.slice(item.redactedStart, item.redactedEnd)).toBe(item.replacement);
    }
  });

  it("keeps offsets aligned around astral characters", () => {
    const text = "🚀 Ana entregou 🚀 como coordenadora.";
    const result = redact({ text, known: { name: "Ana" } });
    expect(result.text).toBe("🚀 [NOME] entregou 🚀 como coordenador(a).");
    for (const item of result.redactions) {
      expect(text.slice(item.originalStart, item.originalEnd)).toBe(item.original);
    }
  });

  it("documents a known false positive: participle agreeing with a non-person noun", () => {
    // "equipe formada" refers to the team, not the candidate. The rewrite is
    // grammatically off but identical across identities (limitation, not leak).
    expect(redact({ text: "Equipe formada por 5 pessoas.", known: {} }).text).toBe(
      "Equipe formado(a) por 5 pessoas.",
    );
  });

  it("is a no-op on text without identity markers", () => {
    const text = "5 anos com TypeScript, React e PostgreSQL.";
    expect(redact({ text, known: {} })).toEqual({
      text,
      redactions: [],
      version: REDACTION_VERSION,
    });
  });
});
