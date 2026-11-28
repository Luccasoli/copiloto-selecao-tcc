import { createFileRoute } from "@tanstack/react-router";
import { PortalShell } from "@/components/ats/PortalShell";
import { getDemoActorId } from "@/lib/ats/demo-actor";
import { ensureJobsList } from "@/lib/ats/job-queries";

export const Route = createFileRoute("/jobs")({
  loader: async ({ context: { queryClient } }) => {
    await ensureJobsList(queryClient, getDemoActorId());
  },
  head: () => ({
    meta: [
      { title: "Vagas · ATS Portal do recrutador" },
      {
        name: "description",
        content: "Lista de vagas no Portal do recrutador com filtros por status.",
      },
      { property: "og:title", content: "Vagas · ATS Portal do recrutador" },
      {
        property: "og:description",
        content: "Gerencie vagas, seções e o processo seletivo.",
      },
    ],
  }),
  component: PortalShell,
});
