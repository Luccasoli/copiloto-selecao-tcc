import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const selectionChatTurn = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: { component: React.ComponentType }) => opts,
  useParams: () => ({ jobId: "10000000-0000-4000-8000-000000000006" }),
  Link: ({
    children,
    to,
    params,
  }: {
    children: React.ReactNode;
    to?: string;
    params?: { applicationId?: string; jobId?: string };
  }) => (
    <a
      href={
        params?.applicationId
          ? `${to}/${params.applicationId}`
          : params?.jobId
            ? `${to}/${params.jobId}`
            : to
      }
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/ats/use-ats", () => ({
  useAts: () => ({ actor: { id: "ada", name: "Ada Recruiter" } }),
}));

vi.mock("@/lib/ats/job-hooks", () => ({
  useJobQuery: () => ({
    data: {
      id: "10000000-0000-4000-8000-000000000006",
      title: "Staff Engineer",
      status: "open",
      stages: [
        { id: "s1", name: "Screening" },
        { id: "s2", name: "Interview" },
      ],
    },
  }),
}));

vi.mock("@/lib/ats/application-hooks", () => ({
  useApplicationsQuery: () => ({
    applications: [
      {
        id: "20000000-0000-4000-8000-000000000001",
        candidateName: "Jane Doe",
        candidateEmail: "jane@example.com",
        status: "active",
        currentStageId: "s1",
        currentStageName: "Screening",
      },
      {
        id: "20000000-0000-4000-8000-000000000002",
        candidateName: "John Roe",
        candidateEmail: "john@example.com",
        status: "active",
        currentStageId: "s2",
        currentStageName: "Interview",
      },
    ],
    isLoading: false,
  }),
}));

vi.mock("@/lib/api/selection-copilot", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/selection-copilot")>(
    "@/lib/api/selection-copilot",
  );
  return {
    ...actual,
    selectionChatTurn: (...args: unknown[]) => selectionChatTurn(...args),
  };
});

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

import { ApplicationsPage } from "./jobs.$jobId.applications";

function renderApplicationsPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ApplicationsPage />
    </QueryClientProvider>,
  );
}

async function selectJaneForChat(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Conversar sobre Jane Doe no copiloto" }));
}

