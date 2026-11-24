import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    params,
  }: {
    children: React.ReactNode;
    to?: string;
    params?: { applicationId?: string };
  }) => <a href={params?.applicationId ? `${to}/${params.applicationId}` : to}>{children}</a>,
}));

import { JobApplicationsBoard } from "./JobApplicationsBoard";
import type { ApplicationCatalogItem, Stage } from "@/lib/ats/types";

const stages: Stage[] = [
  { id: "s1", name: "Screening" },
  { id: "s2", name: "Interview" },
];

function app(
  overrides: Partial<ApplicationCatalogItem> &
    Pick<ApplicationCatalogItem, "id" | "currentStageId">,
): ApplicationCatalogItem {
  return {
    candidateId: "c1",
    jobId: "j1",
    status: "active",
    currentStageName: "Screening",
    candidateName: "Candidate",
    candidateEmail: "c@example.com",
    jobTitle: "Job",
    ...overrides,
  };
}

describe("JobApplicationsBoard", () => {
  it("renders one column per stage in order with empty-state copy", () => {
    render(<JobApplicationsBoard stages={stages} applications={[]} />);

    expect(screen.getByTestId("job-applications-board")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Screening" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Interview" })).toBeInTheDocument();
    expect(screen.getAllByText("Nenhuma inscrição nesta etapa.")).toHaveLength(2);
  });

  it("links each card to the application detail without insight copy", () => {
    const applications = [
      app({
        id: "a1",
        currentStageId: "s1",
        candidateName: "Jane Doe",
        currentStageName: "Screening",
        status: "active",
      }),
    ];

    render(<JobApplicationsBoard stages={stages} applications={applications} />);

    const card = screen.getByTestId("kanban-card-a1");
    const link = screen.getByRole("link", { name: /Jane Doe/i });
    expect(link).toHaveAttribute("href", "/applications/$applicationId/a1");
    expect(card).toHaveTextContent("Ativa");
    // A etapa vem da coluna; o cartão não a repete.
    expect(screen.getByTestId("kanban-column-s1")).toContainElement(card);
    expect(screen.queryByText(/insight/i)).not.toBeInTheDocument();
  });

  it("shows a board-level empty state when the job has no applications", () => {
    render(
      <JobApplicationsBoard
        stages={stages}
        applications={[]}
        emptyJobMessage="Nenhuma Application ainda."
      />,
    );

    expect(screen.getByText("Nenhuma Application ainda.")).toBeInTheDocument();
  });

  it("notifies onSelectForChat without blocking the detail link", async () => {
    const onSelectForChat = vi.fn();
    const user = userEvent.setup();
    render(
      <JobApplicationsBoard
        stages={stages}
        applications={[app({ id: "a1", currentStageId: "s1", candidateName: "Jane Doe" })]}
        selectedApplicationId={null}
        onSelectForChat={onSelectForChat}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Conversar sobre Jane Doe no copiloto" }));
    expect(onSelectForChat).toHaveBeenCalledWith("a1");
  });
});
