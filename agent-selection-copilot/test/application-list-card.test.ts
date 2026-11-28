import { describe, expect, it } from "vitest";

import {
  buildApplicationListCard,
  buildListCaption,
  serializeJobQueueContextForLlm,
  statusForLlm,
  restoreQueueLabels,
} from "../src/application-list-card.js";
import {
  FIXTURE_JOB_ID,
  FIXTURE_RECRUITER_ID,
} from "./fixtures/application-detail.js";
import { fixtureApplicationListItem } from "./fixtures/application-list.js";

describe("buildApplicationListCard", () => {
  it("maps MCP list rows into a read-only application_list card", () => {
    const card = buildApplicationListCard({
      job: {
        id: FIXTURE_JOB_ID,
        title: "Senior Backend Engineer (Platform)",
        status: "open",
        version: 2,
        hiringProcess: { stages: [] },
      },
      applications: [
        fixtureApplicationListItem(),
        fixtureApplicationListItem({
          id: "20000000-0000-4000-8000-000000000002",
          candidateName: "John Smith",
          candidateEmail: "john@example.com",
          currentStageName: "Interview",
          status: "active",
        }),
      ],
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      limit: 50,
      hasMore: true,
    });

    expect(card.kind).toBe("application_list");
    expect(card.scope).toEqual({
      jobId: FIXTURE_JOB_ID,
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
    });
    expect(card.list).toMatchObject({
      caption: "Mostrando 2 inscritos (há mais na fila)",
      shown: 2,
      limit: 50,
      hasMore: true,
    });
    expect(card.list.rows).toEqual([
      {
        applicationId: "20000000-0000-4000-8000-000000000001",
        candidateName: "Jane Doe",
        candidateEmail: "jane@example.com",
        status: "active",
        stageName: "Screening",
        insight: null,
        insightRationale: null,
      },
      {
        applicationId: "20000000-0000-4000-8000-000000000002",
        candidateName: "John Smith",
        candidateEmail: "john@example.com",
        status: "active",
        stageName: "Interview",
        insight: null,
        insightRationale: null,
      },
    ]);
    expect(card.assistantMessage).toBeNull();
  });

  it("fills insight column from optional labels by applicationId", () => {
    const card = buildApplicationListCard({
      job: {
        id: FIXTURE_JOB_ID,
        title: "Senior Backend Engineer (Platform)",
        status: "open",
        version: 2,
        hiringProcess: { stages: [] },
      },
      applications: [fixtureApplicationListItem()],
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      limit: 50,
      hasMore: false,
      insightByApplicationId: new Map([
        [
          "20000000-0000-4000-8000-000000000001",
          { label: "Sim", rationale: "Alinhamento técnico." },
        ],
      ]),
    });

    expect(card.list.rows[0]?.insight).toBe("Sim");
    expect(card.list.rows[0]?.insightRationale).toBe("Alinhamento técnico.");
  });
});

describe("buildListCaption", () => {
  it("describes truncated lists", () => {
    expect(buildListCaption(50, true)).toBe("Mostrando 50 inscritos (há mais na fila)");
    expect(buildListCaption(1, true)).toBe("Mostrando 1 inscrito (há mais na fila)");
  });

  it("describes a single applicant", () => {
    expect(buildListCaption(1, false)).toBe("1 inscrito nesta vaga");
  });
});

describe("serializeJobQueueContextForLlm", () => {
  it("includes only queue metadata for the LLM (no resumes or screening)", () => {
    const card = buildApplicationListCard({
      job: {
        id: FIXTURE_JOB_ID,
        title: "Senior Backend Engineer (Platform)",
        status: "open",
        version: 2,
        hiringProcess: { stages: [] },
      },
      applications: [fixtureApplicationListItem()],
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      limit: 50,
      hasMore: false,
    });

    const serialized = serializeJobQueueContextForLlm(card);
    const parsed = JSON.parse(serialized) as {
      applications: Array<Record<string, unknown>>;
    };

    expect(parsed.applications[0]).toEqual({
      candidate: "Pessoa 1",
      status: "ativa",
      stageName: "Screening",
      insight: null,
    });
    expect(serialized).not.toContain("Jane Doe");
    expect(serialized).not.toContain("20000000-0000-4000-8000-000000000001");
    expect(serialized).not.toContain("jane@example.com");
    expect(serialized).not.toContain("resume");
    expect(serialized).not.toContain("screening");
  });

  it("sends the status in pt-BR and keeps unknown codes as they are", () => {
    expect(statusForLlm("hired")).toBe("contratada");
    expect(statusForLlm("rejected")).toBe("reprovada");
    expect(statusForLlm("withdrawn")).toBe("desistiu");
    expect(statusForLlm("on_hold")).toBe("on_hold");
  });
});

describe("restoreQueueLabels", () => {
  it("maps the labels the model saw back to the names shown to the recruiter", () => {
    const card = buildApplicationListCard({
      job: {
        id: FIXTURE_JOB_ID,
        title: "Senior Backend Engineer (Platform)",
        status: "open",
        version: 2,
        hiringProcess: { stages: [] },
      },
      applications: [
        fixtureApplicationListItem(),
        fixtureApplicationListItem({
          id: "20000000-0000-4000-8000-000000000002",
          candidateName: "John Roe",
          candidateEmail: "john@example.com",
        }),
      ],
      delegatedRecruiterId: FIXTURE_RECRUITER_ID,
      limit: 50,
      hasMore: false,
    });

    expect(restoreQueueLabels("Pessoa 2 está à frente de Pessoa 1; Pessoa 9 não existe.", card)).toBe(
      "John Roe está à frente de Jane Doe; Pessoa 9 não existe.",
    );
  });
});
