import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobTemplate, SectionKey, SectionState } from "@/lib/ats/types";
import { TemplateSectionEditor } from "./TemplateSectionEditor";

const updateTemplate = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useBlocker: () => ({ status: "idle", proceed: vi.fn(), reset: vi.fn() }),
}));

vi.mock("@/lib/ats/template-commands", () => ({
  useTemplateCommands: () => ({ updateTemplate }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
  },
}));

function emptySections(): Record<SectionKey, SectionState> {
  const incomplete = (): SectionState => ({ status: "incomplete", missingFields: [] });
  return {
    basics: incomplete(),
    role_details: incomplete(),
    location_work_mode: incomplete(),
    compensation: incomplete(),
    requisition: incomplete(),
    hiring_team: incomplete(),
    candidate_form: incomplete(),
    hiring_process: incomplete(),
    evaluation_rubric: incomplete(),
  };
}

function templateFixture(overrides: Partial<JobTemplate> = {}): JobTemplate {
  return {
    id: "tpl-1",
    name: "Blueprint",
    screeningQuestions: [],
    stages: [{ id: "stage-a", name: "Screen" }],
    criteria: [],
    jobSections: emptySections(),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

async function selectOption(
  user: ReturnType<typeof userEvent.setup>,
  label: RegExp,
  option: string,
) {
  const trigger = screen.getByRole("combobox", { name: label });
  await user.click(trigger);
  await user.click(await screen.findByRole("option", { name: option }));
}

async function clickSave(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Salvar seção" }));
}

describe("TemplateSectionEditor Salvar seção (RTL)", () => {
  beforeEach(() => {
    updateTemplate.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
    updateTemplate.mockResolvedValue(templateFixture());
  });

  describe("basics", () => {
    it("shows FormMessage and does not submit when required fields are blank", async () => {
      const user = userEvent.setup();
      render(
        <TemplateSectionEditor
          template={templateFixture({
            department: undefined,
            employmentType: undefined,
            seniority: undefined,
            headcount: 1,
          })}
          section="basics"
        />,
      );

      await clickSave(user);

      expect(await screen.findAllByText("Obrigatório")).not.toHaveLength(0);
      expect(updateTemplate).not.toHaveBeenCalled();
      expect(toastSuccess).not.toHaveBeenCalled();
    });

    it("fills selects from empty and submits updateTemplate without title", async () => {
      const user = userEvent.setup();
      render(
        <TemplateSectionEditor
          template={templateFixture({
            department: undefined,
            employmentType: undefined,
            seniority: undefined,
            headcount: 1,
          })}
          section="basics"
        />,
      );

      expect(screen.queryByRole("textbox", { name: /Título/i })).not.toBeInTheDocument();

      await user.type(screen.getByRole("textbox", { name: /Departamento/i }), "Platform");
      await selectOption(user, /Tipo de vínculo/i, "Tempo integral");
      await selectOption(user, /Senioridade/i, "Sênior");
      await clickSave(user);

      await waitFor(() => {
        expect(updateTemplate).toHaveBeenCalledWith("tpl-1", {
          department: "Platform",
          employmentType: "full_time",
          seniority: "senior",
          headcount: 1,
        });
      });
      expect(toastSuccess).toHaveBeenCalledWith("Básicos salvo.");
    });

    it("toasts API error and does not show success when updateTemplate rejects", async () => {
      const user = userEvent.setup();
      updateTemplate.mockRejectedValue(new Error("If-Match failed"));
      render(
        <TemplateSectionEditor
          template={templateFixture({
            department: "Physics",
            employmentType: "full_time",
            seniority: "mid",
            headcount: 2,
          })}
          section="basics"
        />,
      );

      await clickSave(user);

      await waitFor(() => {
        expect(toastError).toHaveBeenCalledWith("If-Match failed");
      });
      expect(toastSuccess).not.toHaveBeenCalled();
    });
  });

  describe("role_details", () => {
    it("shows FormMessage when required textareas are blank", async () => {
      const user = userEvent.setup();
      render(<TemplateSectionEditor template={templateFixture()} section="role_details" />);

      await clickSave(user);

      expect(await screen.findAllByText("Obrigatório")).not.toHaveLength(0);
      expect(updateTemplate).not.toHaveBeenCalled();
    });
  });

  describe("requisition", () => {
    it("shows FormMessage when required fields are blank and omits Target Hire Date", async () => {
      const user = userEvent.setup();
      render(<TemplateSectionEditor template={templateFixture()} section="requisition" />);

      expect(screen.queryByLabelText(/Data-alvo de contratação/i)).not.toBeInTheDocument();

      await clickSave(user);

      expect(await screen.findAllByText("Obrigatório")).not.toHaveLength(0);
      expect(updateTemplate).not.toHaveBeenCalled();
    });

    it("submits justification and cost center", async () => {
      const user = userEvent.setup();
      render(
        <TemplateSectionEditor
          template={templateFixture({
            businessJustification: "Growth",
            costCenter: "CC-100",
          })}
          section="requisition"
        />,
      );

      await user.clear(screen.getByRole("textbox", { name: /Centro de custo/i }));
      await user.type(screen.getByRole("textbox", { name: /Centro de custo/i }), "CC-200");
      await clickSave(user);

      await waitFor(() => {
        expect(updateTemplate).toHaveBeenCalledWith("tpl-1", {
          businessJustification: "Growth",
          costCenter: "CC-200",
        });
      });
      expect(toastSuccess).toHaveBeenCalledWith("Requisição salvo.");
    });
  });

  describe("hiring_team", () => {
    it("submits backup note without requiring Hiring Manager", async () => {
      const user = userEvent.setup();
      render(
        <TemplateSectionEditor
          template={templateFixture({ backupRecruiterNote: "" })}
          section="hiring_team"
        />,
      );

      expect(screen.queryByLabelText(/Gestor de contratação/i)).not.toBeInTheDocument();

      await user.type(
        screen.getByRole("textbox", { name: /Recrutador de backup/i }),
        "Ben covers Fridays",
      );
      await clickSave(user);

      await waitFor(() => {
        expect(updateTemplate).toHaveBeenCalledWith("tpl-1", {
          backupRecruiterNote: "Ben covers Fridays",
        });
      });
      expect(toastSuccess).toHaveBeenCalledWith("Time de contratação salvo.");
    });
  });
});
