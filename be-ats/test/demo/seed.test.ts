import { describe, expect, it } from "vitest";

import { seedDatabase } from "../../src/adapters/postgres/seed.js";
import {
  SEED_AUTOMATION,
  SEED_JOB_CREATION_COPILOT,
  SEED_OPEN_JOB_ID,
  SEED_PORTAL,
  SEED_RECRUITER_ADA,
  SEED_SELECTION_COPILOT,
} from "../../src/demo/seed-constants.js";
import { createIsolatedPostgres } from "../support/isolated-postgres.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe("deterministic synthetic seed [ATS-DEMO-001][ATS-PRV-001]", () => {
  const run = testDatabaseUrl === undefined ? it.skip : it;

  run("covers actors, statuses, histories, and searchable audit", async () => {
    if (testDatabaseUrl === undefined) {
      throw new Error("TEST_DATABASE_URL is required");
    }

    const isolated = await createIsolatedPostgres(testDatabaseUrl);
    try {
      const summary = await seedDatabase(isolated.database);

      expect(summary.recruiterAdaId).toBe(SEED_RECRUITER_ADA.id);
      expect(summary.automationId).toBe(SEED_AUTOMATION.id);
      expect(summary.portalId).toBe(SEED_PORTAL.id);
      expect(summary.jobCreationCopilotId).toBe(SEED_JOB_CREATION_COPILOT.id);
      expect(summary.selectionCopilotId).toBe(SEED_SELECTION_COPILOT.id);
      expect(summary.jobCreationCopilotId).not.toBe(summary.automationId);
      expect(summary.selectionCopilotId).not.toBe(summary.jobCreationCopilotId);
      expect(summary.jobCreationCopilotId).not.toBe(summary.portalId);
      expect(summary.openJobId).toBe(SEED_OPEN_JOB_ID);
      expect(summary.auditEntryCount).toBeGreaterThan(10);

      const copilotoOps = await isolated.database
        .selectFrom("automation_allowed_operations")
        .select("operation_name")
        .where("actor_id", "=", SEED_JOB_CREATION_COPILOT.id)
        .execute();
      expect(copilotoOps.map((row) => row.operation_name).sort()).toEqual(
        [...SEED_JOB_CREATION_COPILOT.allowedOperations].sort(),
      );
      expect(
        copilotoOps.some((row) => row.operation_name === "closeJob"),
      ).toBe(false);

      const selectionOps = await isolated.database
        .selectFrom("automation_allowed_operations")
        .select("operation_name")
        .where("actor_id", "=", SEED_SELECTION_COPILOT.id)
        .execute();
      expect(selectionOps.map((row) => row.operation_name).sort()).toEqual(
        [...SEED_SELECTION_COPILOT.allowedOperations].sort(),
      );
      expect(
        selectionOps.some((row) => row.operation_name === "createJob"),
      ).toBe(false);

      const jobs = await isolated.database
        .selectFrom("jobs")
        .select(["id", "status"])
        .execute();
      const statuses = new Set(jobs.map((job) => job.status));
      expect(statuses).toEqual(new Set(["draft", "open", "closed"]));

      const templates = await isolated.database
        .selectFrom("job_templates")
        .select(["id", "name"])
        .execute();
      expect(templates).toHaveLength(1);
      expect(templates[0]?.name).toBe("Synthetic Job Template");

      const applications = await isolated.database
        .selectFrom("applications")
        .select([
          "id",
          "status",
          "current_stage_id",
          "resume_snapshot",
          "screening_answers",
        ])
        .execute();
      const applicationStatuses = new Set(
        applications.map((application) => application.status),
      );
      expect(applicationStatuses).toEqual(
        new Set(["active", "hired", "rejected", "withdrawn"]),
      );

      const activeApplications = applications.filter(
        (application) => application.status === "active",
      );
      expect(activeApplications).toHaveLength(2);
      expect(summary.screeningConflictApplicationId).not.toBe(
        summary.evidenceGapApplicationId,
      );
      expect(
        activeApplications.map((application) => application.id).sort(),
      ).toEqual(
        [
          summary.evidenceGapApplicationId,
          summary.screeningConflictApplicationId,
        ].sort(),
      );

      const screeningStage = await isolated.database
        .selectFrom("stages")
        .select("id")
        .where("job_id", "=", summary.openJobId)
        .where("name", "=", "Triagem")
        .executeTakeFirstOrThrow();
      for (const application of activeApplications) {
        expect(application.current_stage_id).toBe(screeningStage.id);
      }
      const screeningCriteria = await isolated.database
        .selectFrom("criteria")
        .select("name")
        .where("stage_id", "=", screeningStage.id)
        .execute();
      expect(screeningCriteria.map((criterion) => criterion.name)).toEqual([
        "Backend em produção",
      ]);

      const openJobApplications = await isolated.database
        .selectFrom("applications")
        .select(["resume_snapshot", "screening_answers"])
        .where("job_id", "=", summary.openJobId)
        .execute();
      expect(openJobApplications.length).toBe(5);
      for (const application of openJobApplications) {
        expect(application.resume_snapshot.length).toBeGreaterThan(200);
        expect(Array.isArray(application.screening_answers)).toBe(true);
        expect(application.screening_answers).toHaveLength(3);
      }

      const openJobQuestions = await isolated.database
        .selectFrom("screening_questions")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .where("job_id", "=", summary.openJobId)
        .executeTakeFirstOrThrow();
      expect(Number(openJobQuestions.count)).toBe(3);

      const evaluations = await isolated.database
        .selectFrom("evaluations")
        .select(["id", "supersedes_evaluation_id"])
        .execute();
      expect(evaluations.length).toBeGreaterThanOrEqual(2);
      expect(
        evaluations.some((row) => row.supersedes_evaluation_id !== null),
      ).toBe(true);

      const interviews = await isolated.database
        .selectFrom("interview_records")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .executeTakeFirstOrThrow();
      expect(Number(interviews.count)).toBeGreaterThanOrEqual(1);

      const notes = await isolated.database
        .selectFrom("application_notes")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .executeTakeFirstOrThrow();
      expect(Number(notes.count)).toBeGreaterThanOrEqual(1);

      const transitions = await isolated.database
        .selectFrom("stage_transitions")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .executeTakeFirstOrThrow();
      expect(Number(transitions.count)).toBeGreaterThanOrEqual(1);

      const decisions = await isolated.database
        .selectFrom("application_decisions")
        .select((eb) => eb.fn.countAll<string>().as("count"))
        .executeTakeFirstOrThrow();
      expect(Number(decisions.count)).toBeGreaterThanOrEqual(1);

      const rejectedAudit = await isolated.database
        .selectFrom("audit_entries")
        .select("operation_id")
        .where("result", "=", "rejected")
        .execute();
      expect(rejectedAudit.length).toBeGreaterThanOrEqual(1);

      const inactive = await isolated.database
        .selectFrom("actors")
        .select("active")
        .where("id", "=", summary.inactiveRecruiterId)
        .executeTakeFirstOrThrow();
      expect(inactive.active).toBe(false);
    } finally {
      await isolated.cleanup();
    }
  });

  run("refuses to seed a non-empty database [ATS-PER-014]", async () => {
    if (testDatabaseUrl === undefined) {
      throw new Error("TEST_DATABASE_URL is required");
    }

    const isolated = await createIsolatedPostgres(testDatabaseUrl);
    try {
      await seedDatabase(isolated.database);
      await expect(seedDatabase(isolated.database)).rejects.toThrow(
        /non-empty database/,
      );
    } finally {
      await isolated.cleanup();
    }
  });
});
