import { JOB_STATUS_LABELS, type JobStatus } from "@/lib/ats/types";
import { cn } from "@/lib/utils";

const DOT: Record<JobStatus, string> = {
  draft: "bg-warning",
  open: "bg-success",
  closed: "bg-muted-foreground/40",
};

/** Status oficial da vaga como ponto + rótulo. */
export function StatusPill({ status }: { status: JobStatus }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-muted-foreground">
      <span className={cn("h-1.5 w-1.5 rounded-full", DOT[status])} aria-hidden />
      {JOB_STATUS_LABELS[status]}
    </span>
  );
}