describe("/jobs/$jobId/applications kanban + selection chat", () => {
  it("blocks Avaliar and Auditar outside the first stage, with the reason", async () => {
    const user = userEvent.setup();
    renderApplicationsPage();

    await user.click(screen.getByRole("button", { name: "Conversar sobre John Roe no copiloto" }));
    expect(screen.getByTestId("evaluate-chip")).toBeDisabled();
    expect(screen.getByTestId("evaluation-blocked-reason")).toHaveTextContent(
      "O copiloto avalia só inscrições na Screening.",
    );

    await user.click(screen.getByTestId("selection-chat-more"));
    expect(await screen.findByRole("menuitem", { name: "Por que esta sugestão?" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "Conversar sobre Jane Doe no copiloto" }));
    expect(screen.getByTestId("evaluate-chip")).toBeEnabled();
    expect(screen.queryByTestId("evaluation-blocked-reason")).toBeNull();
  });

  beforeEach(() => {
    selectionChatTurn.mockReset();
  });

  it("renders a read-only board by stage with detail links and no insight", () => {
    renderApplicationsPage();

    expect(screen.getByTestId("job-applications-board")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Screening" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Interview" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Jane Doe/i })).toHaveAttribute(
      "href",
      "/applications/$applicationId/20000000-0000-4000-8000-000000000001",
    );
    expect(screen.queryByText(/insight/i)).not.toBeInTheDocument();
  });

  it("selects a card for chat and shows only the answer after a chat turn", async () => {
    selectionChatTurn.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        card: {
          kind: "application_context",
          scope: {
            jobId: "10000000-0000-4000-8000-000000000006",
            applicationId: "20000000-0000-4000-8000-000000000001",
            delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          },
          job: { id: "10000000-0000-4000-8000-000000000006", title: "Staff Engineer" },
          candidate: { id: "c1", name: "Jane Doe", email: "jane@example.com" },
          stage: { id: "s1", name: "Screening" },
          application: { status: "active", version: 1 },
          screening: { answers: [] },
          resume: { snapshot: "Jane — TypeScript" },
          assistantMessage: "Está na etapa Screening.",
        },
        llm: { enabled: true },
      },
    });

    const user = userEvent.setup();
    renderApplicationsPage();

    await selectJaneForChat(user);
    await user.type(
      screen.getByPlaceholderText("Ex.: Qual a etapa atual desta pessoa?"),
      "Qual a etapa?",
    );
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    await waitFor(() => {
      expect(selectionChatTurn).toHaveBeenCalledWith({
        jobId: "10000000-0000-4000-8000-000000000006",
        applicationId: "20000000-0000-4000-8000-000000000001",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "Qual a etapa?",
      });
    });

    expect(await screen.findByText("Está na etapa Screening.")).toBeInTheDocument();
    expect(screen.queryByTestId("selection-chat-empty")).not.toBeInTheDocument();
  });

  it("answers with an error message when the model fails", async () => {
    selectionChatTurn.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        card: {
          kind: "application_context",
          scope: {
            jobId: "10000000-0000-4000-8000-000000000006",
            applicationId: "20000000-0000-4000-8000-000000000001",
            delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          },
          job: { id: "10000000-0000-4000-8000-000000000006", title: "Staff Engineer" },
          candidate: { id: "c1", name: "Jane Doe", email: "jane@example.com" },
          stage: { id: "s1", name: "Screening" },
          application: { status: "active", version: 1 },
          screening: { answers: [] },
          resume: { snapshot: "Jane — TypeScript" },
          assistantMessage: "Narrativa separada do artefato.",
        },
        llm: { enabled: true, warning: { code: "llm_error", detail: "timeout" } },
      },
    });

    const user = userEvent.setup();
    renderApplicationsPage();

    await selectJaneForChat(user);
    await user.type(
      screen.getByPlaceholderText("Ex.: Qual a etapa atual desta pessoa?"),
      "Qual a etapa?",
    );
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText(/Não consegui responder agora/)).toBeInTheDocument();
  });

  it("expands to dialog and collapses via toggle", async () => {
    const user = userEvent.setup();
    renderApplicationsPage();

    expect(screen.getByTestId("selection-chat-shell")).toHaveAttribute("data-mode", "docked");
    expect(screen.getByTestId("selection-chat-empty")).toBeInTheDocument();

    await user.click(screen.getByTestId("selection-chat-expand-toggle"));

    await waitFor(() => {
      expect(screen.getByTestId("selection-chat-shell")).toHaveAttribute("data-mode", "expanded");
    });
    expect(screen.getByTestId("selection-chat-docked-placeholder")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Recolher chat" }));

    await waitFor(() => {
      expect(screen.getByTestId("selection-chat-shell")).toHaveAttribute("data-mode", "docked");
    });
  });

  it("sends a job-scoped turn without selecting a card", async () => {
    selectionChatTurn.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        card: {
          kind: "application_list",
          scope: {
            jobId: "10000000-0000-4000-8000-000000000006",
            delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          },
          job: { id: "10000000-0000-4000-8000-000000000006", title: "Staff Engineer" },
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
          assistantMessage: "Há 1 inscrito ativo.",
        },
        llm: { enabled: true },
      },
    });

    const user = userEvent.setup();
    renderApplicationsPage();

    await user.type(
      screen.getByPlaceholderText("Ex.: Quantos inscritos? Quem está em Entrevista?"),
      "Quantos inscritos?",
    );
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    await waitFor(() => {
      expect(selectionChatTurn).toHaveBeenCalledWith({
        jobId: "10000000-0000-4000-8000-000000000006",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "Quantos inscritos?",
      });
    });

    expect(await screen.findByText("Há 1 inscrito ativo.")).toBeInTheDocument();
    // A resposta já traz o que foi lido; sem resposta do modelo, o chat avisa o erro.

    const answered = (await selectionChatTurn.mock.results[0]!.value) as {
      data: { card: Record<string, unknown> };
    };
    selectionChatTurn.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        card: { ...answered.data.card, assistantMessage: null },
        llm: { enabled: true, warning: { code: "llm_error", detail: "timeout" } },
      },
    });
    await user.type(
      screen.getByPlaceholderText("Ex.: Quantos inscritos? Quem está em Entrevista?"),
      "Quantos inscritos?",
    );
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText(/Não consegui responder agora/)).toBeInTheDocument();
  });

  it("chip always sends a job-scoped turn even with a card selected for chat", async () => {
    selectionChatTurn.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        card: {
          kind: "application_list",
          scope: {
            jobId: "10000000-0000-4000-8000-000000000006",
            delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          },
          job: { id: "10000000-0000-4000-8000-000000000006", title: "Staff Engineer" },
          list: {
            caption: "1 inscrito nesta vaga",
            shown: 1,
            limit: 50,
            hasMore: false,
            rows: [],
          },
          assistantMessage: null,
        },
        llm: { enabled: false },
      },
    });

    const user = userEvent.setup();
    renderApplicationsPage();

    await selectJaneForChat(user);
    // Com uma pessoa selecionada, o atalho da fila fica no menu "Mais".
    await user.click(screen.getByTestId("selection-chat-more"));
    await user.click(await screen.findByRole("menuitem", { name: "Inscritos desta vaga" }));

    await waitFor(() => {
      expect(selectionChatTurn).toHaveBeenCalledWith({
        jobId: "10000000-0000-4000-8000-000000000006",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "Inscritos desta vaga",
      });
    });
  });

  it("sends a job-scoped turn for queue NL even with a card selected for chat", async () => {
    selectionChatTurn.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        card: {
          kind: "application_list",
          scope: {
            jobId: "10000000-0000-4000-8000-000000000006",
            delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          },
          job: { id: "10000000-0000-4000-8000-000000000006", title: "Staff Engineer" },
          list: {
            caption: "2 inscritos nesta vaga",
            shown: 2,
            limit: 50,
            hasMore: false,
            rows: [],
          },
          assistantMessage: "Há 2 inscritos.",
        },
        llm: { enabled: true },
      },
    });

    const user = userEvent.setup();
    renderApplicationsPage();

    await selectJaneForChat(user);
    await user.type(
      screen.getByPlaceholderText("Ex.: Qual a etapa atual desta pessoa?"),
      "Quantos inscritos?",
    );
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    await waitFor(() => {
      expect(selectionChatTurn).toHaveBeenCalledWith({
        jobId: "10000000-0000-4000-8000-000000000006",
        delegatedRecruiterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        message: "Quantos inscritos?",
      });
    });
  });
});
