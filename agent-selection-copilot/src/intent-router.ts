import { isAuditIntent } from "./audit-intent.js";
import { isConfirmIntent, isHoldOrQuestion } from "./confirm-intent.js";
import { isEvaluateIntent } from "./evaluate-intent.js";
import { isExplainIntent } from "./explain-intent.js";

/** Closed list of routes for an application-scoped turn; "free" is the plain question. */
export const CHAT_INTENTS = ["confirm", "audit", "evaluate", "explain", "free"] as const;
export type ChatIntent = (typeof CHAT_INTENTS)[number];

/**
 * Who picked the route: a fixed pattern, the model (closed list), the fallback,
 * or a short "sim" answering the copilot's own confirmation question.
 */
export type IntentSource = "pattern" | "llm" | "fallback" | "reply";

export type IntentDecision = { intent: ChatIntent; source: IntentSource };

/** Model fallback: sees only the recruiter's message and answers one name from the list. */
export type IntentClassifier = {
  classify(message: string): Promise<ChatIntent>;
};

/**
 * A short, unambiguous yes to the copilot's own confirmation question: the whole
 * message, not just its first word ("pode esperar" is not a yes).
 */
const AFFIRMATIVE =
  /^\s*(sim|s|ok|confirmo|claro|isso|com\s+certeza|pode(\s+(gravar|salvar|confirmar))?|grava|salva)\s*[.!]*\s*$/i;

export function matchIntentPattern(message: string): ChatIntent | null {
  if (isConfirmIntent(message)) return "confirm";
  if (isAuditIntent(message)) return "audit";
  if (isEvaluateIntent(message)) return "evaluate";
  if (isExplainIntent(message)) return "explain";
  return null;
}

/**
 * Patterns first; the model only when none matches. A "confirm" never writes by
 * itself, whoever read it: the turn shows what will be saved and waits for the
 * recruiter's click (or a short "sim"). Any negation or question vetoes the
 * model's "confirm", and a model failure falls back to the plain question.
 */
export async function routeIntent(
  message: string,
  classifier: IntentClassifier | null,
  options: { awaitingConfirmation?: boolean } = {},
): Promise<IntentDecision> {
  if (
    options.awaitingConfirmation === true &&
    AFFIRMATIVE.test(message) &&
    !isHoldOrQuestion(message)
  ) {
    return { intent: "confirm", source: "reply" };
  }
  const matched = matchIntentPattern(message);
  if (matched !== null) {
    return { intent: matched, source: "pattern" };
  }
  if (classifier === null) {
    return { intent: "free", source: "fallback" };
  }
  let intent: ChatIntent;
  try {
    intent = await classifier.classify(message);
  } catch {
    return { intent: "free", source: "fallback" };
  }
  if (intent === "confirm" && isHoldOrQuestion(message)) {
    return { intent: "free", source: "fallback" };
  }
  return { intent, source: "llm" };
}

/** Reads the model's answer; anything outside the list is the plain question. */
export function parseIntentAnswer(raw: string): ChatIntent {
  const word = raw.trim().toLowerCase().replace(/[^a-z]/g, "");
  return (CHAT_INTENTS as readonly string[]).includes(word) ? (word as ChatIntent) : "free";
}
