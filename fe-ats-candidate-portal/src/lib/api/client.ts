import { formatProblem, isProblemDetails, type ProblemDetails } from "./problem";
import { newClientUuid } from "../id";

/**
 * Browser: Vite proxies `/api` → backend:3000.
 * Scripts/Node: set `VITE_API_BASE_URL` or `API_BASE_URL` (e.g. http://backend:3000).
 */
export function apiBaseUrl(): string {
  if (typeof window !== "undefined") {
    return "/api";
  }
  return process.env.VITE_API_BASE_URL ?? process.env.API_BASE_URL ?? "http://backend:3000";
}

export type ApiOk<T> = { ok: true; data: T; etag: string | null; status: number };
export type ApiErr = { ok: false; problem: ProblemDetails; status: number };
export type ApiResult<T> = ApiOk<T> | ApiErr;

export class ApiError extends Error {
  readonly problem: ProblemDetails;
  readonly status: number;

  constructor(problem: ProblemDetails) {
    super(formatProblem(problem));
    this.name = "ApiError";
    this.problem = problem;
    this.status = problem.status;
  }
}

export function newIdempotencyKey(prefix = "fe-cand"): string {
  return `${prefix}-${newClientUuid()}`;
}

type RequestOptions = {
  method: string;
  path: string;
  /** Candidate Access Session token (not Actor Bearer). Omit for request/verify/last-challenge. */
  sessionToken?: string | null;
  body?: unknown;
  idempotencyKey?: string;
};

function normalizeEtag(raw: string | null): string | null {
  if (raw == null || raw === "") return null;
  return raw.trim();
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function fallbackProblem(status: number, detail: string, instance: string): ProblemDetails {
  return {
    type: "about:blank",
    title: status >= 500 ? "Server error" : "Request failed",
    status,
    detail,
    instance,
    code: "http_error",
    correlationId: "00000000-0000-4000-8000-000000000000",
  };
}

async function apiRequestRaw<T = unknown>(options: RequestOptions): Promise<ApiResult<T>> {
  const { method, path, sessionToken, body, idempotencyKey } = options;

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  const response = await fetch(`${apiBaseUrl()}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const etag = normalizeEtag(response.headers.get("etag"));
  const parsed = await parseBody(response);

  if (response.ok) {
    return { ok: true, data: parsed as T, etag, status: response.status };
  }

  const problem = isProblemDetails(parsed)
    ? parsed
    : fallbackProblem(
        response.status,
        typeof parsed === "string" ? parsed : response.statusText || "Request failed",
        path,
      );

  return { ok: false, problem, status: response.status };
}

/** Throws ApiError on failure. */
export async function apiRequest<T = unknown>(options: RequestOptions): Promise<ApiOk<T>> {
  const result = await apiRequestRaw<T>(options);
  if (!result.ok) throw new ApiError(result.problem);
  return result;
}

export async function apiRequestResult<T = unknown>(
  options: RequestOptions,
): Promise<ApiResult<T>> {
  return apiRequestRaw<T>(options);
}
