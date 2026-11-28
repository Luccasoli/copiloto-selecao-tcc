import { createFileRoute } from "@tanstack/react-router";
import { PortalShell } from "@/components/ats/PortalShell";

export const Route = createFileRoute("/job-templates")({
  head: () => ({
    meta: [
      { title: "Modelos · ATS Portal do recrutador" },
      {
        name: "description",
        content: "Catálogo de modelos de vaga: agregados reutilizáveis para materializar vagas.",
      },
      { property: "og:title", content: "Modelos · ATS Portal do recrutador" },
      {
        property: "og:description",
        content: "Catálogo de blueprints para materializar vagas no Portal do recrutador.",
      },
    ],
  }),
  component: PortalShell,
});
