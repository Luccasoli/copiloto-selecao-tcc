# Application and Candidate lists return a catalog projection

List endpoints are for browsing catalogs, not for loading edit or detail aggregates. `listApplications` returns `{ id, candidateId, jobId, status, currentStageId, currentStageName, candidateName, candidateEmail, jobTitle }` and `listCandidates` returns `{ id, name, email, applicationCount }`. Full Application / Candidate representations stay on `getApplication` / `getCandidate`. Clients must not fan out one detail fetch per list id to render index screens. This continues ADR 0007 for the Applications and Candidates indexes that were out of scope there.

We rejected returning only ids (forces N+1), returning full Application details in the list (oversized for indexes; pulls histories and embedded Job), keeping `screeningAnswers` on the Application list (unused by recruiter indexes), and a separate batch-by-ids endpoint (extra surface without a clear need once the catalog projection exists).
