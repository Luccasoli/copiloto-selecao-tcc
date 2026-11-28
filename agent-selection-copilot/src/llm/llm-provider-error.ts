export class LlmProviderError extends Error {
  readonly code = "llm_provider_failed" as const;

  constructor(message: string) {
    super(message);
    this.name = "LlmProviderError";
  }
}
