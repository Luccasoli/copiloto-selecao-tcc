# Selection copilot is the reference copilot architecture

The **selection copilot** (`agent-selection-copilot`, Compose service `selection-copilot`, new process beside `be-ats`) is the **definitive** copilot architecture **for selection and this TCC**. We deliberately **keep the selection name** — not a generic `agent-ats-copilot` — because the first bounded context is queue + stage evaluation; the service may still grow (more insight types, graph nodes, shortcuts) **within selection**, without absorbing other ATS workflows in this thesis.

The **job creation copilot** (`agent-job-creation-copilot`) is **legacy only**: it proved suggest → confirm → one MCP command, but its runtime is **not** the template for new work. It is **not part of the TCC** (narrative, demo, or deliverables) for now — sibling process, other chat, untouched.

## Why not extend or mirror job creation

Job creation was built as a thin wire: TurnPlanner + specialists + in-memory proposal store, session-scoped, Job-only Actor, no durable **insights** store, no LangGraph. That fits a linear “compose a Job → confirm → write” flow. It does **not** fit selection (queue + stage criteria + chat-driven analysis + MCP-augmented LLM) and does **not** scale as the platform copilot shape.

## Reference architecture (selection and beyond)

| Piece | Role |
| --- | --- |
| Separate service + MCP | Read ATS; write only on **Confirm**; `be-ats` stays LLM-free |
| **Insights** (service Postgres) | Durable derived data from **on-demand** chat analysis; chat consumes; classic list/detail unchanged |
| LangGraph.js on demand | Triggered by chat (e.g. *Evaluate* shortcut); typed roles; **Confirm outside the graph** |
| Chat + shortcuts + cards | On the job queue screen; happy path and open-ended requests on one surface |
| New automation Actor | Scoped allowlist per copilot; selection Actor for Application/Evaluation |

This MVP covers queue evaluation via **conversational agent on the classic screen**; the **same shape** can grow within selection without moving LLM or insights into `be-ats` or into the job-creation runtime.

**Not in MVP:** ATS outbox/worker to proactively trigger analysis; enriching the classic applicant table with copilot summaries.

## Relationship to job creation

- **TCC boundary:** job creation is out of scope — not discussed in the thesis text, not in the demo, not migrated onto this stack (for now).
- **Reuse (engineering only):** the product pattern suggest → confirm → one idempotent MCP command; portal chat chrome where practical.
- **Do not reuse:** TurnPlanner, specialists, in-memory proposal runtime, or folding selection into the job-creation service.

