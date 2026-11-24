import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createMemoryAtsHarness } from "../../src/adapters/memory/harness.js";

describe("Actor token authentication [ATS-HTTP-009]", () => {
  it("resolves a valid token to the active Actor without exposing the stored hash", async () => {
    const harness = createMemoryAtsHarness();
    const token = `token-${randomUUID()}`;
    const actor = await harness.provisionActor({
      type: "recruiter",
      displayName: "Ada Recruiter",
      active: true,
      token,
    });

    const authenticated = await harness.authenticate(token);

    expect(authenticated).toEqual(actor);
    expect(JSON.stringify(authenticated)).not.toMatch(/[a-f0-9]{64}/);
  });

  it.each([
    {
      label: "unknown token",
      setup: async () => {
        const harness = createMemoryAtsHarness();
        await harness.provisionActor({
          type: "recruiter",
          displayName: "Ada Recruiter",
          active: true,
          token: `token-${randomUUID()}`,
        });
        return { harness, token: `token-${randomUUID()}` };
      },
    },
    {
      label: "inactive Actor",
      setup: async () => {
        const harness = createMemoryAtsHarness();
        const token = `token-${randomUUID()}`;
        await harness.provisionActor({
          type: "recruiter",
          displayName: "Ada Recruiter",
          active: false,
          token,
        });
        return { harness, token };
      },
    },
  ])("returns null for $label without distinguishing the failure", async ({
    setup,
  }) => {
    const { harness, token } = await setup();

    await expect(harness.authenticate(token)).resolves.toBeNull();
  });
});
