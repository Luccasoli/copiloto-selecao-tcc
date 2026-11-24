import { describe, expect, it } from "vitest";

import {
  isOverlyBroadRequest,
  requiresApplicationScope,
} from "../src/job-scope-guard.js";

describe("requiresApplicationScope", () => {
  it("allows queue-level questions", () => {
    expect(requiresApplicationScope("Quantos inscritos temos?")).toBe(false);
    expect(requiresApplicationScope("Quem está em Interview?")).toBe(false);
    expect(requiresApplicationScope("Mostrar a fila")).toBe(false);
    expect(requiresApplicationScope("Quantos estão em triagem?")).toBe(false);
    expect(requiresApplicationScope("Quem está na etapa triagem?")).toBe(false);
    expect(requiresApplicationScope("Quem já tem insight pronto?")).toBe(false);
  });

  it("requires a selected application for deep per-person questions", () => {
    expect(requiresApplicationScope("Qual o currículo desta pessoa?")).toBe(true);
    expect(requiresApplicationScope("Analise a triagem dela")).toBe(true);
    expect(requiresApplicationScope("Avaliar esta inscrição")).toBe(true);
    expect(requiresApplicationScope("Does the resume mention Kubernetes?")).toBe(true);
    expect(requiresApplicationScope("Por que esta sugestão?")).toBe(true);
    expect(requiresApplicationScope("Quem está em Screening?")).toBe(false);
  });
});

describe("isOverlyBroadRequest", () => {
  it("flags bulk analysis that would dump many resumes", () => {
    expect(isOverlyBroadRequest("Avaliar todos os inscritos")).toBe(true);
    expect(isOverlyBroadRequest("Analisar todos os currículos")).toBe(true);
    expect(isOverlyBroadRequest("Comparar os currículos de todos")).toBe(true);
    expect(isOverlyBroadRequest("All resumes please")).toBe(true);
  });

  it("allows metadata queue questions and single-person depth", () => {
    expect(isOverlyBroadRequest("Quantos inscritos?")).toBe(false);
    expect(isOverlyBroadRequest("Quem já tem insight?")).toBe(false);
    expect(isOverlyBroadRequest("Avaliar esta pessoa")).toBe(false);
  });
});
