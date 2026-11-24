import type { ApplicationStatus } from "@/lib/ats/types";
import { APPLICATION_STATUS_LABELS } from "@/lib/ats/types";
import { cn } from "@/lib/utils";

/** Mantido pelo nome: agora é o mesmo ponto + rótulo de `ApplicationStatusDot`. */
export function ApplicationStatusPill({ status }: { status: ApplicationStatus }) {
  return <ApplicationStatusDot status={status} />;
}

const STATUS_DOT: Record<ApplicationStatus, string> = {
  active: "bg-success",
  hired: "bg-primary",
  rejected: "bg-destructive",
  withdrawn: "bg-muted-foreground/40",
};

/** Status oficial do ATS como ponto + rótulo (menos ruído que a pílula em caixa alta). */
export function ApplicationStatusDot({ status }: { status: ApplicationStatus }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-muted-foreground">
      <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT[status])} aria-hidden />
      {APPLICATION_STATUS_LABELS[status]}
    </span>
  );
}
