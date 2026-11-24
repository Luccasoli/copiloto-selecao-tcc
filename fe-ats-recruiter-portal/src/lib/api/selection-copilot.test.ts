import { describe, expect, it } from "vitest";

import {
  confirmSelectionInsight,
  discardSelectionInsight,
  fetchSelectionAudit,
  formatSelectionTurnError,
  selectionChatTurn,
  selectionCopilotBaseUrl,
} from "./selection-copilot";

type FetchMock = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

describe("selectionCopilotBaseUrl", () => {
  it("defaults to Compose DNS outside the browser", () => {
    expect(selectionCopilotBaseUrl()).toBe("http://selection-copilot:3002");
  });
});

describe("selectionChatTurn", () => {
  it("POSTs /v1/chat/turn with scoped body and no auth header", async () => {
    const fetchMock: FetchMock = async (url, init) => {
      expect(String(url)).toBe("http://selection-copilot:3002/v1/chat/turn");
      expect(init?.method).toBe("POST");
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBeNull();
      expect(JSON.parse(String(init?.body))).toEqual({
        jobId: "10000000-0000-4000-8000-000000000006",
        applicationId: "20000000-0000-4000-8000-000000000001",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "Qual a etapa atual?",
      });
      return new Response(
        JSON.stringify({
          card: {
            kind: "application_context",
            scope: {
              jobId: "10000000-0000-4000-8000-000000000006",
              applicationId: "20000000-0000-4000-8000-000000000001",
              delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            },
            job: { id: "10000000-0000-4000-8000-000000000006", title: "Open Role" },
            candidate: { id: "c1", name: "Jane Doe", email: "jane@example.com" },
            stage: { id: "s1", name: "Screening" },
            application: { status: "active", version: 1 },
            screening: { answers: [] },
            resume: { snapshot: "Jane — TypeScript" },
            assistantMessage: "Está na etapa Screening.",
          },
          llm: { enabled: true },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const result = await selectionChatTurn(
      {
        jobId: "10000000-0000-4000-8000-000000000006",
        applicationId: "20000000-0000-4000-8000-000000000001",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "Qual a etapa atual?",
      },
      fetchMock,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.card.kind).toBe("application_context");
      expect(result.data.card.assistantMessage).toBe("Está na etapa Screening.");
      expect(result.data.llm.enabled).toBe(true);
    }
  });

  it("POSTs job-scoped body without applicationId and parses application_list", async () => {
    const fetchMock: FetchMock = async (_url, init) => {
      expect(JSON.parse(String(init?.body))).toEqual({
        jobId: "10000000-0000-4000-8000-000000000006",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "Quantos inscritos?",
      });
      return new Response(
        JSON.stringify({
          card: {
            kind: "application_list",
            scope: {
              jobId: "10000000-0000-4000-8000-000000000006",
              delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            },
            job: { id: "10000000-0000-4000-8000-000000000006", title: "Open Role" },
            list: {
              caption: "1 inscrito nesta vaga",
              shown: 1,
              limit: 50,
              hasMore: false,
              rows: [
                {
                  applicationId: "20000000-0000-4000-8000-000000000001",
                  candidateName: "Jane Doe",
                  candidateEmail: "jane@example.com",
                  status: "active",
                  stageName: "Screening",
                  insight: null,
                },
              ],
            },
            assistantMessage: "Há 1 inscrito.",
          },
          llm: { enabled: true },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const result = await selectionChatTurn(
      {
        jobId: "10000000-0000-4000-8000-000000000006",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "Quantos inscritos?",
      },
      fetchMock,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.card.kind).toBe("application_list");
    }
  });

  it("returns invalid_response for malformed 200 body", async () => {
    const fetchMock: FetchMock = async () =>
      new Response(JSON.stringify({ card: { kind: "application_context" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });

    const result = await selectionChatTurn(
      {
        jobId: "10000000-0000-4000-8000-000000000006",
        applicationId: "20000000-0000-4000-8000-000000000001",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "x",
      },
      fetchMock,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("invalid_response");
      expect(result.status).toBe(502);
    }
  });

  it("returns structured error for upstream failure", async () => {
    const fetchMock: FetchMock = async () =>
      new Response(
        JSON.stringify({
          code: "application_not_found",
          detail: "Application not found",
        }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      );

    const result = await selectionChatTurn(
      {
        jobId: "10000000-0000-4000-8000-000000000006",
        applicationId: "20000000-0000-4000-8000-000000000001",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "x",
      },
      fetchMock,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("application_not_found");
      expect(result.status).toBe(404);
    }
  });
});

describe("confirm_question (classificador de intenções)", () => {
  it("envia awaitingConfirmation e lê a pergunta do copiloto", async () => {
    const fetchMock: FetchMock = async (_url, init) => {
      expect(JSON.parse(String(init?.body))).toMatchObject({
        message: "sim",
        awaitingConfirmation: true,
      });
      return new Response(
        JSON.stringify({
          card: {
            kind: "confirm_question",
            insightId: "90000000-0000-4000-8000-000000000001",
            applicationId: "20000000-0000-4000-8000-000000000001",
            assistantMessage: "Responda “sim” para gravar.",
            summary: {
              recommendation: "yes",
              responses: [{ criterionName: "React", score: 4 }],
            },
          },
          llm: { enabled: true },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const result = await selectionChatTurn(
      {
        jobId: "10000000-0000-4000-8000-000000000006",
        applicationId: "20000000-0000-4000-8000-000000000001",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "sim",
        awaitingConfirmation: true,
      },
      fetchMock,
    );

    expect(result).toMatchObject({
      ok: true,
      data: {
        card: {
          kind: "confirm_question",
          assistantMessage: "Responda “sim” para gravar.",
          summary: { recommendation: "yes", responses: [{ criterionName: "React", score: 4 }] },
        },
      },
    });
  });
});

describe("formatSelectionTurnError", () => {
  it("maps known codes to recruiter-facing copy", () => {
    expect(
      formatSelectionTurnError({
        code: "application_scope_required",
        detail: "needs selection",
      }),
    ).toBe(
      "Selecione uma inscrição na lista para perguntas sobre currículo, triagem ou avaliação individual.",
    );
    expect(
      formatSelectionTurnError({
        code: "application_scope_mismatch",
        detail: "scope mismatch",
      }),
    ).toBe("Esta inscrição não pertence a este Job.");
    expect(
      formatSelectionTurnError({
        code: "application_not_found",
        detail: "missing",
      }),
    ).toBe("Inscrição não encontrada.");
    expect(
      formatSelectionTurnError({
        code: "invalid_response",
        detail: "bad payload",
      }),
    ).toBe("Resposta inválida do copiloto de seleção.");
    expect(
      formatSelectionTurnError({
        code: "explain_insight_not_ready",
        detail: "no ready insight",
      }),
    ).toBe("Não há sugestão pronta para explicar. Use Avaliar primeiro.");
    expect(
      formatSelectionTurnError({
        code: "scope_too_broad",
        detail: "too broad",
      }),
    ).toBe("Pedido amplo demais. Pergunte sobre as inscrições desta vaga ou selecione uma pessoa.");
  });
});

describe("confirmSelectionInsight / discardSelectionInsight", () => {
  it("POSTs confirm with edited evaluation payload", async () => {
    const fetchMock: FetchMock = async (url, init) => {
      expect(String(url)).toBe("http://selection-copilot:3002/v1/insights/confirm");
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        insightId: "insight-1",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        recommendation: "yes",
        responses: [
          {
            criterionId: "crit-1",
            score: 4,
            evidence: "Edited",
          },
        ],
      });
      return new Response(
        JSON.stringify({
          applicationId: "20000000-0000-4000-8000-000000000001",
          evaluationId: "80000000-0000-4000-8000-000000000001",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const result = await confirmSelectionInsight(
      {
        insightId: "insight-1",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        recommendation: "yes",
        responses: [{ criterionId: "crit-1", score: 4, evidence: "Edited" }],
      },
      fetchMock,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.evaluationId).toBe("80000000-0000-4000-8000-000000000001");
    }
  });

  it("POSTs discard and parses discarded payload", async () => {
    const fetchMock: FetchMock = async (url, init) => {
      expect(String(url)).toBe("http://selection-copilot:3002/v1/insights/discard");
      expect(JSON.parse(String(init?.body))).toEqual({
        insightId: "insight-1",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      });
      return new Response(
        JSON.stringify({
          applicationId: "20000000-0000-4000-8000-000000000001",
          discarded: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const result = await discardSelectionInsight(
      {
        insightId: "insight-1",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      },
      fetchMock,
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.discarded).toBe(true);
    }
  });
});

describe("audit (ticket 30)", () => {
  const audit = {
    id: "audit-1",
    status: "pronto",
    criteriaVersion: 6,
    redactionVersion: "redact-ptbr-v3",
    blindReused: false,
    comparison: null,
    cost: null,
    latencyMs: 1000,
    createdAt: "2026-10-08T00:00:00.000Z",
    finishedAt: "2026-10-08T00:00:01.000Z",
    failureMessage: null,
  };

  it("parses an audit card from the chat turn", async () => {
    const fetchMock: FetchMock = async () =>
      new Response(
        JSON.stringify({
          card: {
            kind: "audit",
            scope: { jobId: "j", applicationId: "a", delegatedRecruiterId: "r" },
            candidate: { id: "c", name: "Morgan Conflict" },
            stage: { id: "s", name: "Entrevista" },
            audit: { ...audit, status: "auditando" },
            assistantMessage: "Auditoria iniciada.",
          },
          llm: { enabled: true },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    const result = await selectionChatTurn(
      {
        jobId: "j",
        applicationId: "a",
        delegatedRecruiterId: "r",
        message: "Auditar sensibilidade deste perfil",
      },
      fetchMock,
    );
    expect(result.ok && result.data.card.kind).toBe("audit");
  });

  it("GETs /v1/audits/:id and returns the audit, or null when missing", async () => {
    const fetchMock: FetchMock = async (url, init) => {
      expect(init?.method).toBe("GET");
      if (String(url) === "http://selection-copilot:3002/v1/audits/audit-1") {
        return new Response(JSON.stringify({ audit }), { status: 200 });
      }
      return new Response(JSON.stringify({ code: "audit_not_found" }), { status: 404 });
    };
    expect(await fetchSelectionAudit("audit-1", fetchMock)).toEqual(audit);
    expect(await fetchSelectionAudit("missing", fetchMock)).toBeNull();
  });

  it("maps audit_unavailable to recruiter-facing copy", () => {
    expect(formatSelectionTurnError({ code: "audit_unavailable", detail: "x" })).toBe(
      "Auditoria indisponível no momento.",
    );
  });
});
