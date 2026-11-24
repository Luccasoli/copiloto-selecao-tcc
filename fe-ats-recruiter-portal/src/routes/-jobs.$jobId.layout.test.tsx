import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const useMatch = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: { component: React.ComponentType }) => opts,
  useParams: () => ({ jobId: "job-1" }),
  useNavigate: () => vi.fn(),
  useMatch: (...args: unknown[]) => useMatch(...args),
  Outlet: () => <div data-testid="job-outlet">outlet</div>,
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}));

vi.mock("@/lib/ats/job-hooks", () => ({
  useJobQuery: () => ({
    data: {
      id: "job-1",
      title: "Staff Engineer",
      status: "open",
      jobSections: {
        basics: { status: "complete", missingFields: [] },
        role_details: { status: "complete", missingFields: [] },
        location_work_mode: { status: "complete", missingFields: [] },
        compensation: { status: "complete", missingFields: [] },
        requisition: { status: "complete", missingFields: [] },
        hiring_team: { status: "complete", missingFields: [] },
        candidate_form: { status: "complete", missingFields: [] },
        hiring_process: { status: "complete", missingFields: [] },
        evaluation_rubric: { status: "complete", missingFields: [] },
      },
      stages: [],
    },
  }),
}));

vi.mock("@/lib/ats/application-hooks", () => ({
  useApplicationsQuery: () => ({ applications: [] }),
}));

vi.mock("@/lib/ats/job-commands", () => ({
  useJobCommands: () => ({
    openJob: vi.fn(),
    closeJob: vi.fn(),
    reopenJob: vi.fn(),
  }),
}));

vi.mock("@/lib/ats/template-commands", () => ({
  useTemplateCommands: () => ({
    createJobTemplateFromJob: vi.fn(),
    duplicateJob: vi.fn(),
  }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { JobDetailLayout } from "./jobs.$jobId";

describe("JobDetailLayout applications exclusive page", () => {
  it("uses minimal chrome without section nav or editor actions on applications", () => {
    useMatch.mockReturnValue({});
    render(<JobDetailLayout />);

    expect(screen.getByTestId("job-applications-chrome")).toBeInTheDocument();
    expect(screen.queryByTestId("job-section-nav")).not.toBeInTheDocument();
    expect(screen.queryByText("Duplicar vaga")).not.toBeInTheDocument();
    expect(screen.queryByText("Salvar como Template")).not.toBeInTheDocument();
    expect(screen.getByTestId("job-outlet")).toBeInTheDocument();
  });

  it("shows section nav on editor routes", () => {
    useMatch.mockReturnValue(undefined);
    render(<JobDetailLayout />);

    expect(screen.getByTestId("job-section-nav")).toBeInTheDocument();
    expect(screen.getByText("Duplicar vaga")).toBeInTheDocument();
  });
});
