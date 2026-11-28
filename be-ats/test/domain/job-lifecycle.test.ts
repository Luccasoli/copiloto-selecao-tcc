import { describe, expect, it } from "vitest";

import {
  closeJob,
  createDraftJob,
  openJob,
  reopenJob,
  updateJobDetails,
  withMandatoryJobSectionsComplete,
  type Job,
} from "../../src/domain/jobs/job.js";

const FIXED_NOW = new Date("2026-07-18T13:00:00.000Z");
const LATER = new Date("2026-07-18T14:00:00.000Z");

function sequentialIds(ids: string[]): () => string {
  let next = 0;
  return () => {
    const id = ids[next];
    if (id === undefined) {
      throw new Error("exhausted deterministic ids");
    }
    next += 1;
    return id;
  };
}

function draftJob(): Job {
  const createId = sequentialIds([
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
    "44444444-4444-4444-8444-444444444444",
    "55555555-5555-4555-8555-555555555555",
    "66666666-6666-4666-8666-666666666666",
  ]);
  const created = createDraftJob({
    title: "Staff Engineer",
    createId,
    now: () => FIXED_NOW,
  });
  if (!created.ok) {
    throw new Error("expected draft Job");
  }
  return withMandatoryJobSectionsComplete(created.job, createId);
}

describe("Job Status transitions [ATS-DOM-004]", () => {
  it("opens a draft Job, closes an open Job, and reopens a closed Job", () => {
    const draft = draftJob();

    const opened = openJob({
      job: draft,
      expectedVersion: 1,
      now: () => LATER,
    });
    expect(opened).toEqual({
      ok: true,
      job: {
        ...draft,
        status: "open",
        version: 2,
        updatedAt: LATER,
      },
    });
    if (!opened.ok) {
      throw new Error("expected open");
    }

    const closed = closeJob({
      job: opened.job,
      expectedVersion: 2,
      now: () => LATER,
    });
    expect(closed).toMatchObject({
      ok: true,
      job: { status: "closed", version: 3 },
    });
    if (!closed.ok) {
      throw new Error("expected close");
    }

    const reopened = reopenJob({
      job: closed.job,
      expectedVersion: 3,
      now: () => LATER,
    });
    expect(reopened).toMatchObject({
      ok: true,
      job: { status: "open", version: 4 },
    });
  });

  it("rejects invalid and repeated transitions", () => {
    const draft = draftJob();

    expect(
      closeJob({ job: draft, expectedVersion: 1, now: () => LATER }),
    ).toEqual({ ok: false, code: "invalid_status_transition" });
    expect(
      reopenJob({ job: draft, expectedVersion: 1, now: () => LATER }),
    ).toEqual({ ok: false, code: "invalid_status_transition" });

    const opened = openJob({
      job: draft,
      expectedVersion: 1,
      now: () => LATER,
    });
    if (!opened.ok) {
      throw new Error("expected open");
    }

    expect(
      openJob({ job: opened.job, expectedVersion: 2, now: () => LATER }),
    ).toEqual({ ok: false, code: "invalid_status_transition" });
  });

  it("rejects stale expectedVersion before applying a transition", () => {
    const draft = draftJob();
    expect(
      openJob({ job: draft, expectedVersion: 2, now: () => LATER }),
    ).toEqual({ ok: false, code: "version_conflict" });
  });
});

describe("updateJobDetails", () => {
  it("updates title and description in any Job Status without changing process identity", () => {
    const draft = draftJob();
    const stageIds = draft.stages.map((stage) => stage.id);

    const updatedDraft = updateJobDetails({
      job: draft,
      expectedVersion: 1,
      title: "Principal Engineer",
      description: "Lead the ATS backend.",
      now: () => LATER,
    });
    expect(updatedDraft).toMatchObject({
      ok: true,
      job: {
        title: "Principal Engineer",
        description: "Lead the ATS backend.",
        status: "draft",
        version: 2,
        stages: draft.stages,
      },
    });

    const opened = openJob({
      job: draft,
      expectedVersion: 1,
      now: () => LATER,
    });
    if (!opened.ok) {
      throw new Error("expected open");
    }
    const updatedOpen = updateJobDetails({
      job: opened.job,
      expectedVersion: 2,
      title: "Open title",
      description: "Open description",
      now: () => LATER,
    });
    expect(updatedOpen).toMatchObject({
      ok: true,
      job: { status: "open", version: 3, title: "Open title" },
    });
    if (!updatedOpen.ok) {
      throw new Error("expected update");
    }
    expect(updatedOpen.job.stages.map((stage) => stage.id)).toEqual(stageIds);

    const closed = closeJob({
      job: opened.job,
      expectedVersion: 2,
      now: () => LATER,
    });
    if (!closed.ok) {
      throw new Error("expected close");
    }
    const updatedClosed = updateJobDetails({
      job: closed.job,
      expectedVersion: 3,
      title: "Closed title",
      description: "Closed description",
      now: () => LATER,
    });
    expect(updatedClosed).toMatchObject({
      ok: true,
      job: { status: "closed", version: 4, title: "Closed title" },
    });
  });

  it("rejects blank title or description and version conflicts", () => {
    const draft = draftJob();
    expect(
      updateJobDetails({
        job: draft,
        expectedVersion: 1,
        title: "   ",
        description: "ok",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "invalid_input" });
    expect(
      updateJobDetails({
        job: draft,
        expectedVersion: 99,
        title: "ok",
        description: "ok",
        now: () => LATER,
      }),
    ).toEqual({ ok: false, code: "version_conflict" });
  });
});
