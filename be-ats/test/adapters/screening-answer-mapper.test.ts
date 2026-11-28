import { describe, expect, it } from "vitest";

import { mapScreeningAnswers } from "../../src/adapters/postgres/screening-answer-mapper.js";

describe("mapScreeningAnswers", () => {
  it("maps snapshot-shaped answers", () => {
    expect(
      mapScreeningAnswers([
        {
          questionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          prompt: "Why this role?",
          text: "Growth",
        },
        {
          questionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          prompt: "Authorized?",
          optionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          optionLabel: "Yes",
        },
      ]),
    ).toEqual([
      {
        questionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        prompt: "Why this role?",
        text: "Growth",
      },
      {
        questionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        prompt: "Authorized?",
        optionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        optionLabel: "Yes",
      },
    ]);
  });

  it("reads pre-snapshot rows with unavailable prompt/label placeholders", () => {
    expect(
      mapScreeningAnswers([
        {
          questionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          text: "Growth",
        },
        {
          questionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          optionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        },
      ]),
    ).toEqual([
      {
        questionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        prompt: "(prompt unavailable)",
        text: "Growth",
      },
      {
        questionId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        prompt: "(prompt unavailable)",
        optionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        optionLabel: "(label unavailable)",
      },
    ]);
  });
});
