import { describe, expect, it, vi } from "vitest";

import {
  createAtsSelectionMcp,
  retryBootProbe,
} from "../src/ats-mcp-adapter.js";
import * as mcpClientModule from "../src/ats-mcp-client.js";
import type { AtsMcpClient } from "../src/ats-mcp-client.js";

const PROBE_RECRUITER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function mockClient(listTools: AtsMcpClient["listTools"]): AtsMcpClient {
  return {
    listTools,
    callTool: vi.fn(),
  };
}

describe("retryBootProbe", () => {
  it("succeeds after transient failures", async () => {
    const sleep = vi.fn(async () => undefined);
    let attempts = 0;
    await retryBootProbe(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          throw new Error("not ready");
        }
      },
      { attempts: 5, delayMs: 10, sleep },
    );
    expect(attempts).toBe(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("throws after exhausting attempts", async () => {
    const sleep = vi.fn(async () => undefined);
    await expect(
      retryBootProbe(
        async () => {
          throw new Error("permanent");
        },
        { attempts: 2, delayMs: 10, sleep },
      ),
    ).rejects.toThrow("permanent");
    expect(sleep).toHaveBeenCalledTimes(1);
  });
});

describe("createAtsSelectionMcp", () => {
  it("throws when required tools are missing from tools/list", async () => {
    vi.spyOn(mcpClientModule, "createAtsMcpClient").mockReturnValue(
      mockClient(async () => ["listApplications"]),
    );

    await expect(
      createAtsSelectionMcp({
        mcpUrl: "http://backend:3000/mcp",
        automationBearer: "seed-token-selection-copilot",
        probeDelegatedRecruiterId: PROBE_RECRUITER,
        bootAttempts: 1,
        sleep: async () => undefined,
      }),
    ).rejects.toThrow(/missing tools/);

    vi.restoreAllMocks();
  });

  it("refuses to start when tools/list shows tools beyond the allowlist", async () => {
    vi.spyOn(mcpClientModule, "createAtsMcpClient").mockReturnValue(
      mockClient(async () => [
        "listApplications",
        "getApplication",
        "getJob",
        "submitEvaluation",
        "moveApplicationToStage",
      ]),
    );

    await expect(
      createAtsSelectionMcp({
        mcpUrl: "http://backend:3000/mcp",
        automationBearer: "seed-token-ada-recruiter",
        probeDelegatedRecruiterId: PROBE_RECRUITER,
        bootAttempts: 1,
        sleep: async () => undefined,
      }),
    ).rejects.toThrow(/outside the allowlist: moveApplicationToStage/);

    vi.restoreAllMocks();
  });

  it("returns readers when boot probe sees the full allowlist", async () => {
    vi.spyOn(mcpClientModule, "createAtsMcpClient").mockReturnValue(
      mockClient(async () => [
        "listApplications",
        "getApplication",
        "getJob",
        "submitEvaluation",
      ]),
    );

    const mcp = await createAtsSelectionMcp({
      mcpUrl: "http://backend:3000/mcp",
      automationBearer: "seed-token-selection-copilot",
      probeDelegatedRecruiterId: PROBE_RECRUITER,
      bootAttempts: 1,
      sleep: async () => undefined,
    });

    expect(mcp.readers).toBeDefined();
    vi.restoreAllMocks();
  });
});
