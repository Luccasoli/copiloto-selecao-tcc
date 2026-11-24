import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job, SectionKey, SectionState } from "@/lib/ats/types";
import { SectionEditor } from "./SectionEditor";

const updateJob = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useBlocker: () => ({ status: "idle", proceed: vi.fn(), reset: vi.fn() }),
}));

vi.mock("@/lib/ats/job-commands", () => ({
  useJobCommands: () => ({ updateJob }),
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

function jobFixture(overrides: Partial<Job> = {}): Job {
  return {
    id: "job-1",
    title: "Engineer",
    status: "draft",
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

describe("SectionEditor Salvar seção (RTL)", () => {
  beforeEach(() => {
    updateJob.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
    updateJob.mockResolvedValue(jobFixture());
  });

  describe("basics", () => {
    it("shows FormMessage and does not submit when required fields are blank", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({
            title: "",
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
      expect(updateJob).not.toHaveBeenCalled();
      expect(toastSuccess).not.toHaveBeenCalled();
    });

    it("fills selects from empty and submits updateJob", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({
            title: "",
            department: undefined,
            employmentType: undefined,
            seniority: undefined,
            headcount: 1,
          })}
          section="basics"
        />,
      );

      await user.type(screen.getByRole("textbox", { name: /Título/i }), "Staff Engineer");
      await user.type(screen.getByRole("textbox", { name: /Departamento/i }), "Platform");
      await selectOption(user, /Tipo de vínculo/i, "Tempo integral");
      await selectOption(user, /Senioridade/i, "Sênior");
      await clickSave(user);

      await waitFor(() => {
        expect(updateJob).toHaveBeenCalledWith("job-1", {
          title: "Staff Engineer",
          department: "Platform",
          employmentType: "full_time",
          seniority: "senior",
          headcount: 1,
        });
      });
      expect(toastSuccess).toHaveBeenCalledWith("Básicos salvo.");
    });

    it("toasts API error and does not show success when updateJob rejects", async () => {
      const user = userEvent.setup();
      updateJob.mockRejectedValue(new Error("If-Match failed"));
      render(
        <SectionEditor
          job={jobFixture({
            title: "Engineer",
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
      render(<SectionEditor job={jobFixture()} section="role_details" />);

      await clickSave(user);

      expect(await screen.findAllByText("Obrigatório")).not.toHaveLength(0);
      expect(updateJob).not.toHaveBeenCalled();
    });

    it("submits description fields via updateJob", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({
            description: "D",
            responsibilities: "R",
            requirements: "Q",
            niceToHaves: "N",
          })}
          section="role_details"
        />,
      );

      await user.clear(screen.getByRole("textbox", { name: /Descrição/i }));
      await user.type(screen.getByRole("textbox", { name: /Descrição/i }), "Build products");
      await user.clear(screen.getByRole("textbox", { name: /Diferenciais/i }));
      await clickSave(user);

      await waitFor(() => {
        expect(updateJob).toHaveBeenCalledWith("job-1", {
          description: "Build products",
          responsibilities: "R",
          requirements: "Q",
          niceToHaves: "",
        });
      });
      expect(toastSuccess).toHaveBeenCalledWith("Detalhes da função salvo.");
    });
  });

  describe("location_work_mode", () => {
    it("requires Location for onsite and submits after it is filled", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({ workMode: "onsite", location: undefined, timezone: undefined })}
          section="location_work_mode"
        />,
      );

      await clickSave(user);

      expect(await screen.findByText("Obrigatório para presencial/híbrido")).toBeInTheDocument();
      expect(updateJob).not.toHaveBeenCalled();

      await user.type(screen.getByRole("textbox", { name: /Local/i }), "São Paulo");
      await clickSave(user);

      await waitFor(() => {
        expect(updateJob).toHaveBeenCalledWith("job-1", {
          workMode: "onsite",
          location: "São Paulo",
          timezone: "",
        });
      });
      expect(toastSuccess).toHaveBeenCalledWith("Local e modo de trabalho salvo.");
    });

    it("allows remote without Location", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({ workMode: "remote", location: undefined, timezone: "UTC" })}
          section="location_work_mode"
        />,
      );

      await clickSave(user);

      await waitFor(() => {
        expect(updateJob).toHaveBeenCalledWith("job-1", {
          workMode: "remote",
          location: "",
          timezone: "UTC",
        });
      });
    });

    it("can change Work Mode via Select before submit", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({ workMode: "remote", location: undefined })}
          section="location_work_mode"
        />,
      );

      await selectOption(user, /Modo de trabalho/i, "Híbrido");
      await user.type(screen.getByRole("textbox", { name: /Local/i }), "Remote HQ");
      await clickSave(user);

      await waitFor(() => {
        expect(updateJob).toHaveBeenCalledWith("job-1", {
          workMode: "hybrid",
          location: "Remote HQ",
          timezone: "",
        });
      });
    });
  });

  describe("compensation", () => {
    it("shows FormMessage when salary and pay period are missing", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({
            currency: "USD",
            salaryMin: undefined,
            salaryMax: undefined,
            payPeriod: undefined,
          })}
          section="compensation"
        />,
      );

      await clickSave(user);

      expect(await screen.findAllByText("Obrigatório")).not.toHaveLength(0);
      expect(updateJob).not.toHaveBeenCalled();
    });

    it("rejects invalid currency length and submits a complete section", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({
            currency: "USD",
            salaryMin: 10,
            salaryMax: 20,
            payPeriod: "yearly",
            benefitsSummary: "Health",
          })}
          section="compensation"
        />,
      );

      const currency = screen.getByRole("textbox", { name: /Moeda/i });
      await user.clear(currency);
      await user.type(currency, "US");
      await clickSave(user);

      expect(await screen.findByText("Use 3 letras (ex.: USD)")).toBeInTheDocument();
      expect(updateJob).not.toHaveBeenCalled();

      await user.clear(currency);
      await user.type(currency, "BRL");
      await user.clear(screen.getByRole("spinbutton", { name: /Salário mín/i }));
      await user.type(screen.getByRole("spinbutton", { name: /Salário mín/i }), "8000");
      await user.clear(screen.getByRole("spinbutton", { name: /Salário máx/i }));
      await user.type(screen.getByRole("spinbutton", { name: /Salário máx/i }), "12000");
      await selectOption(user, /Período de pagamento/i, "Mensal");
      await clickSave(user);

      await waitFor(() => {
        expect(updateJob).toHaveBeenCalledWith("job-1", {
          currency: "BRL",
          salaryMin: 8000,
          salaryMax: 12000,
          payPeriod: "monthly",
          benefitsSummary: "Health",
        });
      });
      expect(toastSuccess).toHaveBeenCalledWith("Remuneração salvo.");
    });
  });

  describe("requisition", () => {
    it("shows FormMessage when required fields are blank", async () => {
      const user = userEvent.setup();
      render(<SectionEditor job={jobFixture()} section="requisition" />);

      await clickSave(user);

      expect(await screen.findAllByText("Obrigatório")).not.toHaveLength(0);
      expect(updateJob).not.toHaveBeenCalled();
    });

    it("submits justification, hire date, and cost center", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({
            businessJustification: "Growth",
            targetHireDate: "2099-09-01",
            costCenter: "CC-100",
          })}
          section="requisition"
        />,
      );

      await user.clear(screen.getByRole("textbox", { name: /Centro de custo/i }));
      await user.type(screen.getByRole("textbox", { name: /Centro de custo/i }), "CC-200");
      await clickSave(user);

      await waitFor(() => {
        expect(updateJob).toHaveBeenCalledWith("job-1", {
          businessJustification: "Growth",
          targetHireDate: "2099-09-01",
          costCenter: "CC-200",
        });
      });
      expect(toastSuccess).toHaveBeenCalledWith("Requisição salvo.");
    });

    it("shows FormMessage and does not submit when targetHireDate is in the past", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({
            businessJustification: "Growth",
            targetHireDate: "2099-09-01",
            costCenter: "CC-100",
          })}
          section="requisition"
        />,
      );

      const dateInput = screen.getByLabelText(/Data-alvo de contratação/i);
      await user.clear(dateInput);
      await user.type(dateInput, "2020-01-01");
      await clickSave(user);

      expect(
        await screen.findByText("A data-alvo não pode ser anterior a hoje (UTC)"),
      ).toBeInTheDocument();
      expect(updateJob).not.toHaveBeenCalled();
    });
  });

  describe("hiring_team", () => {
    it("shows FormMessage when hiring manager name is blank", async () => {
      const user = userEvent.setup();
      render(<SectionEditor job={jobFixture()} section="hiring_team" />);

      await clickSave(user);

      expect(await screen.findByText("Obrigatório")).toBeInTheDocument();
      expect(updateJob).not.toHaveBeenCalled();
    });

    it("submits manager name and trims backup note", async () => {
      const user = userEvent.setup();
      render(
        <SectionEditor
          job={jobFixture({ hiringManagerName: "Ada", backupRecruiterNote: "" })}
          section="hiring_team"
        />,
      );

      await user.type(
        screen.getByRole("textbox", { name: /Recrutador de backup/i }),
        "  Ben covers Fridays  ",
      );
      await clickSave(user);

      await waitFor(() => {
        expect(updateJob).toHaveBeenCalledWith("job-1", {
          hiringManagerName: "Ada",
          backupRecruiterNote: "Ben covers Fridays",
        });
      });
      expect(toastSuccess).toHaveBeenCalledWith("Time de contratação salvo.");
    });
  });
});
