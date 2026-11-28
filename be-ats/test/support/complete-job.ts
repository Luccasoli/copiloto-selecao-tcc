import { createHash, randomUUID } from "node:crypto";

import type { TransactionManager } from "../../src/application/persistence/unit-of-work.js";
import {
  withMandatoryJobSectionsComplete,
  type Job,
} from "../../src/domain/jobs/job.js";

export function fingerprintFor(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

/** Load a stored draft Job, fill mandatory Job Sections, persist, return domain Job. */
export async function completeStoredDraftJob(input: {
  transactions: TransactionManager;
  jobId: string;
  createId?: () => string;
}): Promise<Job> {
  const createId = input.createId ?? (() => randomUUID());
  return input.transactions.run(async (uow) => {
    const job = await uow.jobs.getForUpdate(input.jobId);
    if (job === null) {
      throw new Error(`Job not found: ${input.jobId}`);
    }
    const complete = withMandatoryJobSectionsComplete(job, createId);
    await uow.jobs.save(complete);
    return complete;
  });
}
