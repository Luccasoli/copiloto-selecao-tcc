import { createFileRoute } from "@tanstack/react-router";
import { PortalShell } from "@/components/ats/PortalShell";

export const Route = createFileRoute("/applications")({
  head: () => ({
    meta: [
      { title: "Inscrições · ATS Portal do recrutador" },
      {
        name: "description",
        content: "Todas as inscrições no Portal do recrutador, com filtros por vaga, status e etapa.",
      },
      { property: "og:title", content: "Inscrições · ATS Portal do recrutador" },
      { property: "og:description", content: "Lista global de inscrições com filtros." },
    ],
  }),
  component: PortalShell,
});
