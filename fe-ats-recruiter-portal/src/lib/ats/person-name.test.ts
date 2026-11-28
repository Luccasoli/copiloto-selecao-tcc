import { describe, expect, it } from "vitest";
import { personFirstName, personInitials } from "./person-name";

describe("person-name", () => {
  it("builds initials from the first two words with letters", () => {
    expect(personInitials("Aleksandra Wiśniewska-Kowalczyk")).toBe("AW");
    expect(personInitials("Bartholomew Fitzgerald-Montgomery III")).toBe("BF");
    expect(personInitials("Jo")).toBe("J");
    expect(personInitials("李小龙")).toBe("李");
    expect(personInitials("🌻 Ana Souza")).toBe("AS");
    expect(personInitials("  ")).toBe("?");
  });

  it("skips emoji-only words for the short label", () => {
    expect(personFirstName("🌻 Ana Souza")).toBe("Ana");
    expect(personFirstName("Nguyễn Thị Minh Khai")).toBe("Nguyễn");
  });
});
