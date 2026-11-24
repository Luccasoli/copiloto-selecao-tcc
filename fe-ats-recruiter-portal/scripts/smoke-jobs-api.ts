/**
 * Contract smoke for issue 03: create Job → section updates → open,
 * using the FE API client against be-ats.
 *
 * Run with backend up + migrated + seeded:
 *   docker compose exec -e API_BASE_URL=http://backend:3000 frontend-recruiter \
 *     npx --yes tsx scripts/smoke-jobs-api.ts
 */
import { closeJob, createJob, getJob, openJob, updateJobSection } from "../src/lib/api/jobs.ts";
import { ApiError } from "../src/lib/api/client.ts";

const ACTOR = "ada";

async function main() {
  console.log("smoke: create Job");
  const created = await createJob(ACTOR, `Smoke Job ${new Date().toISOString()}`);
  const jobId = created.data.id;
  console.log("  id=", jobId, "etag=", created.etag);

  console.log("smoke: PUT basics");
  await updateJobSection(ACTOR, jobId, "basics", {
    title: created.data.title,
    department: "Engineering",
    employmentType: "full_time",
    seniority: "mid",
    headcount: 1,
  });

  console.log("smoke: PUT role-details");
  await updateJobSection(ACTOR, jobId, "role_details", {
    description: "Build the academic ATS.",
    responsibilities: "Ship features; review PRs.",
    requirements: "TypeScript; HTTP discipline.",
    niceToHaves: "Fastify experience.",
  });

  console.log("smoke: PUT location-work-mode");
  await updateJobSection(ACTOR, jobId, "location_work_mode", {
    workMode: "remote",
    timezone: "America/Sao_Paulo",
  });

  console.log("smoke: PUT compensation");
  await updateJobSection(ACTOR, jobId, "compensation", {
    currency: "BRL",
    salaryMin: 8000,
    salaryMax: 12000,
    payPeriod: "monthly",
    benefitsSummary: "Synthetic benefits only.",
  });

  console.log("smoke: PUT requisition");
  await updateJobSection(ACTOR, jobId, "requisition", {
    businessJustification: "Demo hire for smoke.",
    targetHireDate: "2026-09-01",
    costCenter: "ATS-DEMO",
  });

  console.log("smoke: PUT hiring-team");
  await updateJobSection(ACTOR, jobId, "hiring_team", {
    hiringManagerName: "Ada Recruiter",
    backupRecruiterNote: "Ben covers PTO.",
  });

  console.log("smoke: GET job for stage ids");
  const detail = await getJob(ACTOR, jobId);
  const stages = (detail.data.hiringProcess as { stages: Array<{ id: string; name: string }> })
    .stages;

  console.log("smoke: PUT evaluation-rubric");
  await updateJobSection(ACTOR, jobId, "evaluation_rubric", {
    stages: stages.map((s) => ({
      stageId: s.id,
      criteria: [
        {
          name: `Criterion ${s.name}`,
          description: `Synthetic criterion for ${s.name}.`,
        },
      ],
    })),
  });

  console.log("smoke: POST open");
  const opened = await openJob(ACTOR, jobId);
  console.log("  status=", opened.data.status, "etag=", opened.etag);

  if (opened.data.status !== "open") {
    throw new Error(`expected open, got ${opened.data.status}`);
  }

  console.log("smoke: POST close (sanity)");
  await closeJob(ACTOR, jobId);

  console.log("smoke: OK");
}

main().catch((err) => {
  if (err instanceof ApiError) {
    console.error("smoke FAILED", err.status, err.problem);
  } else {
    console.error("smoke FAILED", err);
  }
  process.exit(1);
});
