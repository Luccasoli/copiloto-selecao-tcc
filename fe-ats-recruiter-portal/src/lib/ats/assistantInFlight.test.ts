import { describe, expect, it } from "vitest";
import { createInFlightGate } from "./assistantInFlight";

describe("createInFlightGate", () => {
  it("allows only one begin until end", () => {
    const gate = createInFlightGate();
    expect(gate.tryBegin()).toBe(true);
    expect(gate.tryBegin()).toBe(false);
    gate.end();
    expect(gate.tryBegin()).toBe(true);
  });
});
