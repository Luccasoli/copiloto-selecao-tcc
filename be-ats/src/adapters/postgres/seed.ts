import { createHash, randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";

import { loadRuntimeConfig } from "../../bootstrap/config.js";
import type { AtsApplication } from "../../application/ats-application.js";
import {
  isApplicationRepresentation,
  isEvaluationRepresentation,
  isJobRepresentation,
  isJobTemplateRepresentation,
  isMoveApplicationRepresentation,
  isApplicationStatusChangeRepresentation,
} from "../../application/ats-application.js";
import type {
  ApplicationRepresentation,
  EvaluationRepresentation,
  JobRepresentation,
  JobTemplateRepresentation,
  MoveApplicationRepresentation,
  ApplicationStatusChangeRepresentation,
} from "../../application/contracts/commands.js";
import {
  createSeedIdGenerator,
  SEED_AUTOMATION,
  SEED_CLOCK,
  SEED_INACTIVE_RECRUITER,
  SEED_JOB_CREATION_COPILOT,
  SEED_SELECTION_COPILOT,
  SEED_PORTAL,
  SEED_RECRUITER_ADA,
  SEED_RECRUITER_BEN,
} from "../../demo/seed-constants.js";
import {
  OPEN_ROLE_DEMO_COPY,
  OPEN_ROLE_DEMO_RUBRIC,
  OPEN_ROLE_DEMO_TITLE,
  OPEN_ROLE_SCREENING_QUESTIONS,
  OPEN_ROLE_SEED_APPLICATIONS,
  resumeSnapshotForProfile,
  screeningAnswersForOpenRoleDemo,
  type SeedCandidateProfile,
} from "../../demo/seed-fixtures.js";
import { createPostgresDatabase, type AtsDatabase } from "./database.js";
import { createPostgresAtsHarness } from "./harness.js";
import { withMandatoryJobSectionsComplete } from "../../domain/jobs/job.js";

export interface SeedSummary {
  recruiterAdaId: string;
  recruiterBenId: string;
  automationId: string;
  portalId: string;
  jobCreationCopilotId: string;
  selectionCopilotId: string;
  inactiveRecruiterId: string;
  draftJobId: string;
  openJobId: string;
  closedJobId: string;
  jobTemplateId: string;
  /** Caso A (casey): critério de entrevista sem trecho no currículo. */
  evidenceGapApplicationId: string;
  /** Caso B (morgan): conflito triagem vs currículo. */
  screeningConflictApplicationId: string;
  hiredApplicationId: string;
  rejectedApplicationId: string;
  withdrawnApplicationId: string;
  auditEntryCount: number;
}

export class SeedError extends Error {
  public override readonly name = "SeedError";
}

type SeedScreeningAnswer =
  | { questionId: string; optionId: string }
  | { questionId: string; text: string };

function fingerprintFor(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

function asJob(value: unknown): JobRepresentation {
  if (!isJobRepresentation(value as JobRepresentation)) {
    throw new SeedError("expected JobRepresentation");
  }
  return value as JobRepresentation;
}

function asJobTemplate(value: unknown): JobTemplateRepresentation {
  if (!isJobTemplateRepresentation(value as JobTemplateRepresentation)) {
    throw new SeedError("expected JobTemplateRepresentation");
  }
  return value as JobTemplateRepresentation;
}

function asApplication(value: unknown): ApplicationRepresentation {
  if (!isApplicationRepresentation(value as ApplicationRepresentation)) {
    throw new SeedError("expected ApplicationRepresentation");
  }
  return value as ApplicationRepresentation;
}

function asMove(value: unknown): MoveApplicationRepresentation {
  if (!isMoveApplicationRepresentation(value as MoveApplicationRepresentation)) {
    throw new SeedError("expected MoveApplicationRepresentation");
  }
  return value as MoveApplicationRepresentation;
}

function asStatus(
  value: unknown,
): ApplicationStatusChangeRepresentation {
  if (
    !isApplicationStatusChangeRepresentation(
      value as ApplicationStatusChangeRepresentation,
    )
  ) {
    throw new SeedError("expected ApplicationStatusChangeRepresentation");
  }
  return value as ApplicationStatusChangeRepresentation;
}

function asEvaluation(value: unknown): EvaluationRepresentation {
  if (!isEvaluationRepresentation(value as EvaluationRepresentation)) {
    throw new SeedError("expected EvaluationRepresentation");
  }
  return value as EvaluationRepresentation;
}

function requireSucceeded(
  label: string,
  result: Awaited<ReturnType<AtsApplication["execute"]>>,
): unknown {
  if (result.outcome !== "succeeded") {
    throw new SeedError(
      `${label} failed: ${result.outcome}${
        "code" in result ? ` (${result.code})` : ""
      }`,
    );
  }
  return result.value;
}

function executeContext(
  actor: { id: string; type: "recruiter" | "automation"; displayName: string; active: boolean; allowedOperations: readonly string[] },
  key: string,
  command: unknown,
) {
  return {
    actor: {
      id: actor.id,
      type: actor.type,
      displayName: actor.displayName,
      active: actor.active,
      allowedOperations: [...actor.allowedOperations],
    },
    correlationId: randomUUID(),
    idempotency: {
      key,
      fingerprint: fingerprintFor(command),
    },
  };
}

async function configureOpenJob(
  harness: ReturnType<typeof createPostgresAtsHarness>,
  actor: Awaited<ReturnType<ReturnType<typeof createPostgresAtsHarness>["provisionActor"]>>,
  title: string,
  options?: { selectionLlmDemo?: boolean },
): Promise<JobRepresentation> {
  const createCommand = {
    type: "createJob" as const,
    title,
  };
  const created = asJob(
    requireSucceeded(
      `createJob:${title}`,
      await harness.application.execute(
        createCommand,
        executeContext(actor, `seed-create-${title}`, createCommand),
      ),
    ),
  );

  const stages = created.hiringProcess.stages;
  const screening = stages[0];
  const interview = stages[1];
  const offer = stages[2];
  if (
    screening === undefined ||
    interview === undefined ||
    offer === undefined
  ) {
    throw new SeedError("default hiring process missing stages");
  }

  const rubric = options?.selectionLlmDemo ? OPEN_ROLE_DEMO_RUBRIC : null;

  const rubricCommand = {
    type: "reconfigureEvaluationRubric" as const,
    jobId: created.id,
    expectedVersion: created.version,
    stages: [
      {
        stageId: screening.id,
        criteria: [
          {
            name: rubric?.screening.name ?? "Alinhamento de triagem",
            description:
              rubric?.screening.description ?? "Critério sintético de triagem",
          },
        ],
      },
      {
        stageId: interview.id,
        criteria: [
          {
            name: rubric?.interview.name ?? "Profundidade na entrevista",
            description:
              rubric?.interview.description ?? "Critério sintético de entrevista",
          },
        ],
      },
      {
        stageId: offer.id,
        criteria: [
          {
            name: rubric?.offer.name ?? "Prontidão para oferta",
            description: rubric?.offer.description ?? "Critério sintético de oferta",
          },
        ],
      },
    ],
  };
  const withRubric = asJob(
    requireSucceeded(
      `rubric:${title}`,
      await harness.application.execute(
        rubricCommand,
        executeContext(actor, `seed-rubric-${title}`, rubricCommand),
      ),
    ),
  );

  await harness.transactions.run(async (uow) => {
    const job = await uow.jobs.getForUpdate(withRubric.id);
    if (job === null) {
      throw new SeedError(`Job not found after rubric: ${withRubric.id}`);
    }
    await uow.jobs.save(
      withMandatoryJobSectionsComplete(job, () => randomUUID()),
    );
  });

  let readyToOpen = withRubric;
  if (options?.selectionLlmDemo) {
    const roleDetailsCommand = {
      type: "updateJobRoleDetails" as const,
      jobId: withRubric.id,
      expectedVersion: withRubric.version,
      description: OPEN_ROLE_DEMO_COPY.description,
      responsibilities: OPEN_ROLE_DEMO_COPY.responsibilities,
      requirements: OPEN_ROLE_DEMO_COPY.requirements,
      niceToHaves: OPEN_ROLE_DEMO_COPY.niceToHaves,
    };
    readyToOpen = asJob(
      requireSucceeded(
        `roleDetails:${title}`,
        await harness.application.execute(
          roleDetailsCommand,
          executeContext(actor, `seed-role-${title}`, roleDetailsCommand),
        ),
      ),
    );

    const candidateFormCommand = {
      type: "updateJobCandidateForm" as const,
      jobId: readyToOpen.id,
      expectedVersion: readyToOpen.version,
      screeningQuestions: OPEN_ROLE_SCREENING_QUESTIONS.map((question) =>
        question.kind === "single_choice"
          ? {
              ...question,
              options: question.options.map((option) => ({ ...option })),
              passingOptionIds: [...(question.passingOptionIds ?? [])],
            }
          : { ...question },
      ),
    };
    readyToOpen = asJob(
      requireSucceeded(
        `candidateForm:${title}`,
        await harness.application.execute(
          candidateFormCommand,
          executeContext(actor, `seed-form-${title}`, candidateFormCommand),
        ),
      ),
    );
  }

  const openCommand = {
    type: "openJob" as const,
    jobId: readyToOpen.id,
    expectedVersion: readyToOpen.version,
  };
  return asJob(
    requireSucceeded(
      `openJob:${title}`,
      await harness.application.execute(
        openCommand,
        executeContext(actor, `seed-open-${title}`, openCommand),
      ),
    ),
  );
}

/**
 * Seeds a migrated, empty database with deterministic synthetic demo data.
 */
export async function seedDatabase(database: AtsDatabase): Promise<SeedSummary> {
  const existingActors = await database
    .selectFrom("actors")
    .select((eb) => eb.fn.countAll<string>().as("count"))
    .executeTakeFirstOrThrow();
  if (Number(existingActors.count) > 0) {
    throw new SeedError(
      "Refusing to seed a non-empty database; run reset and migrate first",
    );
  }

  let clock = SEED_CLOCK.getTime();
  const createId = createSeedIdGenerator(1);
  const harness = createPostgresAtsHarness(database, {
    createId,
    now: () => {
      clock += 1000;
      return new Date(clock);
    },
  });

  const ada = await harness.provisionActor({
    id: SEED_RECRUITER_ADA.id,
    type: "recruiter",
    displayName: SEED_RECRUITER_ADA.displayName,
    active: true,
    token: SEED_RECRUITER_ADA.token,
  });
  const ben = await harness.provisionActor({
    id: SEED_RECRUITER_BEN.id,
    type: "recruiter",
    displayName: SEED_RECRUITER_BEN.displayName,
    active: true,
    token: SEED_RECRUITER_BEN.token,
  });
  const automation = await harness.provisionActor({
    id: SEED_AUTOMATION.id,
    type: "automation",
    displayName: SEED_AUTOMATION.displayName,
    active: true,
    token: SEED_AUTOMATION.token,
    allowedOperations: [...SEED_AUTOMATION.allowedOperations],
  });
  const inactive = await harness.provisionActor({
    id: SEED_INACTIVE_RECRUITER.id,
    type: "recruiter",
    displayName: SEED_INACTIVE_RECRUITER.displayName,
    active: true,
    token: SEED_INACTIVE_RECRUITER.token,
  });
  const portal = await harness.provisionActor({
    id: SEED_PORTAL.id,
    type: "automation",
    displayName: SEED_PORTAL.displayName,
    active: true,
    token: SEED_PORTAL.token,
    allowedOperations: [...SEED_PORTAL.allowedOperations],
  });
  const jobCreationCopilot = await harness.provisionActor({
    id: SEED_JOB_CREATION_COPILOT.id,
    type: "automation",
    displayName: SEED_JOB_CREATION_COPILOT.displayName,
    active: true,
    token: SEED_JOB_CREATION_COPILOT.token,
    allowedOperations: [...SEED_JOB_CREATION_COPILOT.allowedOperations],
  });
  const selectionCopilot = await harness.provisionActor({
    id: SEED_SELECTION_COPILOT.id,
    type: "automation",
    displayName: SEED_SELECTION_COPILOT.displayName,
    active: true,
    token: SEED_SELECTION_COPILOT.token,
    allowedOperations: [...SEED_SELECTION_COPILOT.allowedOperations],
  });

  const draftCreate = {
    type: "createJob" as const,
    title: "Synthetic Draft Role",
  };
  const draftJob = asJob(
    requireSucceeded(
      "draft job",
      await harness.application.execute(
        draftCreate,
        executeContext(ada, "seed-draft-job", draftCreate),
      ),
    ),
  );

  const openJob = await configureOpenJob(
    harness,
    ada,
    OPEN_ROLE_DEMO_TITLE,
    { selectionLlmDemo: true },
  );

  const closedJob = await configureOpenJob(
    harness,
    ada,
    "Synthetic Closed Role",
  );
  const closeCommand = {
    type: "closeJob" as const,
    jobId: closedJob.id,
    expectedVersion: closedJob.version,
  };
  requireSucceeded(
    "closeJob",
    await harness.application.execute(
      closeCommand,
      executeContext(ada, "seed-close-job", closeCommand),
    ),
  );

  const templateCreate = {
    type: "createJobTemplate" as const,
    name: "Synthetic Job Template",
  };
  const jobTemplate = asJobTemplate(
    requireSucceeded(
      "job template",
      await harness.application.execute(
        templateCreate,
        executeContext(ada, "seed-job-template", templateCreate),
      ),
    ),
  );

  const candidatesByProfile = new Map<
    SeedCandidateProfile,
    { id: string; name: string; email: string }
  >();
  for (const [index, person] of OPEN_ROLE_SEED_APPLICATIONS.entries()) {
    const command = {
      type: "createCandidate" as const,
      name: person.name,
      email: person.email,
    };
    const result = requireSucceeded(
      `candidate:${person.name}`,
      await harness.application.execute(
        command,
        executeContext(ada, `seed-candidate-${String(index)}`, command),
      ),
    ) as { id: string };
    candidatesByProfile.set(person.profile, {
      id: result.id,
      name: person.name,
      email: person.email,
    });
  }

  const requireCandidate = (profile: SeedCandidateProfile) => {
    const candidate = candidatesByProfile.get(profile);
    if (candidate === undefined) {
      throw new SeedError(`candidate seed incomplete: ${profile}`);
    }
    return candidate;
  };

  async function createApplication(
    candidateId: string,
    jobId: string,
    key: string,
    resume: string,
    screeningAnswers: SeedScreeningAnswer[],
  ): Promise<ApplicationRepresentation> {
    const command = {
      type: "createApplication" as const,
      candidateId,
      jobId,
      resumeSnapshot: resume,
      screeningAnswers,
    };
    return asApplication(
      requireSucceeded(
        `application:${key}`,
        await harness.application.execute(
          command,
          executeContext(ada, key, command),
        ),
      ),
    );
  }

  const openJobAnswers = (profile: SeedCandidateProfile) =>
    screeningAnswersForOpenRoleDemo(openJob.screeningQuestions, profile);

  const applicationsByProfile = new Map<
    SeedCandidateProfile,
    ApplicationRepresentation
  >();
  for (const row of OPEN_ROLE_SEED_APPLICATIONS) {
    const candidate = requireCandidate(row.profile);
    const application = await createApplication(
      candidate.id,
      openJob.id,
      row.applicationKey,
      resumeSnapshotForProfile(row.profile),
      openJobAnswers(row.profile),
    );
    applicationsByProfile.set(row.profile, application);
  }

  const requireApplication = (profile: SeedCandidateProfile) => {
    const application = applicationsByProfile.get(profile);
    if (application === undefined) {
      throw new SeedError(`application seed incomplete: ${profile}`);
    }
    return application;
  };

  const rejectedApp = requireApplication("riley");
  const withdrawnApp = requireApplication("parker");
  const hiredApp = requireApplication("harper");

  const screeningStage = openJob.hiringProcess.stages[0];
  const interviewStage = openJob.hiringProcess.stages[1];
  const offerStage = openJob.hiringProcess.stages[2];
  if (
    screeningStage === undefined ||
    interviewStage === undefined ||
    offerStage === undefined
  ) {
    throw new SeedError("open job stages missing");
  }

  async function moveToStage(
    application: ApplicationRepresentation,
    stageId: string,
    key: string,
    justification: string,
  ): Promise<ApplicationRepresentation> {
    const command = {
      type: "moveApplication" as const,
      applicationId: application.id,
      expectedVersion: application.version,
      stageId,
      justification,
    };
    return asMove(
      requireSucceeded(
        key,
        await harness.application.execute(
          command,
          executeContext(ada, key, command),
        ),
      ),
    ).application;
  }

  // Move hired application through stages with decisions.
  let hired = await moveToStage(
    hiredApp,
    interviewStage.id,
    "seed-move-hired-interview",
    "Synthetic advance to interview.",
  );

  const openJobDetail = await harness.application.query(
    { type: "getJob", jobId: openJob.id },
    { actor: ada, correlationId: randomUUID() },
  );
  if (openJobDetail.outcome !== "succeeded") {
    throw new SeedError("getJob for open role failed");
  }
  const frozenOpen = asJob(openJobDetail.value);
  const interviewCriterion = frozenOpen.evaluationRubric.stages.find(
    (stage) => stage.stageId === interviewStage.id,
  )?.criteria[0];
  if (interviewCriterion === undefined) {
    throw new SeedError("interview criterion missing");
  }

  const firstEvalCommand = {
    type: "submitEvaluation" as const,
    applicationId: hired.id,
    expectedVersion: hired.version,
    recommendation: "yes" as const,
    responses: [
      {
        criterionId: interviewCriterion.id,
        score: 4,
        evidence: "Synthetic interview evidence.",
      },
    ],
  };
  const firstEval = asEvaluation(
    requireSucceeded(
      "first evaluation",
      await harness.application.execute(
        firstEvalCommand,
        executeContext(ada, "seed-eval-1", firstEvalCommand),
      ),
    ),
  );

  const correctionCommand = {
    type: "submitEvaluation" as const,
    applicationId: hired.id,
    expectedVersion: hired.version,
    recommendation: "strong_yes" as const,
    supersedesEvaluationId: firstEval.id,
    responses: [
      {
        criterionId: interviewCriterion.id,
        score: 5,
        evidence: "Corrected synthetic interview evidence.",
      },
    ],
  };
  requireSucceeded(
    "evaluation correction",
    await harness.application.execute(
      correctionCommand,
      executeContext(ada, "seed-eval-correction", correctionCommand),
    ),
  );

  const interviewCommand = {
    type: "recordInterview" as const,
    applicationId: hired.id,
    expectedVersion: hired.version,
    stageId: interviewStage.id,
    summary: "Synthetic interview summary for demonstration.",
    occurredAt: "2026-06-30T15:00:00.000Z",
    participants: [
      { name: "Harper Hired", role: "candidate" as const },
      {
        name: SEED_RECRUITER_ADA.displayName,
        role: "interviewer" as const,
        actorId: ada.id,
      },
      { name: "External Panelist", role: "other" as const },
    ],
  };
  requireSucceeded(
    "record interview",
    await harness.application.execute(
      interviewCommand,
      executeContext(ada, "seed-interview", interviewCommand),
    ),
  );

  const noteCommand = {
    type: "addApplicationNote" as const,
    applicationId: hired.id,
    expectedVersion: hired.version,
    stageId: interviewStage.id,
    text: "Synthetic collaboration note.",
  };
  requireSucceeded(
    "application note",
    await harness.application.execute(
      noteCommand,
      executeContext(ben, "seed-note", noteCommand),
    ),
  );

  const moveToOffer = {
    type: "moveApplication" as const,
    applicationId: hired.id,
    expectedVersion: hired.version,
    stageId: offerStage.id,
    justification: "Synthetic advance to offer.",
    citedEvaluationIds: [firstEval.id],
  };
  hired = asMove(
    requireSucceeded(
      "move hired to offer",
      await harness.application.execute(
        moveToOffer,
        executeContext(ada, "seed-move-hired-offer", moveToOffer),
      ),
    ),
  ).application;

  const hireCommand = {
    type: "hireApplication" as const,
    applicationId: hired.id,
    expectedVersion: hired.version,
    justification: "Synthetic hire decision.",
  };
  const hiredFinal = asStatus(
    requireSucceeded(
      "hire",
      await harness.application.execute(
        hireCommand,
        executeContext(ada, "seed-hire", hireCommand),
      ),
    ),
  ).application;

  const rejectCommand = {
    type: "rejectApplication" as const,
    applicationId: rejectedApp.id,
    expectedVersion: rejectedApp.version,
    justification: "Synthetic rejection decision.",
  };
  const rejectedFinal = asStatus(
    requireSucceeded(
      "reject",
      await harness.application.execute(
        rejectCommand,
        executeContext(ada, "seed-reject", rejectCommand),
      ),
    ),
  ).application;

  const withdrawCommand = {
    type: "withdrawApplication" as const,
    applicationId: withdrawnApp.id,
    expectedVersion: withdrawnApp.version,
  };
  const withdrawnFinal = asStatus(
    requireSucceeded(
      "withdraw",
      await harness.application.execute(
        withdrawCommand,
        executeContext(ada, "seed-withdraw", withdrawCommand),
      ),
    ),
  ).application;

  // Demo cases A/B: active applications left on Triagem (first stage).
  const demoApplications = new Map<
    "evidenceGap" | "screeningConflict",
    ApplicationRepresentation
  >();
  for (const row of OPEN_ROLE_SEED_APPLICATIONS) {
    if (row.demoCase === null) {
      continue;
    }
    demoApplications.set(row.demoCase, requireApplication(row.profile));
  }
  const evidenceGapFinal = demoApplications.get("evidenceGap");
  const screeningConflictFinal = demoApplications.get("screeningConflict");
  if (
    evidenceGapFinal === undefined ||
    screeningConflictFinal === undefined
  ) {
    throw new SeedError("demo case applications missing");
  }
  if (
    evidenceGapFinal.currentStageId !== screeningStage.id ||
    screeningConflictFinal.currentStageId !== screeningStage.id
  ) {
    throw new SeedError("demo case applications not on screening stage");
  }

  // One intentional rejection for searchable audit filters.
  const badOpen = {
    type: "openJob" as const,
    jobId: draftJob.id,
    expectedVersion: 999,
  };
  const rejectedOpen = await harness.application.execute(
    badOpen,
    executeContext(ada, "seed-rejected-open", badOpen),
  );
  if (rejectedOpen.outcome !== "rejected") {
    throw new SeedError("expected version-conflict rejection for audit demo");
  }

  await harness.deactivateActor(inactive.id);

  const auditEntryCount = await harness.countAuditEntries();

  return {
    recruiterAdaId: ada.id,
    recruiterBenId: ben.id,
    automationId: automation.id,
    portalId: portal.id,
    jobCreationCopilotId: jobCreationCopilot.id,
    selectionCopilotId: selectionCopilot.id,
    inactiveRecruiterId: inactive.id,
    draftJobId: draftJob.id,
    openJobId: openJob.id,
    closedJobId: closedJob.id,
    jobTemplateId: jobTemplate.id,
    evidenceGapApplicationId: evidenceGapFinal.id,
    screeningConflictApplicationId: screeningConflictFinal.id,
    hiredApplicationId: hiredFinal.id,
    rejectedApplicationId: rejectedFinal.id,
    withdrawnApplicationId: withdrawnFinal.id,
    auditEntryCount,
  };
}

async function run(): Promise<void> {
  const config = loadRuntimeConfig(process.env);
  const database = createPostgresDatabase(config.databaseUrl);

  try {
    const summary = await seedDatabase(database);
    console.info("Synthetic seed completed", summary);
  } finally {
    await database.destroy();
  }
}

const entryPoint = process.argv[1];
if (
  entryPoint !== undefined &&
  import.meta.url === pathToFileURL(entryPoint).href
) {
  run().catch((error: unknown) => {
    console.error("Seed failed", error);
    process.exitCode = 1;
  });
}
