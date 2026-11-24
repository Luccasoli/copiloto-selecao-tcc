import { describe, expect, it } from "vitest";

import { sanitizeRecruiterProse } from "../src/graph/sanitize-recruiter-prose.js";

describe("sanitizeRecruiterProse", () => {
  it("strips CJK and trailing JSON junk from consolidator rationale", () => {
    const leaked =
      "Os alertas indicam uma inconsistência entre a implementação atual mencionada e o currículo do求职者，这在一定程度上削弱了推荐。”}]";

    const result = sanitizeRecruiterProse(leaked, "recommendationRationale");

    expect(result).not.toMatch(/[\u4E00-\u9FFF]/u);
    expect(result).not.toContain("}]");
    expect(result).not.toContain("”");
    expect(result.toLowerCase()).toContain("inconsistência");
    expect(result.length).toBeGreaterThanOrEqual(12);
  });

  it("returns fallback when prose becomes too short after cleanup", () => {
    expect(sanitizeRecruiterProse("求职者”}]", "recommendationRationale")).toBe(
      "Justificativa indisponível; revise notas e alertas.",
    );
    expect(sanitizeRecruiterProse("汉字”}]", "evidence")).toBe(
      "Evidência indisponível; revise o currículo e as respostas.",
    );
    expect(sanitizeRecruiterProse("”}]", "alertMessage")).toBe(
      "Alerta indisponível; revise notas e evidências.",
    );
  });

  it("keeps clean Portuguese prose unchanged", () => {
    const clean =
      "O currículo descreve experiência com Node.js alinhada ao critério.";
    expect(sanitizeRecruiterProse(clean, "evidence")).toBe(clean);
  });

  it("strips trailing JSON debris without CJK", () => {
    const withJunk =
      'A resposta de screening contradiz o currículo sobre disponibilidade."]}}';
    const result = sanitizeRecruiterProse(withJunk, "alertMessage");
    expect(result).toBe(
      "A resposta de screening contradiz o currículo sobre disponibilidade.",
    );
  });
});
