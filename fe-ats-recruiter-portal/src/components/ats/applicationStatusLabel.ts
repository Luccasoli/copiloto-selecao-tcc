import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from "@/lib/ats/types";

export function applicationStatusLabel(status: string): string {
  if (status in APPLICATION_STATUS_LABELS) {
    return APPLICATION_STATUS_LABELS[status as ApplicationStatus];
  }
  return status;
}
