import { describe, expect, it } from "vitest";

import { AtsReaderError } from "../src/ats-reader-error.js";
import { createAtsMcpClient } from "../src/ats-mcp-client.js";
import { createAtsSelectionReaders } from "../src/ats-readers.js";
import { recordingMcpFetch, toolsCall } from "./support/recording-mcp-fetch.js";

const PROBE_RECRUITER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("AtsSelectionReaders", () => {
  it("calls listApplications via MCP with automation Bearer and delegate", async () => {
    const { calls, fetchImpl } = recordingMcpFetch({
      toolNames: ["listApplications", "getApplication", "getJob", "submitEvaluation"],
      onToolsCall: ({ name }) => {
        if (name === "listApplications") {
          return {
            outcome: "succeeded",
            value: {
              data: [{ id: "app-1", jobId: "job-1", status: "active" }],
              nextCursor: null,
            },
          };
        }
        return { outcome: "rejected", code: "unexpected_tool" };
      },
    });
    const client = createAtsMcpClient({
      mcpUrl: "http://backend:3000/mcp",
      automationBearer: "seed-token-selection-copilot",
      fetch: fetchImpl,
    });
    const readers = createAtsSelectionReaders({ client });

    const page = await readers.listApplications({
      jobId: "job-1",
      delegatedRecruiterId: PROBE_RECRUITER,
    });

    expect(page.data).toHaveLength(1);
    expect(page.hasMore).toBe(false);
    const call = toolsCall(calls);
    expect(call?.headers.authorization).toBe(
      "Bearer seed-token-selection-copilot",
    );
    expect(call?.headers["delegated-recruiter-id"]).toBe(PROBE_RECRUITER);
    expect(
      (call?.rpc.params as { name?: string; arguments?: { jobId?: string } })
        ?.name,
    ).toBe("listApplications");
    expect(
      (call?.rpc.params as { arguments?: { jobId?: string } })?.arguments
        ?.jobId,
    ).toBe("job-1");
  });

  it("throws AtsReaderError with rejection code on MCP failure", async () => {
    const { fetchImpl } = recordingMcpFetch({
      toolNames: ["getJob"],
      onToolsCall: () => ({
        outcome: "rejected",
        code: "job_not_found",
      }),
    });
    const client = createAtsMcpClient({
      mcpUrl: "http://backend:3000/mcp",
      automationBearer: "seed-token-selection-copilot",
      fetch: fetchImpl,
    });
    const readers = createAtsSelectionReaders({ client });

    await expect(
      readers.getJob({
        jobId: "missing",
        delegatedRecruiterId: PROBE_RECRUITER,
      }),
    ).rejects.toMatchObject({
      name: "AtsReaderError",
      operation: "getJob",
      code: "job_not_found",
    } satisfies Partial<AtsReaderError>);
  });
});
