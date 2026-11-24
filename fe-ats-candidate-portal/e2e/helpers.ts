/**
 * API helpers for candidate portal e2e setup (Ada seed recruiter → open Job).
 * Tokens are synthetic seed values for disposable environments only.
 */

const apiBaseUrl = () =>
  process.env.API_BASE_URL ?? process.env.VITE_API_BASE_URL ?? "http://backend:3000";

/** Synthetic local seed — same as be-ats SEED_RECRUITER_ADA (not for production). */
const adaToken = () => process.env.DEMO_RECRUITER_TOKEN ?? "seed-token-ada-recruiter";

const OPTION_YES = "66666666-6666-4666-8666-666666666666";
const OPTION_NO = "77777777-7777-4777-8777-777777777777";

const ORIGINAL_FREE_TEXT_PROMPT = "Describe a system you designed recently.";
const ORIGINAL_CHOICE_PROMPT = "Are you authorized to work in Brazil?";

type Json = Record<string, unknown>;

async function api(
  method: string,
  path: string,
  options: {
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<{ status: number; json: unknown; etag: string | null }> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers ?? {}),
  };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  const response = await fetch(`${apiBaseUrl()}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  const json = text ? (JSON.parse(text) as unknown) : null;
  return {
    status: response.status,
    json,
    etag: response.headers.get("etag"),
  };
}

function requireEtag(etag: string | null, label: string): string {
  if (!etag) throw new Error(`expected ETag for ${label}`);
  return etag;
}

const SECTION_UPDATES: Array<{ path: string; body: Json }> = [
  {
    path: "basics",
    body: {
      title: "E2E Candidate Portal Role",
      department: "Engineering",
      employmentType: "full_time",
      seniority: "mid",
      headcount: 1,
    },
  },
  {
    path: "role-details",
    body: {
      description: "Synthetic role for candidate portal e2e.",
      responsibilities: "Apply via portal.",
      requirements: "Synthetic.",
      niceToHaves: "None.",
    },
  },
  {
    path: "location-work-mode",
    body: { workMode: "remote", timezone: "America/Sao_Paulo" },
  },
  {
    path: "compensation",
    body: {
      currency: "BRL",
      salaryMin: 10000,
      salaryMax: 15000,
      payPeriod: "monthly",
      benefitsSummary: "None.",
    },
  },
  {
    path: "requisition",
    body: {
      businessJustification: "E2E coverage.",
      targetHireDate: "2026-12-01",
      costCenter: "E2E-1",
    },
  },
  {
    path: "hiring-team",
    body: {
      hiringManagerName: "Ada Recruiter",
      backupRecruiterNote: "E2E",
    },
  },
  {
    path: "candidate-form",
    body: {
      screeningQuestions: [
        { prompt: ORIGINAL_FREE_TEXT_PROMPT, kind: "free_text" },
        {
          prompt: ORIGINAL_CHOICE_PROMPT,
          kind: "single_choice",
          options: [
            { id: OPTION_YES, label: "Yes" },
            { id: OPTION_NO, label: "No" },
          ],
          eliminatory: true,
          passingOptionIds: [OPTION_YES],
        },
      ],
    },
  },
];

export type OpenJobFixture = {
  jobId: string;
  title: string;
};

export {
  ORIGINAL_CHOICE_PROMPT,
  ORIGINAL_FREE_TEXT_PROMPT,
  OPTION_NO,
  OPTION_YES,
};

/** Remints Candidate Form questions (new ids + edited prompts/labels). */
export async function remintCandidateFormForE2e(jobId: string): Promise<boolean> {
  const current = await api("GET", `/v1/jobs/${jobId}`, { token: adaToken() });
  if (current.status !== 200 || !current.etag) {
    return false;
  }
  const remintedYes = crypto.randomUUID();
  const remintedNo = crypto.randomUUID();
  const updated = await api("PUT", `/v1/jobs/${jobId}/candidate-form`, {
    token: adaToken(),
    headers: {
      "Idempotency-Key": `e2e-cand-remint-${Date.now()}`,
      "If-Match": current.etag,
    },
    body: {
      screeningQuestions: [
        {
          prompt: "Edited free-text prompt (should not appear on old Application)",
          kind: "free_text",
        },
        {
          prompt: "Edited choice prompt (should not appear on old Application)",
          kind: "single_choice",
          options: [
            { id: remintedYes, label: "Absolutely" },
            { id: remintedNo, label: "Nope" },
          ],
          eliminatory: true,
          passingOptionIds: [remintedYes],
        },
      ],
    },
  });
  return updated.status === 200;
}

/** Creates a fully configured open Job via recruiter Actor. Returns null if API unreachable. */
export async function createOpenJobForE2e(): Promise<OpenJobFixture | null> {
  try {
    const live = await api("GET", "/health/live");
    if (live.status !== 200) return null;
  } catch {
    return null;
  }

  const stamp = Date.now();
  const title = `E2E Candidate Job ${stamp}`;
  const created = await api("POST", "/v1/jobs", {
    token: adaToken(),
    headers: { "Idempotency-Key": `e2e-cand-job-${stamp}` },
    body: { title },
  });
  if (created.status !== 201 || !created.json || typeof created.json !== "object") {
    return null;
  }

  const job = created.json as {
    id: string;
    hiringProcess: { stages: Array<{ id: string; name: string }> };
  };
  let etag = requireEtag(created.etag, "createJob");

  for (const section of SECTION_UPDATES) {
    const body =
      section.path === "basics" ? { ...section.body, title } : section.body;
    const updated = await api("PUT", `/v1/jobs/${job.id}/${section.path}`, {
      token: adaToken(),
      headers: {
        "Idempotency-Key": `e2e-cand-${section.path}-${stamp}`,
        "If-Match": etag,
      },
      body,
    });
    if (updated.status !== 200) return null;
    etag = requireEtag(updated.etag, section.path);
  }

  const rubric = await api("PUT", `/v1/jobs/${job.id}/evaluation-rubric`, {
    token: adaToken(),
    headers: {
      "Idempotency-Key": `e2e-cand-rubric-${stamp}`,
      "If-Match": etag,
    },
    body: {
      stages: job.hiringProcess.stages.map((stage) => ({
        stageId: stage.id,
        criteria: [
          {
            name: `${stage.name} criterion`,
            description: `Synthetic criterion for ${stage.name}`,
          },
        ],
      })),
    },
  });
  if (rubric.status !== 200) return null;
  etag = requireEtag(rubric.etag, "rubric");

  const opened = await api("POST", `/v1/jobs/${job.id}/open`, {
    token: adaToken(),
    headers: {
      "Idempotency-Key": `e2e-cand-open-${stamp}`,
      "If-Match": etag,
    },
    body: {},
  });
  if (opened.status !== 200) return null;

  return { jobId: job.id, title };
}
