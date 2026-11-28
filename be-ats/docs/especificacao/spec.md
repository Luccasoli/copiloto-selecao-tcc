# Backend-base de um ATS simplificado

Status: ready-for-agent

## Problem Statement

Recruiters precisam conduzir processos seletivos de forma consistente, rastreável e reproduzível, mas o projeto ainda não possui um backend implementável que reúna a linguagem do domínio, os fluxos de trabalho, a colaboração, a persistência, o contrato HTTP e a operação local.

O backend também precisa servir como base neutra para comparações acadêmicas futuras entre arquiteturas de automação. Para isso, Actors humanos e automatizados devem usar a mesma interface, com autoria, delegação, correlação e auditoria explícitas, sem introduzir prompts, modelos, tokens de LLM ou decisões automáticas no domínio ATS.

## Solution

Construir um monólito modular TypeScript para uma única organização. O sistema permitirá que Recruiters autenticados gerenciem Jobs, Candidates, Applications, Hiring Processes, Evaluation Rubrics, Evaluations e registros colaborativos por uma interface HTTP versionada.

Cada ação mutável atravessará uma única interface pública da aplicação, preservará autoria e histórico e será confirmada atomicamente com sua Audit Entry. O mesmo comportamento será oferecido a Recruiters, automações autorizadas e testes. PostgreSQL será a persistência de execução, enquanto um adapter em memória permitirá verificação rápida e paridade comportamental.

O ambiente completo será reproduzível com Docker Compose, dados exclusivamente sintéticos, migrações explícitas, documentação executável e uma demonstração determinística do fluxo de recrutamento.

## Architecture Diagrams

### Domain model

```mermaid
classDiagram
    direction LR

    class Actor {
        <<abstract>>
        id
        displayName
        active
    }
    class Recruiter
    class AutomationActor {
        operationAllowlist
    }
    Actor <|-- Recruiter
    Actor <|-- AutomationActor

    class Job {
        id
        title
        description
        status
        version
    }
    class HiringProcess {
        frozen
    }
    class Stage {
        id
        name
        order
    }
    class EvaluationRubric {
        frozen
    }
    class Criterion {
        id
        name
        order
    }

    Job "1" *-- "1" HiringProcess
    HiringProcess "1" *-- "1..*" Stage
    Job "1" *-- "1" EvaluationRubric
    EvaluationRubric "1" *-- "1..*" Criterion
    Stage "1" --> "1..*" Criterion : defines

    class Candidate {
        id
        name
        normalizedEmail
        version
    }
    class Application {
        id
        status
        version
    }
    class ResumeSnapshot {
        text
    }
    Candidate "1" --> "0..*" Application
    Job "1" --> "0..*" Application
    Application "1" *-- "1" ResumeSnapshot
    Application "0..*" --> "1" Stage : current

    class StageTransition {
        occurredAt
    }
    class ApplicationDecision {
        kind
        justification
    }
    class Evaluation {
        recommendation
        recordedAt
    }
    class InterviewRecord {
        occurredAt
        recordedAt
    }
    class InterviewParticipantSnapshot {
        name
        role
    }
    class ApplicationNote {
        text
        recordedAt
    }

    Application "1" *-- "0..*" StageTransition
    Application "1" *-- "0..*" ApplicationDecision
    Application "1" *-- "0..*" Evaluation
    Application "1" *-- "0..*" InterviewRecord
    InterviewRecord "1" *-- "1..*" InterviewParticipantSnapshot
    Application "1" *-- "0..*" ApplicationNote
    Evaluation "0..1" --> "0..1" Evaluation : supersedes
    ApplicationDecision "0..*" --> "0..*" Evaluation : cites
    Actor "1" --> "0..*" Evaluation : authors
    Actor "1" --> "0..*" ApplicationDecision : authors

    class AuditEntry {
        operationId
        operation
        result
        occurredAt
        correlationId
        causationId
    }
    Actor "1" --> "0..*" AuditEntry : initiates
    Recruiter "0..1" --> "0..*" AuditEntry : delegated responsibility
```

### Job lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Open: open
    Open --> Closed: close
    Closed --> Open: reopen

    note right of Draft
        Hiring Process and Evaluation Rubric
        remain editable until the first Application
    end note

    note right of Open
        The first Application permanently freezes
        the Hiring Process and Evaluation Rubric
    end note
