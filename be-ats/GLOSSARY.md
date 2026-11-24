# Simplified ATS

An academic applicant tracking system that manages hiring work while providing a stable backend foundation for later experiments with intelligent-agent architectures.

## Language

**Actor**:
The persistent identity that initiates an ATS action, either a Recruiter or an automation. An automation may act on behalf of a Recruiter, but its own identity remains the technical author of the action.
_Avoid_: User, agent, caller

**Recruiter**:
An authenticated operator who manages jobs, candidates, applications, and selection processes for the single organization represented by the system.
_Avoid_: Administrator, hiring user

**Candidate**:
A person who may participate in one or more selection processes. A Candidate has its own identity and editable current name and email; the email is normalized and unique across the organization, while names do not establish identity. Corrections do not alter existing Applications or Resume Snapshots. A Candidate is a persistent domain record, not an Actor, and is not permanently deleted in the initial backend.
_Avoid_: Applicant, user, Candidate Actor

**Candidate Access Session**:
A time-bounded proof that someone controls a Candidate's email, authorizing candidate-facing reads and writes scoped to that Candidate without making the Candidate an Actor. Portal mutations still record a system or automation Actor as the technical author of the action.
_Avoid_: Candidate login, Candidate account, portal user, applicant auth

**Job**:
An employment opportunity for which the organization receives and evaluates candidates. Its fields are organized into Job Sections; a draft may exist while sections are still incomplete. It remains as a historical record after closing and is not permanently deleted.
_Avoid_: Vacancy, position, opening

**Job Section**:
A named grouping of Job fields used to organize creation and report completeness toward opening: Basics, Role details, Location & work mode, Compensation, Requisition, Hiring team, Candidate form, Hiring Process, and Evaluation Rubric. Sections do not impose fill order, are not a separate aggregate, and are not Stages. Non-process sections remain editable after the Job opens, without clearing mandatory fields.
_Avoid_: Draft Section, Stage, wizard step, form page

**Job Status**:
The lifecycle state of a Job: draft, open, or closed. Its transitions are draft → open and open ↔ closed; a Job never returns to draft. Opening requires every mandatory field across all Job Sections to be complete. Closing a Job prevents new Applications but does not terminate or freeze existing ones, while reopening it permits new Applications again.
_Avoid_: Publication status, Stage

**Job Template**:
A reusable blueprint that holds the same nine Job Sections as a Job and from which a new draft Job can be created by copy. It has its own catalog name, distinct from a Job's title. It is not a Job, has no Job Status, does not receive Applications, may be incomplete, and remains independently editable after Jobs have been created from it.
_Avoid_: Frozen Job, vacancy template, scorecard template

**Screening Question**:
A persistently identified prompt on a Job's Candidate form Job Section, with a non-empty prompt, a position among that Job's questions, and a kind of free_text or single_choice (single_choice carries ordered options with stable ids and may be eliminatory with an explicit passing option id set). Screening Questions are optional for Job open completeness. Creating an Application requires one answer per Screening Question on that Job; answers are stored immutably with the Application as a Screening Answer Snapshot (prompt and, for single_choice, option label), independent of later Candidate Form edits.
_Avoid_: Application question, survey item, Criterion

**Application**:
A Candidate's persistent participation in the selection process for one Job. It may be created only for an open Job, with a non-empty Resume Snapshot and answers to that Job's Screening Questions, and is placed at the first Stage of that Job's Hiring Process (this initial placement is not a Stage Transition). It starts active when screening passes, or rejected when an eliminatory answer fails; at most one Application exists for a given Candidate and Job, including any reopening or renewed consideration, and it is never permanently deleted.
_Avoid_: Submission, candidacy

**Resume Snapshot**:
The immutable, non-blank textual resume content captured when an Application is created and preserved as the exact material initially evaluated in that selection process. Candidate changes do not alter it, and the initial backend does not replace or version it.
_Avoid_: Candidate resume, CV file

**Screening Answer Snapshot**:
The immutable screening answers captured when an Application is created: each answer keeps the question id used at create plus a snapshot of that question's prompt, and for single-choice answers the selected option id plus that option's label. Later Candidate Form edits or reminted question ids do not rewrite these answers; readers must not join answers to the Job's current Screening Questions for historical prompt/label text.
_Avoid_: Live form join, mutable answer label

**Hiring Process**:
The ordered evaluation workflow that belongs exclusively to one Job. It is created with that Job, has no independent lifecycle, and cannot be shared or transferred. It begins with Screening, Interview, and Offer, in that order. Its Stages may be configured until the Job receives its first Application, after which its structure is permanently frozen.
_Avoid_: Pipeline, funnel

**Stage**:
A persistently identified, named, ordered evaluation step within a Hiring Process. A process always has at least one Stage, and Stage names are non-empty and unique within it after normalizing case and surrounding whitespace. Renaming or reordering does not change a Stage's identity.
_Avoid_: Phase, column, status

**Application Status**:
The lifecycle state of an Application: active, hired, rejected, or withdrawn. An active Application may enter any terminal state from any Stage, and any terminal state may be explicitly reopened as active without changing its current Stage. Only active Applications may change Stage. It is distinct from the Application's current Stage and does not depend on it.
_Avoid_: Stage, outcome

**Stage Transition**:
An immutable record that an active Application moved between two distinct Stages of its Job's Hiring Process, including when it happened and who or what initiated it. Movement may advance, skip, or return to a Stage; initial placement is not a transition.
_Avoid_: Status change, movement

**Evaluation Rubric**:
The frozen evaluation framework of a Job, made of ordered Criteria assigned to its Stages so every Application is considered against the same expectations.
_Avoid_: Scorecard template, evaluation form

**Criterion**:
A persistently identified expectation within an Evaluation Rubric that an Evaluation answers with a score and textual evidence.
_Avoid_: Question, metric

**Evaluation**:
An immutable, attributable assessment of an Application at its current Stage, containing one response per applicable Criterion and an overall Recommendation. A later Evaluation may explicitly supersede an earlier one by the same author without erasing it.
_Avoid_: Scorecard, review, feedback

**Recommendation**:
The non-binding overall opinion recorded by an Evaluation as strong no, no, yes, or strong yes; it never changes an Application by itself.
_Avoid_: Application Status, decision

**Interview Record**:
An immutable account of an interview for an Application at a Stage, preserving its participants, summary, reported occurrence time, and system recording time.
_Avoid_: Calendar event, interview schedule

**Interview Participant Snapshot**:
An immutable record of a named participant and their role in an Interview Record. It may reference a known Recruiter Actor, but preserves the participant's name and role as recorded so later Actor changes do not rewrite history and external participants do not require Actor identities.
_Avoid_: Interview Actor, attendee account

**Application Note**:
An immutable shared annotation that adds context to an Application without evaluating it or changing its lifecycle.
_Avoid_: Private note, comment

**Application Decision**:
An immutable justification for a change to an Application's Stage or Status, optionally citing the Evaluations considered. Most decisions record an explicit Actor action; create-time screening knockout is the narrow exception that records a deterministic system-initiated reject (`screening_knockout`) when an eliminatory answer fails.
_Avoid_: Recommendation, automatic action (except screening knockout at create)
