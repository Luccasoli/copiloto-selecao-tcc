import { describe, expect, it } from "vitest";
import {
  basicsFormSchema,
  compensationFormSchema,
  hiringTeamFormSchema,
  locationFormSchema,
  requisitionFormSchema,
  roleDetailsFormSchema,
  templateBasicsFormSchema,
  templateRequisitionFormSchema,
} from "./section-form-schemas";

describe("section form schemas (Salvar seção)", () => {
  it("basics accepts a complete section", () => {
    const parsed = basicsFormSchema.safeParse({
      title: "Engineer",
      department: "Eng",
      employmentType: "full_time",
      seniority: "mid",
      headcount: 2,
    });
    expect(parsed.success).toBe(true);
  });

  it("basics rejects blank required fields", () => {
    const parsed = basicsFormSchema.safeParse({
      title: "  ",
      department: "",
      employmentType: "full_time",
      seniority: "mid",
      headcount: 1,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const paths = parsed.error.issues.map((i) => i.path.join("."));
      expect(paths).toEqual(expect.arrayContaining(["title", "department"]));
    }
  });

  it("basics rejects headcount below 1", () => {
    const parsed = basicsFormSchema.safeParse({
      title: "Engineer",
      department: "Eng",
      employmentType: "full_time",
      seniority: "mid",
      headcount: 0,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path[0] === "headcount")).toBe(true);
    }
  });

  it("template basics rejects empty required fields without requiring title", () => {
    const parsed = templateBasicsFormSchema.safeParse({
      department: "",
      employmentType: "",
      seniority: "",
      headcount: 1,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const paths = parsed.error.issues.map((i) => i.path.join("."));
      expect(paths).toEqual(expect.arrayContaining(["department", "employmentType", "seniority"]));
      expect(paths).not.toContain("title");
    }
  });

  it("template basics accepts a complete section without title", () => {
    const parsed = templateBasicsFormSchema.safeParse({
      department: "Eng",
      employmentType: "full_time",
      seniority: "staff",
      headcount: 1,
    });
    expect(parsed.success).toBe(true);
  });

  it("role_details accepts optional empty niceToHaves", () => {
    const parsed = roleDetailsFormSchema.safeParse({
      description: "Desc",
      responsibilities: "Resp",
      requirements: "Req",
      niceToHaves: "",
    });
    expect(parsed.success).toBe(true);
  });

  it("location requires location for onsite and hybrid, not remote", () => {
    expect(
      locationFormSchema.safeParse({
        workMode: "remote",
        location: "",
        timezone: "",
      }).success,
    ).toBe(true);

    const onsite = locationFormSchema.safeParse({
      workMode: "onsite",
      location: "  ",
      timezone: "",
    });
    expect(onsite.success).toBe(false);
    if (!onsite.success) {
      expect(onsite.error.issues[0]?.path).toEqual(["location"]);
      expect(onsite.error.issues[0]?.message).toBe("Obrigatório para onsite/hybrid");
    }

    expect(
      locationFormSchema.safeParse({
        workMode: "hybrid",
        location: "SP",
        timezone: "America/Sao_Paulo",
      }).success,
    ).toBe(true);
  });

  it("compensation requires 3-letter currency and numeric salary bounds", () => {
    expect(
      compensationFormSchema.safeParse({
        currency: "USD",
        salaryMin: "100",
        salaryMax: "200",
        payPeriod: "yearly",
        benefitsSummary: "",
      }).success,
    ).toBe(true);

    const bad = compensationFormSchema.safeParse({
      currency: "US",
      salaryMin: "abc",
      salaryMax: "200",
      payPeriod: "yearly",
      benefitsSummary: "",
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      const paths = bad.error.issues.map((i) => i.path.join("."));
      expect(paths).toEqual(expect.arrayContaining(["currency", "salaryMin"]));
    }
  });

  it("requisition rejects blank required fields", () => {
    const parsed = requisitionFormSchema.safeParse({
      businessJustification: "",
      targetHireDate: "2099-08-01",
      costCenter: "CC-1",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path[0] === "businessJustification")).toBe(true);
    }
  });

  it("requisition rejects targetHireDate before today (UTC)", () => {
    const parsed = requisitionFormSchema.safeParse({
      businessJustification: "Growth",
      targetHireDate: "2020-01-01",
      costCenter: "CC-1",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const issue = parsed.error.issues.find((i) => i.path[0] === "targetHireDate");
      expect(issue?.message).toBe("A data-alvo não pode ser anterior a hoje (UTC)");
    }
  });

  it("requisition accepts targetHireDate on or after today (UTC)", () => {
    const todayUtc = new Date().toISOString().slice(0, 10);
    expect(
      requisitionFormSchema.safeParse({
        businessJustification: "Growth",
        targetHireDate: todayUtc,
        costCenter: "CC-1",
      }).success,
    ).toBe(true);
  });

  it("template requisition requires BJ and cost center without targetHireDate", () => {
    expect(
      templateRequisitionFormSchema.safeParse({
        businessJustification: "Growth",
        costCenter: "CC-1",
      }).success,
    ).toBe(true);

    const bad = templateRequisitionFormSchema.safeParse({
      businessJustification: "",
      costCenter: "",
    });
    expect(bad.success).toBe(false);
    if (!bad.success) {
      const paths = bad.error.issues.map((i) => i.path.join("."));
      expect(paths).toEqual(expect.arrayContaining(["businessJustification", "costCenter"]));
      expect(paths).not.toContain("targetHireDate");
    }
  });

  it("hiring_team requires hiring manager name; note may be empty", () => {
    expect(
      hiringTeamFormSchema.safeParse({
        hiringManagerName: "Ada",
        backupRecruiterNote: "",
      }).success,
    ).toBe(true);

    expect(
      hiringTeamFormSchema.safeParse({
        hiringManagerName: "  ",
        backupRecruiterNote: "note",
      }).success,
    ).toBe(false);
  });
});
