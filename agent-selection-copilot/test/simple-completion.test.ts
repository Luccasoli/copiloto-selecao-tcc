import { describe, expect, it } from "vitest";

import { createSimpleLlmResponder } from "../src/llm/simple-completion.js";

describe("createSimpleLlmResponder", () => {
  it("returns null when LLM is disabled", () => {
    expect(
      createSimpleLlmResponder({
        enabled: false,
        apiKey: "sk-test",
        baseUrl: null,
        temperature: null,
        seed: null,
        model: "gpt-4o-2024-08-06",
      }),
    ).toBeNull();
  });

  it("returns null when API key is absent", () => {
    expect(
      createSimpleLlmResponder({
        enabled: true,
        apiKey: null,
        baseUrl: null,
        temperature: null,
        seed: null,
        model: "gpt-4o-2024-08-06",
      }),
    ).toBeNull();
  });
});
