import { createFileRoute, redirect } from "@tanstack/react-router";

// The Recruiter Portal always lands on the Jobs list.
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/jobs" });
  },
});
