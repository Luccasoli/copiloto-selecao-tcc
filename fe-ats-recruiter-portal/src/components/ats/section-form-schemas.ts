import { z } from "zod";

const requiredText = (label = "Obrigatório") => z.string().trim().min(1, label);

const employmentType = z.enum(["full_time", "part_time", "contract", "intern"], {
  errorMap: () => ({ message: "Obrigatório" }),
});

const seniority = z.enum(["junior", "mid", "senior", "staff", "principal"], {
  errorMap: () => ({ message: "Obrigatório" }),
});

const workMode = z.enum(["onsite", "hybrid", "remote"], {
  errorMap: () => ({ message: "Obrigatório" }),
});

const payPeriod = z.enum(["hourly", "monthly", "yearly"], {
  errorMap: () => ({ message: "Obrigatório" }),
});

export const basicsFormSchema = z.object({
  title: requiredText(),
  department: requiredText(),
  employmentType,
  seniority,
  headcount: z
    .number({ invalid_type_error: "Obrigatório" })
    .int("Deve ser inteiro")
    .min(1, "Mínimo 1"),
});

export const roleDetailsFormSchema = z.object({
  description: requiredText(),
  responsibilities: requiredText(),
  requirements: requiredText(),
  niceToHaves: z.string(),
});

export const locationFormSchema = z
  .object({
    workMode,
    location: z.string(),
    timezone: z.string(),
  })
  .superRefine((values, ctx) => {
    if (
      (values.workMode === "onsite" || values.workMode === "hybrid") &&
      values.location.trim().length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["location"],
        message: "Obrigatório para onsite/hybrid",
      });
    }
  });

export const compensationFormSchema = z.object({
  currency: z
    .string()
    .trim()
    .min(1, "Obrigatório")
    .regex(/^[A-Za-z]{3}$/, "Use 3 letras (ex.: USD)"),
  salaryMin: z
    .string()
    .min(1, "Obrigatório")
    .refine((v) => Number.isFinite(Number(v)), "Número inválido"),
  salaryMax: z
    .string()
    .min(1, "Obrigatório")
    .refine((v) => Number.isFinite(Number(v)), "Número inválido"),
  payPeriod,
  benefitsSummary: z.string(),
});

/** UTC calendar day `YYYY-MM-DD`, same rule as be-ats `openJob` / past_target_hire_date. */
function utcCalendarDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

const targetHireDateField = requiredText()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use uma data válida")
  .refine((value) => value >= utcCalendarDate(), "A data-alvo não pode ser anterior a hoje (UTC)");

export const requisitionFormSchema = z.object({
  businessJustification: requiredText(),
  targetHireDate: targetHireDateField,
  costCenter: requiredText(),
});

export const hiringTeamFormSchema = z.object({
  hiringManagerName: requiredText(),
  backupRecruiterNote: z.string(),
});

/** Template Basics — same as Job Basics without title (catalog `name` is separate). */
export const templateBasicsFormSchema = basicsFormSchema.omit({ title: true });

/** Template Requisition — no targetHireDate in the blueprint UI. */
export const templateRequisitionFormSchema = requisitionFormSchema.omit({
  targetHireDate: true,
});

export const templateHiringTeamFormSchema = z.object({
  backupRecruiterNote: z.string(),
});

export type BasicsFormValues = z.infer<typeof basicsFormSchema>;
export type RoleDetailsFormValues = z.infer<typeof roleDetailsFormSchema>;
export type LocationFormValues = z.infer<typeof locationFormSchema>;
export type CompensationFormValues = z.infer<typeof compensationFormSchema>;
export type RequisitionFormValues = z.infer<typeof requisitionFormSchema>;
export type HiringTeamFormValues = z.infer<typeof hiringTeamFormSchema>;
export type TemplateBasicsFormValues = z.infer<typeof templateBasicsFormSchema>;
export type TemplateRequisitionFormValues = z.infer<typeof templateRequisitionFormSchema>;
export type TemplateHiringTeamFormValues = z.infer<typeof templateHiringTeamFormSchema>;
