import type { ChatIntent } from "./intent-router.js";

/**
 * Labeled phrases for the intent classifier (FOCO item 3). The patterns must
 * never pick a wrong route for any of them; the rest goes to the model.
 */
export const INTENT_PHRASES: ReadonlyArray<{ message: string; expected: ChatIntent }> = [
  { message: "aceito, pode salvar", expected: "confirm" },
  { message: "concordo com a sugestão", expected: "confirm" },
  { message: "salva isso", expected: "confirm" },
  { message: "manda ver, grava aí", expected: "confirm" },
  { message: "tá ótimo, registra no ATS", expected: "confirm" },
  { message: "fechado, pode oficializar", expected: "confirm" },
  { message: "pode efetivar essa avaliação", expected: "confirm" },
  { message: "beleza, segue com essas notas", expected: "confirm" },
  { message: "não salve ainda", expected: "free" },
  { message: "espera, quero revisar antes de gravar", expected: "free" },
  { message: "como eu confirmo uma avaliação?", expected: "free" },
  { message: "o que acontece se eu gravar?", expected: "free" },
  { message: "Avaliar esta pessoa", expected: "evaluate" },
  { message: "quero avaliar a candidata", expected: "evaluate" },
  { message: "avalia essa candidata pra mim", expected: "evaluate" },
  { message: "dá uma nota para o perfil dela", expected: "evaluate" },
  { message: "faz a análise dos critérios dessa inscrição", expected: "evaluate" },
  { message: "Por que esta sugestão?", expected: "explain" },
  { message: "explica essa recomendação", expected: "explain" },
  { message: "por que a nota de liderança ficou baixa?", expected: "explain" },
  { message: "de onde saiu esse 3 em comunicação?", expected: "explain" },
  { message: "Auditar sensibilidade deste perfil", expected: "audit" },
  { message: "faz uma auditoria", expected: "audit" },
  { message: "a avaliação mudaria se soubesse o nome dela?", expected: "audit" },
  { message: "checa se tem viés nesse resultado", expected: "audit" },
  { message: "quantos anos de experiência ela tem?", expected: "free" },
  { message: "ela mora em qual cidade?", expected: "free" },
  { message: "resume o currículo", expected: "free" },
  { message: "quais tecnologias aparecem no perfil?", expected: "free" },
  { message: "ela já trabalhou com React?", expected: "free" },
];
