import { describe, expect, it } from "vitest";

import {
  DEFAULT_JOB_APPLICATION_LIST_LIMIT,
  DEFAULT_OPENAI_MODEL,
  DEFAULT_PROBE_JOB_ID,
  DEFAULT_PROBE_RECRUITER_ID,
  loadSelectionRuntimeConfig,
  SELECTION_MCP_TOOLS,
} from "../src/config.js";

describe("loadSelectionRuntimeConfig", () => {
  it("requires COPILOT_AUTOMATION_BEARER", () => {
    expect(() =>
      loadSelectionRuntimeConfig({
        COPILOT_AUTOMATION_BEARER: "",
      }),
    ).toThrow(/COPILOT_AUTOMATION_BEARER is required/);
  });

  it("defaults port 3002, probe ids, and derives ATS MCP URL", () => {
    const config = loadSelectionRuntimeConfig({
      COPILOT_AUTOMATION_BEARER: "seed-token-selection-copilot",
    });
    expect(config.port).toBe(3002);
    expect(config.atsMcpUrl).toBe("http://backend:3000/mcp");
    expect(config.probeDelegatedRecruiterId).toBe(DEFAULT_PROBE_RECRUITER_ID);
    expect(config.probeJobId).toBe(DEFAULT_PROBE_JOB_ID);
    expect(config.debugProbeEnabled).toBe(true);
    expect(config.jobApplicationListLimit).toBe(DEFAULT_JOB_APPLICATION_LIST_LIMIT);
    expect(config.databaseUrl).toBeNull();
    expect(config.llm).toEqual({
      enabled: false,
      apiKey: null,
      baseUrl: null,
      temperature: null,
      seed: null,
      seedSupported: true,
      reasoningEffort: null,
      model: DEFAULT_OPENAI_MODEL,
    });
    expect([...SELECTION_MCP_TOOLS]).toEqual([
      "listApplications",
      "getApplication",
      "getJob",
      "submitEvaluation",
    ]);
  });

  it("honours ATS_MCP_URL override", () => {
    const config = loadSelectionRuntimeConfig({
      COPILOT_AUTOMATION_BEARER: "token",
      ATS_MCP_URL: "http://custom:4000/mcp/",
    });
    expect(config.atsMcpUrl).toBe("http://custom:4000/mcp");
  });

  it("disables debug probe in production unless explicitly enabled", () => {
    const off = loadSelectionRuntimeConfig({
      COPILOT_AUTOMATION_BEARER: "token",
      NODE_ENV: "production",
    });
    expect(off.debugProbeEnabled).toBe(false);

    const on = loadSelectionRuntimeConfig({
      COPILOT_AUTOMATION_BEARER: "token",
      NODE_ENV: "production",
      COPILOT_DEBUG_PROBE: "1",
    });
    expect(on.debugProbeEnabled).toBe(true);
  });

  it("enables LLM when OPENAI_API_KEY is set and kill-switch is omitted", () => {
    const config = loadSelectionRuntimeConfig({
      COPILOT_AUTOMATION_BEARER: "token",
      OPENAI_API_KEY: "sk-test",
    });
    expect(config.llm).toEqual({
      enabled: true,
      apiKey: "sk-test",
      baseUrl: null,
      temperature: null,
      seed: null,
      seedSupported: true,
      reasoningEffort: null,
      model: DEFAULT_OPENAI_MODEL,
    });
  });

  it("disables LLM when COPILOT_LLM_ENABLED is false", () => {
    const config = loadSelectionRuntimeConfig({
      COPILOT_AUTOMATION_BEARER: "token",
      OPENAI_API_KEY: "sk-test",
      COPILOT_LLM_ENABLED: "false",
    });
    expect(config.llm.enabled).toBe(false);
    expect(config.llm.apiKey).toBe("sk-test");
  });

  it("reads a provider without seed and the reasoning effort", () => {
    const config = loadSelectionRuntimeConfig({
      COPILOT_AUTOMATION_BEARER: "token",
      OPENAI_API_KEY: "key",
      COPILOT_LLM_SEED_SUPPORTED: "false",
      COPILOT_LLM_REASONING_EFFORT: "none",
    });
    expect(config.llm).toMatchObject({ seed: null, seedSupported: false, reasoningEffort: "none" });
    expect(() =>
      loadSelectionRuntimeConfig({
        COPILOT_AUTOMATION_BEARER: "token",
        COPILOT_LLM_SEED_SUPPORTED: "false",
        COPILOT_LLM_SEED: "7",
      }),
    ).toThrow("COPILOT_LLM_SEED cannot be set");
  });
});
