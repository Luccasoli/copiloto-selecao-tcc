import type { Candidate } from "../../domain/candidates/candidate.js";
import type { CandidateRepresentation } from "../contracts/commands.js";

export function toCandidateRepresentation(
  candidate: Candidate,
): CandidateRepresentation {
  return {
    id: candidate.id,
    name: candidate.name,
    email: candidate.email,
    version: candidate.version,
    createdAt: candidate.createdAt.toISOString(),
    updatedAt: candidate.updatedAt.toISOString(),
  };
}
