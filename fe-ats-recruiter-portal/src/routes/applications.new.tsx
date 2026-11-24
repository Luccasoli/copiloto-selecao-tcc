import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useApplicationCommands } from "@/lib/ats/application-commands";
import { useCandidatesQuery } from "@/lib/ats/candidate-hooks";
import { useJobQuery, useJobsQuery } from "@/lib/ats/job-hooks";
import {
  APPLICATION_STATUS_LABELS,
  JOB_STATUS_LABELS,
  type ScreeningAnswer,
} from "@/lib/ats/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";

type Search = { jobId?: string; candidateId?: string };

export const Route = createFileRoute("/applications/new")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    jobId: typeof s.jobId === "string" ? s.jobId : undefined,
    candidateId: typeof s.candidateId === "string" ? s.candidateId : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Nova inscrição · ATS Portal do recrutador" },
      {
        name: "description",
        content: "Crie uma nova inscrição vinculando um candidato a uma vaga aberta.",
      },
      { property: "og:title", content: "Nova inscrição · ATS Portal do recrutador" },
      {
        property: "og:description",
        content: "Fluxo de criação de inscrição no Portal do recrutador.",
      },
    ],
  }),
  component: NewApplicationPage,
});

function NewApplicationPage() {
  const search = useSearch({ from: "/applications/new" });
  const navigate = useNavigate();
  const { candidates } = useCandidatesQuery();
  const { createApplication } = useApplicationCommands();
  const { jobs } = useJobsQuery();

  const openJobs = useMemo(() => jobs.filter((j) => j.status === "open"), [jobs]);

  const [jobId, setJobId] = useState<string>(search.jobId ?? "");
  const [candidateId, setCandidateId] = useState<string>(search.candidateId ?? "");
  const [resumeSnapshot, setResumeSnapshot] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const { data: job } = useJobQuery(jobId);
  const questions = useMemo(
    () => (job ? [...job.screeningQuestions].sort((a, b) => a.position - b.position) : []),
    [job],
  );

  useEffect(() => {
    if (jobId && jobs.length > 0) {
      const selected = jobs.find((j) => j.id === jobId);
      if (!selected || selected.status !== "open") {
        setJobId("");
      }
    }
  }, [jobs, jobId]);

  // Reset answers when job changes
  useEffect(() => {
    setAnswers({});
  }, [jobId]);

  if (openJobs.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl">Nova inscrição</h1>
        <div className="paper-panel p-6 text-sm text-muted-foreground">
          Não há vagas com status{" "}
          <span className="font-medium text-foreground">{JOB_STATUS_LABELS.open.toLowerCase()}</span>{" "}
          no momento. Abra uma vaga para poder criar inscrições.
        </div>
        <Link to="/jobs" className="text-sm hover:underline">
          ← Voltar para vagas
        </Link>
      </div>
    );
  }

  const canSubmit =
    !!jobId &&
    !!candidateId &&
    resumeSnapshot.trim().length > 0 &&
    questions.every((q) => {
      const v = answers[q.id];
      if (!v) return false;
      if (q.kind === "free_text") return v.trim().length > 0;
      return q.options.some((o) => o.id === v);
    });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!job || !canSubmit || submitting) return;
    setSubmitting(true);

    const screeningAnswers: ScreeningAnswer[] = questions.map((q) => {
      const v = answers[q.id];
      if (q.kind === "free_text") {
        return { questionId: q.id, text: v };
      }
      return { questionId: q.id, optionId: v };
    });

    const res = await createApplication({
      candidateId,
      jobId: job.id,
      resumeSnapshot: resumeSnapshot.trim(),
      screeningAnswers,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    if (res.knockedOut) {
      toast.success(
        `Inscrição criada com eliminação na triagem — status ${APPLICATION_STATUS_LABELS.rejected}.`,
      );
    } else {
      toast.success("Inscrição criada com sucesso.");
    }
    navigate({
      to: "/applications/$applicationId",
      params: { applicationId: res.application.id },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl">Nova inscrição</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vincule um candidato a uma vaga {JOB_STATUS_LABELS.open.toLowerCase()}, capture o snapshot
          do currículo e responda às perguntas de triagem configuradas.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="paper-panel space-y-4 p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Vaga</Label>
              <Select value={jobId} onValueChange={setJobId}>
                <SelectTrigger>
                  <SelectValue
                    placeholder={`Selecione uma vaga ${JOB_STATUS_LABELS.open.toLowerCase()}`}
                  />
                </SelectTrigger>
                <SelectContent>
                  {openJobs.map((j) => (
                    <SelectItem key={j.id} value={j.id}>
                      {j.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Apenas vagas com status {JOB_STATUS_LABELS.open.toLowerCase()} aparecem aqui.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Candidato</Label>
              {candidates.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  Nenhum candidato cadastrado.{" "}
                  <Link to="/candidates" className="font-medium text-foreground hover:underline">
                    Criar candidato
                  </Link>
                </div>
              ) : (
                <Select value={candidateId} onValueChange={setCandidateId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um candidato" />
                  </SelectTrigger>
                  <SelectContent>
                    {candidates.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} — {c.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <p className="text-xs text-muted-foreground">
                <Link to="/candidates" className="hover:underline">
                  Gerenciar candidatos →
                </Link>
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="resume">Snapshot do currículo</Label>
            <Textarea
              id="resume"
              value={resumeSnapshot}
              onChange={(e) => setResumeSnapshot(e.target.value)}
              rows={6}
              placeholder="Cole aqui o resumo do currículo do candidato no momento da inscrição."
              required
            />
            <p className="text-xs text-muted-foreground">
              Este snapshot é imutável após a criação da inscrição.
            </p>
          </div>
        </section>

        <section className="paper-panel space-y-4 p-6">
          <div>
            <h2 className="text-lg font-medium">Perguntas de triagem</h2>
            <p className="text-xs text-muted-foreground">
              {job
                ? questions.length === 0
                  ? "Esta vaga não tem perguntas de triagem configuradas."
                  : `Responda todas as ${questions.length} perguntas na ordem definida pela vaga.`
                : "Selecione uma vaga para carregar as perguntas."}
            </p>
          </div>

          {questions.map((q, idx) => (
            <div
              key={q.id}
              className="space-y-2 border-t border-border/50 pt-4 first:border-0 first:pt-0"
            >
              <div className="text-sm font-medium">
                <span className="text-muted-foreground">{idx + 1}.</span> {q.prompt}
              </div>
              {q.kind === "free_text" ? (
                <Textarea
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  rows={3}
                  required
                />
              ) : (
                <RadioGroup
                  value={answers[q.id] ?? ""}
                  onValueChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
                >
                  {q.options.map((opt) => (
                    <div key={opt.id} className="flex items-center gap-2">
                      <RadioGroupItem id={`${q.id}-${opt.id}`} value={opt.id} />
                      <Label htmlFor={`${q.id}-${opt.id}`} className="font-normal">
                        {opt.label}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              )}
            </div>
          ))}
        </section>

        <div className="flex items-center justify-between">
          <Link to="/applications" className="text-sm text-muted-foreground hover:underline">
            ← Cancelar
          </Link>
          <Button type="submit" disabled={!canSubmit || submitting}>
            {submitting ? "Criando…" : "Criar inscrição"}
          </Button>
        </div>
      </form>
    </div>
  );
}
