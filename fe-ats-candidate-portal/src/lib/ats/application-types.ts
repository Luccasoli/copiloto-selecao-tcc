/** Domain types for candidate apply / my-applications (session identity). */

export type ScreeningQuestionKind = "free_text" | "single_choice";

export type ScreeningAnswerDraft = {
  questionId: string;
  value: string;
};

/** Read-model answer from Application representation (prompt + label snapshot). */
export type ScreeningAnswerValue = {
  questionId: string;
  prompt: string;
  /** Human-readable answer: free-text body or selected option label. */
  value: string;
};

export type ApplyQuestion =
  | {
      id: string;
      prompt: string;
      position: number;
      kind: "free_text";
    }
  | {
      id: string;
      prompt: string;
      position: number;
      kind: "single_choice";
      options: Array<{ id: string; label: string }>;
    };

/** Lean apply projection — title + redacted screening only. */
export type ApplyJob = {
  jobId: string;
  title: string;
  screening: ApplyQuestion[];
};

export type CandidateApplicationStatus = "active" | "hired" | "rejected" | "withdrawn";

/** Row for home list — Job title + status only (no resume/answers). */
export type CandidateApplicationListItem = {
  id: string;
  jobId: string;
  jobTitle: string;
  status: CandidateApplicationStatus;
  statusLabel: string;
  screeningKnockout: boolean;
};

export type CandidateApplication = {
  id: string;
  candidateId: string;
  jobId: string;
  jobTitle: string;
  resumeSnapshot: string;
  status: CandidateApplicationStatus;
  statusLabel: string;
  answers: ScreeningAnswerValue[];
  screeningKnockout: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
};