```

### Application lifecycle

```mermaid
stateDiagram-v2
    [*] --> Active: create at first Stage
    Active --> Active: move to a distinct Stage
    Active --> Hired: hire
    Active --> Rejected: reject
    Active --> Withdrawn: withdraw
    Hired --> Active: reopen at current Stage
    Rejected --> Active: reopen at current Stage
    Withdrawn --> Active: reopen at current Stage

    note right of Active
        Every Stage move creates one Stage Transition
        and one Application Decision atomically
    end note

    note right of Hired
        Terminal Applications cannot move Stage
    end note
```

### Module and adapter seams

```mermaid
classDiagram
    direction LR

    class HttpAdapter {
        <<adapter>>
        Fastify + TypeBox
    }
    class TestCaller {
        <<caller>>
    }
    class FutureAutomationCaller {
        <<caller>>
    }
    class ApplicationInterface {
        <<interface>>
        +execute(command, context)
        +query(request, context)
    }
    class DomainModules {
        <<module>>
        jobs
        candidates
        applications
        evaluations
        actors/audit
    }
    class TransactionManager {
        <<interface>>
        +run(work)
    }
    class InMemoryAdapter {
        <<adapter>>
    }
    class PostgreSQLAdapter {
        <<adapter>>
        Kysely + PostgreSQL
    }

    HttpAdapter --> ApplicationInterface
    TestCaller --> ApplicationInterface
    FutureAutomationCaller --> ApplicationInterface
    ApplicationInterface --> DomainModules
    ApplicationInterface --> TransactionManager
    TransactionManager <|.. InMemoryAdapter
    TransactionManager <|.. PostgreSQLAdapter
```

### Audited command execution

```mermaid
sequenceDiagram
    autonumber
    actor Caller
    participant HTTP as Fastify adapter
    participant App as Application interface
    participant TX as Transaction Manager
    participant Handler as Command handler
    participant Store as Transactional stores
    participant Audit as Audit/Idempotency stores

    Caller->>HTTP: Mutating request + token + Idempotency Key
    HTTP->>HTTP: Authenticate Actor and validate transport contract
    HTTP->>App: execute(command, context)
    App->>TX: run(unit of work)
    TX->>Audit: lock and inspect Actor/key

    alt exact completed replay
        Audit-->>TX: stored result
        TX-->>App: original result without redispatch
    else first attempt
        TX->>Handler: dispatch command
        Handler->>Store: lock and load aggregate roots
        Handler->>Handler: enforce domain rules

        alt command succeeds
            Handler->>Store: persist state and immutable facts
            Handler->>Audit: append succeeded Audit Entry and result
        else expected rejection
            Handler->>Audit: append rejected Audit Entry and result
        end

        TX->>TX: commit atomically
        TX-->>App: stable result
    end

    App-->>HTTP: result + Operation/Correlation IDs
    HTTP-->>Caller: representation or RFC 9457 error
