# Job and Job Template lists return a catalog projection

List endpoints are for browsing catalogs, not for loading edit aggregates. `listJobs` returns `{ id, title, status, department, jobSections }` and `listJobTemplates` returns `{ id, name, title, department, jobSections }`, where `jobSections` is the same per-section completeness map as on the full read model (ADR 0001). Full Job / Job Template representations stay on `getJob` / `getJobTemplate`. Clients must not fan out one detail fetch per list id to render index screens. Applications and Candidates list enrichment is covered by ADR 0008.

We rejected returning only ids (forces N+1), returning full representations in the list (oversized for indexes), and a separate batch-by-ids endpoint (extra surface without a clear need once the catalog projection exists).
