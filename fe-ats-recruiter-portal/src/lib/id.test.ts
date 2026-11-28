import { describe, expect, it } from "vitest";
import { newClientUuid } from "./id";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("newClientUuid", () => {
  it("returns an RFC-like UUID when randomUUID is available", () => {
    expect(newClientUuid()).toMatch(UUID_RE);
  });

  it("falls back when randomUUID is missing (non-secure context)", () => {
    const desc = Object.getOwnPropertyDescriptor(globalThis.crypto, "randomUUID");
    Object.defineProperty(globalThis.crypto, "randomUUID", {
      configurable: true,
      value: undefined,
    });
    try {
      expect(newClientUuid()).toMatch(UUID_RE);
    } finally {
      if (desc) Object.defineProperty(globalThis.crypto, "randomUUID", desc);
    }
  });
});
