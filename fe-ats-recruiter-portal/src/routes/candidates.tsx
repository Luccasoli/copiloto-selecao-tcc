import { createFileRoute } from "@tanstack/react-router";
import { PortalShell } from "@/components/ats/PortalShell";

export const Route = createFileRoute("/candidates")({
  head: () => ({
    meta: [
      { title: "Candidatos · ATS Portal do recrutador" },
      { name: "description", content: "Candidatos cadastrados no Portal do recrutador." },
      { property: "og:title", content: "Candidatos · ATS Portal do recrutador" },
      { property: "og:description", content: "Gerencie candidatos e suas inscrições." },
    ],
  }),
  component: PortalShell,
});
