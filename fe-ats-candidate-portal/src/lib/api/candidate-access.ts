import { ApiError, apiRequest, apiRequestResult, newIdempotencyKey } from "./client";

export type AccessChallengeDto = {
  id: string;
  email: string;
  challengeExpiresAt: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type AccessSessionDto = {
  id: string;
  candidateId: string;
  sessionToken: string;
  expiresAt: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type LastAccessChallengeDto = {
  email: string;
  token: string;
  expiresAt: string;
};

export async function requestCandidateAccess(email: string): Promise<AccessChallengeDto> {
  const result = await apiRequest<AccessChallengeDto>({
    method: "POST",
    path: "/v1/candidate-access/request",
    body: { email },
    idempotencyKey: newIdempotencyKey("access-request"),
  });
  return result.data;
}

export async function verifyCandidateAccess(input: {
  email: string;
  token: string;
  name?: string;
}): Promise<AccessSessionDto> {
  const body: { email: string; token: string; name?: string } = {
    email: input.email,
    token: input.token,
  };
  const name = input.name?.trim();
  if (name) body.name = name;

  const result = await apiRequest<AccessSessionDto>({
    method: "POST",
    path: "/v1/candidate-access/verify",
    body,
    idempotencyKey: newIdempotencyKey("access-verify"),
  });
  return result.data;
}

/** Demo/test only — plaintext OTP from backend capture. */
export async function getLastAccessChallenge(): Promise<LastAccessChallengeDto | null> {
  const result = await apiRequestResult<LastAccessChallengeDto>({
    method: "GET",
    path: "/v1/candidate-access/last-challenge",
  });
  if (!result.ok) {
    if (result.status === 404) return null;
    throw new ApiError(result.problem);
  }
  return result.data;
}

export async function revokeCandidateAccessSession(sessionToken: string): Promise<void> {
  await apiRequest({
    method: "POST",
    path: "/v1/candidate-access/revoke",
    sessionToken,
    body: {},
  });
}