```

## User Stories

1. As a Recruiter, I want to create a Job in draft, so that I can prepare an employment opportunity before accepting Applications.
2. As a Recruiter, I want every new Job to begin with Screening, Interview, and Offer Stages, so that I have a usable Hiring Process by default.
3. As a Recruiter, I want to edit a Job's title and description in any Job Status, so that its current details remain accurate.
4. As a Recruiter, I want to open a draft Job, so that Candidates can begin participating in its selection process.
5. As a Recruiter, I want to close an open Job, so that it stops receiving new Applications without interrupting existing ones.
6. As a Recruiter, I want to reopen a closed Job, so that it can receive new Applications again.
7. As a Recruiter, I want to reconfigure the complete ordered Hiring Process before the first Application, so that the workflow fits the Job.
8. As a Recruiter, I want to add, rename, reorder, and remove Stages before the first Application, so that I can refine the Hiring Process without losing retained Stage identities.
9. As a Recruiter, I want Stage names to be unique within a Hiring Process, so that each workflow step is unambiguous.
10. As a Recruiter, I want a Hiring Process to retain at least one Stage, so that every Application always has a valid current Stage.
11. As a Recruiter, I want the Hiring Process to freeze at the first Application, so that every participant is assessed against a stable workflow.
12. As a Recruiter, I want to configure ordered Criteria for each Stage, so that Applications are evaluated against explicit expectations.
13. As a Recruiter, I want every Stage to have at least one Criterion before the first Application, so that no participant enters an undefined evaluation step.
14. As a Recruiter, I want Criterion names to be unique within their Stage, so that Evaluation responses are unambiguous.
15. As a Recruiter, I want the Evaluation Rubric to freeze with the Hiring Process, so that all Applications for a Job use the same framework.
16. As a Recruiter, I want to create a Candidate explicitly, so that identity management remains separate from Application creation.
17. As a Recruiter, I want Candidate email to be normalized and unique, so that duplicate person records are prevented.
18. As a Recruiter, I want to correct a Candidate's current name or email, so that identity data remains accurate.
19. As a Recruiter, I want Candidate corrections not to rewrite prior Applications or Resume Snapshots, so that historical context remains trustworthy.
20. As a Recruiter, I want to locate Candidates by name or email, so that I can reuse the correct persistent identity.
21. As a Recruiter, I want to create an Application for an existing Candidate and open Job, so that the Candidate can enter that Job's Hiring Process.
22. As a Recruiter, I want an Application to preserve a non-blank textual Resume Snapshot, so that the originally evaluated material remains available.
23. As a Recruiter, I want a Candidate to have at most one Application per Job, so that renewed consideration continues the same permanent participation.
24. As a Recruiter, I want a new Application to start active at the first Stage without a Stage Transition, so that its history distinguishes placement from movement.
25. As a Recruiter, I want closed Jobs to reject new Applications, so that intake follows Job Status.
26. As a Recruiter, I want existing Applications to remain operable after their Job closes, so that ongoing selection work can finish.
27. As a Recruiter, I want to move an active Application to any different Stage in the same Hiring Process, so that I can advance, skip, or revisit workflow steps.
28. As a Recruiter, I want each valid Stage movement to create one immutable Stage Transition, so that movement history is complete.
29. As a Recruiter, I want movement to the current Stage to be rejected, so that the history contains no false transitions.
30. As a Recruiter, I want terminal Applications to reject Stage movement, so that lifecycle rules remain explicit.
31. As a Recruiter, I want to hire, reject, or withdraw an active Application from any Stage, so that Application Status is independent of workflow position.
32. As a Recruiter, I want to reopen any terminal Application as active without changing its Stage, so that reconsideration resumes from known context.
33. As a Recruiter, I want invalid or repeated lifecycle transitions to fail explicitly, so that callers never mistake a no-op for a successful decision.
34. As a Recruiter, I want every Stage or Application Status change to include an immutable Application Decision, so that its justification and result remain attributable.
35. As a Recruiter, I want an Application Decision to cite relevant Evaluations optionally, so that evidence can be connected without becoming a precondition.
36. As a Recruiter, I want referenced Evaluations to belong to the same Application, so that decisions cannot cite unrelated evidence.
37. As a Recruiter, I want to submit an Evaluation for an Application's current Stage, so that I can assess it against the applicable Evaluation Rubric.
38. As a Recruiter, I want every Evaluation to answer every applicable Criterion exactly once, so that assessments are complete and comparable.
39. As a Recruiter, I want each Evaluation response to contain a score from 1 to 5 and non-blank evidence, so that its judgment is explicit.
40. As a Recruiter, I want an Evaluation to contain a non-binding Recommendation, so that an opinion is recorded without changing the Application automatically.
41. As a Recruiter, I want multiple Actors to evaluate the same Application and Stage, so that distinct perspectives remain visible.
42. As a Recruiter, I want to correct my Evaluation by submitting a superseding Evaluation, so that the original remains visible while the correction is explicit.
43. As a Recruiter, I want Actors to be unable to supersede another Actor's Evaluation, so that authorship boundaries are preserved.
44. As a Recruiter, I want to record an interview with its Stage, participants, summary, and occurrence time, so that interview context is preserved.
45. As a Recruiter, I want an Interview Record to distinguish reported occurrence time from system recording time, so that late entry remains observable.
46. As a Recruiter, I want participant names and roles snapshotted with an optional Recruiter reference, so that external participants and later identity changes do not rewrite history.
47. As a Recruiter, I want to add an immutable shared Application Note with an optional Stage, so that contextual information is available to collaborators.
48. As a Recruiter, I want Evaluation, Interview Record, Application Note, and Application Decision history to be append-only, so that collaboration remains auditable.
49. As a Recruiter, I want Job, Candidate, and Application detail views, so that I can inspect current state and relevant history.
50. As a Recruiter, I want paginated and filterable lists, so that I can navigate Jobs, Candidates, Applications, and Audit Entries deterministically.
51. As a Recruiter, I want every authenticated ATS operation to be available under a stable versioned HTTP contract, so that clients can integrate predictably.
52. As a Recruiter, I want transport and domain failures to use stable machine-readable codes, so that clients can handle them reliably.
53. As a Recruiter, I want optimistic concurrency protection on changes to existing aggregate roots, so that stale actions cannot silently overwrite newer work.
54. As a Recruiter, I want retries of the same mutation to return the original result, so that network uncertainty does not duplicate work.
55. As an automation Actor, I want to use the same commands and queries as a Recruiter, so that automated behavior is measured through the real application interface.
56. As an automation Actor, I want my permitted operations constrained by an allowlist, so that my authority is explicit.
57. As an automation Actor, I want to identify an active delegated Recruiter optionally, so that human responsibility is recorded without replacing technical authorship.
58. As an automation Actor, I want to provide correlation and causation identifiers, so that related operations can be reconstructed without encoding an automation architecture.
59. As a Recruiter, I want inactive Actors prevented from initiating actions while their history remains intact, so that access can be revoked without losing attribution.
60. As a researcher, I want every application command attempt audited as succeeded or rejected, so that later analysis can reconstruct behavior.
61. As a researcher, I want Audit Entries to expose generic operation, Actor, delegation, resource, result, and correlation facts, so that experiments can derive metrics externally.
62. As a researcher, I want domain records and Audit Entries to preserve stable Actor references, so that renaming or deactivation does not invalidate attribution.
63. As a researcher, I want no prompts, model identifiers, token counts, or LLM traces in the ATS domain, so that the backend remains architecture-neutral.
64. As a developer, I want the same application behavior verified against in-memory and PostgreSQL adapters, so that fast tests and production-like execution remain equivalent.
65. As a developer, I want deterministic IDs and clocks, so that histories, ordering, and failures are reproducible.
66. As a developer, I want all schema changes applied through immutable forward-only migrations, so that database evolution is explicit.
67. As a developer, I want generated OpenAPI to match executable TypeBox contracts, so that documentation cannot drift from behavior.
68. As a developer, I want a Dockerized development and verification workflow, so that Node.js, PostgreSQL, and tool versions do not depend on the host.
69. As a developer, I want liveness and readiness checks, so that process health and database/schema readiness are distinguishable.
70. As a developer, I want graceful shutdown and structured redacted logs, so that local and CI execution terminate cleanly without leaking sensitive content.
71. As an evaluator, I want deterministic synthetic seed data covering the domain, so that demonstrations are repeatable and contain no real personal data.
72. As an evaluator, I want one automated end-to-end demonstration flow, so that the backend's authentication, lifecycle, concurrency, audit, and query capabilities can be verified consistently.
73. As an evaluator, I want each mandatory specification rule linked to at least one test, so that readiness is measured by behavior rather than an arbitrary coverage percentage.
74. As an operator, I want expired idempotency records removed after their 24-hour guarantee, so that temporary response copies do not persist unnecessarily.
75. As an operator, I want reset to be the only supported destructive data cleanup, so that immutable domain history is preserved until the disposable environment is intentionally recreated.

## Implementation Decisions

### Domain and application behavior

- **ATS-DOM-001:** The system represents one organization. Recruiters are authenticated Actors; Candidates never authenticate.
- **ATS-DOM-002:** IDs are opaque UUIDs generated by the application. Authoritative timestamps are generated by an injected clock in UTC. Interview occurrence time is the sole user-reported business timestamp.
- **ATS-DOM-003:** A Job owns exactly one non-transferable Hiring Process, created with the default ordered Stages Screening, Interview, and Offer.
- **ATS-DOM-004:** Job Status transitions are limited to `draft → open`, `open → closed`, and `closed → open`. A Job never returns to draft and is never deleted.
- **ATS-DOM-005:** Recruiters may replace the complete ordered Hiring Process before the first Application. Retained IDs preserve Stage identity; missing IDs create Stages; omitted IDs remove Stages.
- **ATS-DOM-006:** A Hiring Process always has at least one Stage. Normalized Stage names are non-blank and unique within that process. A Stage with Criteria must have its Criteria removed before the Stage can be removed.
- **ATS-DOM-007:** Each Job owns one Evaluation Rubric whose ordered Criteria belong to individual Stages. Normalized Criterion names are non-blank and unique within a Stage.
- **ATS-DOM-008:** Creating the first Application requires at least one Criterion per Stage and permanently freezes the Hiring Process and Evaluation Rubric in the same atomic operation.
- **ATS-DOM-009:** Candidate name and email are editable current identity data. Normalized email is globally unique; names do not establish identity. Candidates are never deleted.
- **ATS-DOM-010:** An Application may be created only for an existing Candidate and open Job, with a non-blank textual Resume Snapshot and no prior Candidate–Job Application.
- **ATS-DOM-011:** An Application starts `active` at the first Stage without creating a Stage Transition. Its Resume Snapshot and Candidate–Job identity are permanent.
- **ATS-DOM-012:** Application Status is `active`, `hired`, `rejected`, or `withdrawn` and is independent of Stage. Any active Application may enter any terminal status; any terminal Application may reopen as active at its current Stage.
- **ATS-DOM-013:** Only active Applications move Stage. The destination must be a distinct Stage in the same Job; advances, skips, and returns are allowed.
- **ATS-DOM-014:** Every successful move creates exactly one immutable Stage Transition. Every move or status change also creates one immutable Application Decision atomically.
- **ATS-DOM-015:** Application Decisions require non-blank justification except withdrawal, for which it is optional. Cited Evaluations are optional and must belong to the same Application.
- **ATS-DOM-016:** An Evaluation is immutable, belongs to the Application's current Stage, answers every applicable Criterion exactly once with an integer score from 1 through 5 and non-blank evidence, and contains a Recommendation of `strong_no`, `no`, `yes`, or `strong_yes`.
- **ATS-DOM-017:** Recommendations never move or close an Application. Multiple Actors may evaluate the same Application and Stage without aggregation.
- **ATS-DOM-018:** An Evaluation correction is a new Evaluation superseding an earlier Evaluation by the same Actor for the same Application and Stage. History is retained and each predecessor has at most one direct successor.
- **ATS-DOM-019:** Interview Records, Interview Participant Snapshots, Application Notes, Evaluations, Stage Transitions, and Application Decisions are immutable and append-only.
- **ATS-DOM-020:** An Interview Record preserves Stage, ordered participant snapshots, summary, user-reported `occurredAt`, and system-generated `recordedAt`; occurrence cannot be in the future.
- **ATS-DOM-021:** A participant snapshot preserves non-blank name and role `candidate`, `interviewer`, or `other`, and may reference a known Recruiter Actor.
- **ATS-DOM-022:** Mutable Job, Candidate, and Application changes and all immutable domain facts preserve Actor attribution as applicable.

### Actors, provenance, and audit

- **ATS-AUD-001:** An Actor is a persistent `recruiter` or `automation` identity with stable ID, current display name, and active state. Deactivation prevents new actions but never removes history.
- **ATS-AUD-002:** An automation may act with or without an active delegated Recruiter. Delegation records human responsibility, does not replace technical authorship, and does not affect author-based rules.
- **ATS-AUD-003:** Every command reaching the application creates one immutable Audit Entry whether it succeeds or is rejected by an expected rule. Queries are not audited.
- **ATS-AUD-004:** A successful mutation, derived histories, Audit Entry, and idempotency result commit atomically. A rejected command commits only its Audit Entry and reusable idempotency result.
- **ATS-AUD-005:** Audit Entries include generated `operationId`, stable operation name and version, Actor, optional delegation, generated occurrence time, involved resource references, and result `succeeded` or `rejected` with a stable failure category.
- **ATS-AUD-006:** Optional `correlationId` groups work and optional `causationId` references a prior audited operation. Neither field encodes agent, model, prompt, or experiment concepts.
- **ATS-AUD-007:** Audit payloads are typed and versioned per operation and never copy whole requests, responses, credentials, Resume Snapshots, justifications, notes, evidence, comments, summaries, names, or emails.
- **ATS-AUD-008:** Audit Entries are read-only through a paginated query with filters for time, Actor, Actor type, operation, resource, result, and correlation.

### Architecture and interfaces

- **ATS-ARC-001:** The implementation is one strict TypeScript package on Node.js 24 LTS using ESM and `tsc`, managed by npm with a committed lockfile and no bundler.
- **ATS-ARC-002:** The modular monolith is organized around `jobs`, `candidates`, `applications`, `evaluations`, and `actors/audit`.
- **ATS-ARC-003:** The public application interface exposes typed `execute(command, context)` for mutations and `query(request, context)` for reads. HTTP, tests, and future automation callers use this same seam.
- **ATS-ARC-004:** The application context carries authenticated Actor, optional delegation, correlation, causation, and an optional technical idempotency descriptor; transport details do not enter domain payloads.
- **ATS-ARC-005:** Modules collaborate synchronously through narrow explicit interfaces. The owner of the primary result coordinates each use case. There is no internal event bus.
- **ATS-ARC-006:** Domain rules use framework-independent functions, value objects, and aggregates. Domain code does not depend on Fastify, TypeBox, Kysely, PostgreSQL, or application modules.
- **ATS-ARC-007:** Dependencies are supplied by explicit factories. There is no DI container, decorator-based wiring, generic base class, ORM entity, lazy loading, or generic CRUD repository.
- **ATS-ARC-008:** TypeBox schemas define application and HTTP contracts, while domain objects independently reaffirm invariants.
- **ATS-ARC-009:** Expected failures use discriminated results and stable codes. Exceptions are reserved for defects and infrastructure failures.
- **ATS-ARC-010:** Each command runs through a Transaction Manager that supplies a Unit of Work with typed transactional stores. Handlers never commit, roll back, or open nested transactions.

### Persistence and concurrency

- **ATS-PER-001:** PostgreSQL stores the domain in a normalized relational schema. `jsonb` is limited to versioned audit and idempotency envelopes.
- **ATS-PER-002:** Kysely, SQL, and database row types remain inside the PostgreSQL adapter, which maps rows to domain objects.
- **ATS-PER-003:** Primary keys, foreign keys, composite foreign keys, unique constraints, and checks enforce all declarative invariants. Cross-row and temporal rules remain in transactional handlers; there are no business-rule triggers.
- **ATS-PER-004:** Mutable Job, Candidate, and Application roots have monotonic integer versions and generated creation/update timestamps. Immutable history tables deny runtime `UPDATE` and `DELETE`.
- **ATS-PER-005:** Existing-root commands require `expectedVersion`. Job detail, Status, process, rubric, and first freeze increment Job version; Candidate identity changes increment Candidate version; Application Stage and Status changes increment Application version.
- **ATS-PER-006:** Evaluation, interview, and note creation lock and verify Application version but do not increment it. Root-creation commands do not require `expectedVersion`.
- **ATS-PER-007:** Commands run at `READ COMMITTED`, lock relevant roots before state-dependent validation, and acquire multiple locks in the global order Job, Candidate, Application and then ascending ID.
- **ATS-PER-008:** Expected constraint violations are isolated with savepoints, mapped by SQLSTATE and stable constraint name to domain failures, and audited. Unexpected SQL failures roll back the whole operation.
- **ATS-PER-009:** Composite detail queries using multiple statements run `REPEATABLE READ READ ONLY`; single-statement queries use `READ COMMITTED`.
- **ATS-PER-010:** PostgreSQL and in-memory adapters implement identical transaction, store, projection, rollback, version, and concurrency behavior. The in-memory adapter serializes transactions.
- **ATS-PER-011:** Lists use keyset pagination only. Versioned opaque cursors bind position to a hash of query, filters, and ordering; `OFFSET` is not used.
- **ATS-PER-012:** Candidate search is case-insensitive substring matching over normalized name and email and is supported in PostgreSQL by `pg_trgm` GIN indexes.
- **ATS-PER-013:** Migrations are ordered, immutable, forward-only Kysely migrations, applied explicitly before HTTP startup. Seeds and fixtures never modify schema.
- **ATS-PER-014:** Applied migrations are never edited. Non-transactional database operations are isolated and declared; disposable databases are cleaned only by explicit reset.

### HTTP contract and security

- **ATS-HTTP-001:** Fastify exposes JSON resources under `/v1`, using camelCase, UUID IDs, RFC 3339 UTC timestamps, strict unknown-field rejection, and schemas generated from TypeBox.
- **ATS-HTTP-002:** The contract provides Job create/list/detail/update, Hiring Process and Evaluation Rubric replacement, and explicit open/close/reopen actions.
- **ATS-HTTP-003:** The contract provides Candidate create/list/detail/update and Application create/list/detail, move, hire, reject, withdraw, reopen, Evaluation submission, interview recording, and note creation.
- **ATS-HTTP-004:** Audit Entries have a read-only list endpoint. Credentials, permissions, and Actor administration have no HTTP interface.
- **ATS-HTTP-005:** Creations return `201`, representation, and `Location`; updates and transitions return `200` with current representations and newly created decision/history facts as applicable. There are no `DELETE` routes.
- **ATS-HTTP-006:** Partial updates accept only explicitly modeled fields and do not use JSON Patch, recursive merge, or implicit `null` semantics.
- **ATS-HTTP-007:** Lists accept opaque `cursor` and `limit`, defaulting to 20 and capped at 100, and return data with nullable `nextCursor` but no total count.
- **ATS-HTTP-008:** Job, Candidate, and Application lists sort by creation and ID descending. Audit lists sort by occurrence and operation ID descending. Cursor reuse with changed parameters is invalid.
- **ATS-HTTP-009:** Every `/v1` route requires an opaque bearer token whose hash is stored. A valid token resolves to one active Actor without revealing why an invalid credential failed.
- **ATS-HTTP-010:** Active Recruiters may perform every ATS operation. Each automation may perform only stable operation names in its allowlist.
- **ATS-HTTP-011:** Only automations may send `Delegated-Recruiter-Id`, which must identify an active Recruiter and never expands the automation's allowlist.
- **ATS-HTTP-012:** The server validates or generates a UUID `Correlation-Id` and always returns it. A valid optional `Causation-Id` identifies a prior Audit Entry. Commands reaching the application return `Operation-Id`, including domain rejections.
- **ATS-HTTP-013:** Every POST, PUT, and PATCH requires an Idempotency Key scoped to Actor for a guaranteed 24-hour window and bound to canonical method, route, and payload.
- **ATS-HTTP-014:** Exact idempotency replay returns original status, body, Correlation ID, Operation ID, and relevant headers without redispatch or another Audit Entry. Changed reuse and concurrent in-progress reuse return distinct conflicts.
- **ATS-HTTP-015:** Idempotency is coordinated transactionally with a stable Actor/key advisory lock. Crashes and infrastructure failures leave no definitive reusable result.
- **ATS-HTTP-016:** Existing-root HTTP mutations require a strong resource-specific `If-Match` ETag. Absence returns `428`; mismatch returns `412`.
- **ATS-HTTP-017:** Errors use RFC 9457 `application/problem+json` with stable code and correlation ID. Validation adds field errors; status mapping distinguishes invalid input, authentication, authorization, absence, conflict, missing precondition, and stale precondition.
- **ATS-HTTP-018:** OpenAPI 3.1 is generated from TypeBox and available without a Swagger UI.

### Operation, privacy, and demonstration

- **ATS-OPS-001:** Docker with Compose is the only host prerequisite. Development, verification, migration, seed, reset, and demo run in containers.
- **ATS-OPS-002:** The Dev Container reuses the Compose development service. Development uses mounted source and watch mode; demo uses an immutable image; verification uses isolated disposable PostgreSQL.
- **ATS-OPS-003:** The multi-stage image uses exactly pinned Node.js 24 Alpine and PostgreSQL images, installs with `npm ci`, runs the demo as non-root with a read-only filesystem, dropped capabilities, `no-new-privileges`, and minimal tmpfs.
- **ATS-OPS-004:** Configuration is validated before listening. Only the backend binds to `127.0.0.1:3000`; PostgreSQL stays on the internal network. Startup never resets or seeds data implicitly.
- **ATS-OPS-005:** Migration is a prerequisite task. The backend verifies database connectivity and expected schema version before becoming ready.
- **ATS-OPS-006:** Unauthenticated liveness reports process response only; readiness reports database and schema readiness without internal details.
- **ATS-OPS-007:** Fastify/Pino emits structured request logs with correlation and operation IDs when available. Credentials, sensitive headers, payloads, personal fields, and free text are redacted or omitted.
- **ATS-OPS-008:** SIGINT and SIGTERM stop new requests, drain in-flight work, close PostgreSQL, and exit within the Compose grace period.
- **ATS-PRV-001:** Every supported environment is restricted to synthetic data. The documentation clearly states that the backend is unsuitable for real personal data or regulatory compliance.
- **ATS-PRV-002:** Domain data remains identifiable for the life of the disposable environment. There is no selective delete, anonymization, or automatic domain-history retention policy.
- **ATS-PRV-003:** The only supported destructive cleanup is full environment reset. Idempotency records are automatically removed after their 24-hour guarantee.
- **ATS-DEMO-001:** Deterministic seed data covers Actors with distinct permissions, all Job Statuses, varied Application Stages and statuses, Evaluations and corrections, interviews, notes, decisions, transitions, and searchable Audit Entries.
- **ATS-DEMO-002:** An automated demonstration performs reset, migration, seed, and a complete hiring flow while proving authentication, optimistic concurrency, audit, and queries.

## Testing Decisions

- The primary test seam is the public application interface, `execute` and `query`. Tests assert only externally observable results: resources, versions, stable failures, immutable histories, audit effects, transaction rollback, pagination, and authorization context.
- One shared application contract suite runs unchanged against the in-memory and PostgreSQL adapters. Adapter-specific assertions may verify infrastructure guarantees, but may not redefine domain behavior.
- The secondary seam is Fastify request injection wired to the real application and PostgreSQL. HTTP tests cover transport-only behavior: authentication, allowlists, delegation, headers, strict schemas, status and response mapping, ETags, idempotency, cursor validation, RFC 9457 errors, and generated OpenAPI.
- Focused unit tests are reserved for pure rule matrices and codecs where isolation improves clarity, such as normalization, lifecycle transitions, cursor encoding, and ETag construction. Tests do not mock internal modules or private handlers.
- Integration tests use a real version-pinned PostgreSQL instance, never SQLite or mocked SQL. Each worker or test receives isolated disposable state, and all migrations are applied before use.
- Concurrency tests use separate connections, controlled barriers, and explicit synchronization points rather than sleeps. They verify the winner, the stable loser failure, persisted state, versions, history, and Audit Entries.
- Builders provide minimal valid objects with explicit overrides. Injected clocks and ID generators make ordering and identity deterministic. Tests never depend on global seed data.
- Migration verification applies the full forward-only path to an empty database. The operational verification also runs the documented reset, migrate, seed, and demo workflow.
- OpenAPI is validated from generated schemas, and documented request/response examples execute against the server.
- Every mandatory rule identifier in this specification must be referenced by at least one test name or metadata entry. An automated traceability gate fails when a rule has no associated test.
- Type checking, linting, all test suites, empty-database migration, OpenAPI validation, the demonstration flow, and complete rule traceability are release gates. Line and branch coverage are diagnostic only and have no arbitrary acceptance percentage.

## Out of Scope

- Implementing, orchestrating, or comparing intelligent-agent architectures.
- Persisting prompts, model identifiers, token usage, LLM traces, or experiment-specific concepts.
- Automatically aggregating Evaluations, selecting a winning assessment, moving Applications, or making hiring decisions.
- Frontend applications, Candidate portal, Candidate authentication, and self-service flows.
- Multi-tenancy and access isolation between organizations.
- File upload, binary resume storage, PDF parsing, extraction, or Resume Snapshot replacement/versioning.
- Email, calendar, job-board, identity-provider, or other external integrations.
- Actor, token, credential, or permission administration through the initial HTTP API.
- Permanent deletion of Jobs, Candidates, Applications, or immutable history.
- Real personal data, production privacy compliance, data-subject requests, legal retention, selective deletion, or anonymization.
- Production infrastructure, public networking, TLS, reverse proxy, cloud deployment, Kubernetes, Helm, backups, disaster recovery, distributed tracing, dashboards, SLOs, load targets, and benchmarks.
- Safe backward migrations over retained data.

## Further Notes

- Canonical domain terms are Actor, Recruiter, Candidate, Job, Job Status, Application, Resume Snapshot, Hiring Process, Stage, Application Status, Stage Transition, Evaluation Rubric, Criterion, Evaluation, Recommendation, Interview Record, Interview Participant Snapshot, Application Note, and Application Decision.
- “User,” “agent,” “caller,” “Applicant,” “vacancy,” “pipeline,” “status” as a synonym for Stage, “scorecard,” and “CV file” should not replace the canonical terms in domain-facing code or documentation.
- Existing Bun- and Ollama-oriented scaffolding predates these decisions and does not constrain the implementation. The implementation must converge on the stack and operation described here.
- The backend exposes generic facts for later academic analysis; metric calculation and experimental interpretation remain external consumers of the ATS.
