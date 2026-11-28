import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Trash2, Plus, ArrowUp, ArrowDown } from "lucide-react";

import type {
  JobTemplate,
  ScreeningOption,
  ScreeningQuestionKind,
  SectionKey,
  SingleChoiceScreeningQuestion,
} from "@/lib/ats/types";
import { SECTION_LABELS } from "@/lib/ats/types";
import { useTemplateCommands } from "@/lib/ats/template-commands";
import { ApiError } from "@/lib/api/client";
import { newClientUuid } from "@/lib/id";
import { formatProblem } from "@/lib/api/problem";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  RequiredAsterisk,
  Row,
  SaveBar,
  SectionFormShell,
} from "@/components/ats/section-form-shell";
import {
  compensationFormSchema,
  locationFormSchema,
  roleDetailsFormSchema,
  templateBasicsFormSchema,
  templateHiringTeamFormSchema,
  templateRequisitionFormSchema,
  type CompensationFormValues,
  type LocationFormValues,
  type RoleDetailsFormValues,
  type TemplateBasicsFormValues,
  type TemplateHiringTeamFormValues,
  type TemplateRequisitionFormValues,
} from "@/components/ats/section-form-schemas";

function toastApiError(err: unknown) {
  toast.error(
    err instanceof ApiError
      ? formatProblem(err.problem)
      : err instanceof Error
        ? err.message
        : "Erro desconhecido",
  );
}

// Templates never gate anything and never freeze. Same visual language as
// SectionEditor, minus title (basics), targetHireDate (requisition),
// hiringManagerName (hiring_team).

export function TemplateSectionEditor({
  template,
  section,
}: {
  template: JobTemplate;
  section: SectionKey;
}) {
  switch (section) {
    case "basics":
      return <BasicsForm template={template} />;
    case "role_details":
      return <RoleDetailsForm template={template} />;
    case "location_work_mode":
      return <LocationForm template={template} />;
    case "compensation":
      return <CompensationForm template={template} />;
    case "requisition":
      return <RequisitionForm template={template} />;
    case "hiring_team":
      return <HiringTeamForm template={template} />;
    case "candidate_form":
      return <CandidateFormEditor template={template} />;
    case "hiring_process":
      return <HiringProcessEditor template={template} />;
    case "evaluation_rubric":
      return <RubricEditor template={template} />;
  }
}

function BasicsForm({ template }: { template: JobTemplate }) {
  const { updateTemplate } = useTemplateCommands();
  const form = useForm<TemplateBasicsFormValues>({
    resolver: zodResolver(templateBasicsFormSchema),
    defaultValues: {
      department: template.department ?? "",
      employmentType: (template.employmentType ?? "") as TemplateBasicsFormValues["employmentType"],
      seniority: (template.seniority ?? "") as TemplateBasicsFormValues["seniority"],
      headcount: template.headcount ?? 1,
    },
  });

  return (
    <SectionFormShell
      form={form}
      onSubmit={async (values) => {
        try {
          await updateTemplate(template.id, {
            department: values.department,
            employmentType: values.employmentType,
            seniority: values.seniority,
            headcount: values.headcount,
          });
          form.reset(values);
          toast.success(`${SECTION_LABELS.basics} salvo.`);
        } catch (err) {
          toastApiError(err);
        }
      }}
    >
      <p className="text-xs text-muted-foreground">
        Modelos não têm título: o título é definido só ao criar uma vaga a partir do modelo. O nome de catálogo
        aparece no topo do workspace.
      </p>
      <Row>
        <FormField
          control={form.control}
          name="department"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Departamento <RequiredAsterisk />
              </FormLabel>
              <FormControl>
                <Input {...field} placeholder="Ex.: Física" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="headcount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Vagas abertas <RequiredAsterisk />
              </FormLabel>
              <FormControl>
                <Input
                  type="number"
                  min={1}
                  value={field.value}
                  onChange={(e) => field.onChange(Number(e.target.value))}
                  onBlur={field.onBlur}
                  name={field.name}
                  ref={field.ref}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </Row>
      <Row>
        <FormField
          control={form.control}
          name="employmentType"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Tipo de vínculo <RequiredAsterisk />
              </FormLabel>
              <Select value={field.value || undefined} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="full_time">Tempo integral</SelectItem>
                  <SelectItem value="part_time">Meio período</SelectItem>
                  <SelectItem value="contract">Contrato</SelectItem>
                  <SelectItem value="intern">Estágio</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="seniority"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Senioridade <RequiredAsterisk />
              </FormLabel>
              <Select value={field.value || undefined} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="junior">Júnior</SelectItem>
                  <SelectItem value="mid">Pleno</SelectItem>
                  <SelectItem value="senior">Sênior</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                  <SelectItem value="principal">Principal</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </Row>
      <SaveBar />
    </SectionFormShell>
  );
}

function RoleDetailsForm({ template }: { template: JobTemplate }) {
  const { updateTemplate } = useTemplateCommands();
  const form = useForm<RoleDetailsFormValues>({
    resolver: zodResolver(roleDetailsFormSchema),
    defaultValues: {
      description: template.description ?? "",
      responsibilities: template.responsibilities ?? "",
      requirements: template.requirements ?? "",
      niceToHaves: template.niceToHaves ?? "",
    },
  });

  return (
    <SectionFormShell
      form={form}
      onSubmit={async (values) => {
        try {
          await updateTemplate(template.id, {
            description: values.description,
            responsibilities: values.responsibilities,
            requirements: values.requirements,
            niceToHaves: values.niceToHaves || undefined,
          });
          form.reset(values);
          toast.success(`${SECTION_LABELS.role_details} salvo.`);
        } catch (err) {
          toastApiError(err);
        }
      }}
    >
      <FormField
        control={form.control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Descrição <RequiredAsterisk />
            </FormLabel>
            <FormControl>
              <Textarea rows={3} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="responsibilities"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Responsabilidades <RequiredAsterisk />
            </FormLabel>
            <FormControl>
              <Textarea rows={4} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="requirements"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Requisitos <RequiredAsterisk />
            </FormLabel>
            <FormControl>
              <Textarea rows={4} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="niceToHaves"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Diferenciais</FormLabel>
            <FormControl>
              <Textarea rows={3} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <SaveBar />
    </SectionFormShell>
  );
}

function LocationForm({ template }: { template: JobTemplate }) {
  const { updateTemplate } = useTemplateCommands();
  const form = useForm<LocationFormValues>({
    resolver: zodResolver(locationFormSchema),
    defaultValues: {
      workMode: (template.workMode ?? "") as LocationFormValues["workMode"],
      location: template.location ?? "",
      timezone: template.timezone ?? "",
    },
  });
  const workMode = useWatch({ control: form.control, name: "workMode" });
  const needsLocation = workMode === "onsite" || workMode === "hybrid";

  return (
    <SectionFormShell
      form={form}
      onSubmit={async (values) => {
        try {
          await updateTemplate(template.id, {
            workMode: values.workMode,
            location: values.location || undefined,
            timezone: values.timezone || undefined,
          });
          form.reset(values);
          toast.success(`${SECTION_LABELS.location_work_mode} salvo.`);
        } catch (err) {
          toastApiError(err);
        }
      }}
    >
      <FormField
        control={form.control}
        name="workMode"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Modo de trabalho <RequiredAsterisk />
            </FormLabel>
            <Select value={field.value || undefined} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="onsite">Presencial</SelectItem>
                <SelectItem value="hybrid">Híbrido</SelectItem>
                <SelectItem value="remote">Remoto</SelectItem>
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
      <Row>
        <FormField
          control={form.control}
          name="location"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {needsLocation ? (
                  <>
                    Local <RequiredAsterisk />
                  </>
                ) : (
                  "Local"
                )}
              </FormLabel>
              <FormControl>
                <Input {...field} placeholder="Cidade, país" />
              </FormControl>
              {needsLocation && (
                <FormDescription>Obrigatório para presencial/híbrido</FormDescription>
              )}
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="timezone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Fuso horário</FormLabel>
              <FormControl>
                <Input {...field} placeholder="Ex.: America/Sao_Paulo" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </Row>
      <SaveBar />
    </SectionFormShell>
  );
}

function CompensationForm({ template }: { template: JobTemplate }) {
  const { updateTemplate } = useTemplateCommands();
  const form = useForm<CompensationFormValues>({
    resolver: zodResolver(compensationFormSchema),
    defaultValues: {
      currency: template.currency ?? "USD",
      salaryMin: template.salaryMin != null ? String(template.salaryMin) : "",
      salaryMax: template.salaryMax != null ? String(template.salaryMax) : "",
      payPeriod: (template.payPeriod ?? "") as CompensationFormValues["payPeriod"],
      benefitsSummary: template.benefitsSummary ?? "",
    },
  });

  return (
    <SectionFormShell
      form={form}
      onSubmit={async (values) => {
        try {
          await updateTemplate(template.id, {
            currency: values.currency,
            salaryMin: Number(values.salaryMin),
            salaryMax: Number(values.salaryMax),
            payPeriod: values.payPeriod,
            benefitsSummary: values.benefitsSummary || undefined,
          });
          form.reset(values);
          toast.success(`${SECTION_LABELS.compensation} salvo.`);
        } catch (err) {
          toastApiError(err);
        }
      }}
    >
      <Row>
        <FormField
          control={form.control}
          name="currency"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Moeda <RequiredAsterisk />
              </FormLabel>
              <FormControl>
                <Input {...field} placeholder="USD" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="payPeriod"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Período de pagamento <RequiredAsterisk />
              </FormLabel>
              <Select value={field.value || undefined} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="hourly">Por hora</SelectItem>
                  <SelectItem value="monthly">Mensal</SelectItem>
                  <SelectItem value="yearly">Anual</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </Row>
      <Row>
        <FormField
          control={form.control}
          name="salaryMin"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Salário mín. <RequiredAsterisk />
              </FormLabel>
              <FormControl>
                <Input type="number" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="salaryMax"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Salário máx. <RequiredAsterisk />
              </FormLabel>
              <FormControl>
                <Input type="number" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </Row>
      <FormField
        control={form.control}
        name="benefitsSummary"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Resumo de benefícios</FormLabel>
            <FormControl>
              <Textarea rows={3} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <SaveBar />
    </SectionFormShell>
  );
}

function RequisitionForm({ template }: { template: JobTemplate }) {
  const { updateTemplate } = useTemplateCommands();
  const form = useForm<TemplateRequisitionFormValues>({
    resolver: zodResolver(templateRequisitionFormSchema),
    defaultValues: {
      businessJustification: template.businessJustification ?? "",
      costCenter: template.costCenter ?? "",
    },
  });

  return (
    <SectionFormShell
      form={form}
      onSubmit={async (values) => {
        try {
          await updateTemplate(template.id, {
            businessJustification: values.businessJustification,
            costCenter: values.costCenter,
          });
          form.reset(values);
          toast.success(`${SECTION_LABELS.requisition} salvo.`);
        } catch (err) {
          toastApiError(err);
        }
      }}
    >
      <p className="text-xs text-muted-foreground">
        <span className="font-medium">Data-alvo de contratação</span> não vive no template — só é
        definido ao criar uma vaga a partir do modelo.
      </p>
      <FormField
        control={form.control}
        name="businessJustification"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Justificativa de negócio <RequiredAsterisk />
            </FormLabel>
            <FormControl>
              <Textarea rows={3} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="costCenter"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Centro de custo <RequiredAsterisk />
            </FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <SaveBar />
    </SectionFormShell>
  );
}

function HiringTeamForm({ template }: { template: JobTemplate }) {
  const { updateTemplate } = useTemplateCommands();
  const form = useForm<TemplateHiringTeamFormValues>({
    resolver: zodResolver(templateHiringTeamFormSchema),
    defaultValues: {
      backupRecruiterNote: template.backupRecruiterNote ?? "",
    },
  });

  return (
    <SectionFormShell
      form={form}
      onSubmit={async (values) => {
        try {
          await updateTemplate(template.id, {
            backupRecruiterNote: values.backupRecruiterNote || undefined,
          });
          form.reset(values);
          toast.success(`${SECTION_LABELS.hiring_team} salvo.`);
        } catch (err) {
          toastApiError(err);
        }
      }}
    >
      <p className="text-xs text-muted-foreground">
        <span className="font-medium">Gestor de contratação</span> não vive no template — só é
        definido ao criar uma vaga a partir do modelo.
      </p>
      <FormField
        control={form.control}
        name="backupRecruiterNote"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Recrutador de backup (nota interna)</FormLabel>
            <FormControl>
              <Textarea rows={3} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <SaveBar />
    </SectionFormShell>
  );
}

function optionId() {
  return newClientUuid();
}

function SingleChoiceEditor({
  template,
  question,
}: {
  template: JobTemplate;
  question: SingleChoiceScreeningQuestion;
}) {
  const { updateTemplateScreeningQuestion } = useTemplateCommands();
  const [options, setOptions] = useState<ScreeningOption[]>(() => question.options);
  const [eliminatory, setEliminatory] = useState(question.eliminatory);
  const [passingOptionIds, setPassingOptionIds] = useState<string[]>(
    () => question.passingOptionIds ?? [],
  );
  const [newOptLabel, setNewOptLabel] = useState("");
  const [pendingDeleteOptionId, setPendingDeleteOptionId] = useState<string | null>(null);

  useEffect(() => {
    setOptions(question.options);
    setEliminatory(question.eliminatory);
    setPassingOptionIds(question.passingOptionIds ?? []);
    setNewOptLabel("");
    setPendingDeleteOptionId(null);
  }, [question.id]); // eslint-disable-line react-hooks/exhaustive-deps -- draft resets only when the question identity changes

  const passing = new Set(passingOptionIds);
  const isDirty =
    eliminatory !== question.eliminatory ||
    JSON.stringify(options) !== JSON.stringify(question.options) ||
    JSON.stringify(passingOptionIds) !== JSON.stringify(question.passingOptionIds ?? []);
  const tooFewOptions = options.length < 2;
  const passingInvalid = eliminatory && passingOptionIds.length === 0;
  const canSave = isDirty && !tooFewOptions && !passingInvalid;

  const togglePassing = (optId: string) => {
    setPassingOptionIds((prev) => {
      const next = new Set(prev);
      if (next.has(optId)) next.delete(optId);
      else next.add(optId);
      return Array.from(next);
    });
  };

  const discard = () => {
    setOptions(question.options);
    setEliminatory(question.eliminatory);
    setPassingOptionIds(question.passingOptionIds ?? []);
    setNewOptLabel("");
    setPendingDeleteOptionId(null);
  };

  const confirmDeleteOption = (optId: string) => {
    setOptions((prev) => prev.filter((o) => o.id !== optId));
    setPassingOptionIds((prev) => prev.filter((id) => id !== optId));
    setPendingDeleteOptionId(null);
  };

  const save = async () => {
    if (!canSave) return;
    const result = await updateTemplateScreeningQuestion(template.id, question.id, {
      options,
      eliminatory,
      passingOptionIds: eliminatory ? passingOptionIds : undefined,
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Opções salvas.");
    setPendingDeleteOptionId(null);
  };

  return (
    <div className="mt-3 space-y-3 rounded-md border border-border/70 bg-background/40 p-3">
      <div className="space-y-2">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">
          Opções (mín. 2)
        </Label>
        {options.map((opt) => (
          <div key={opt.id} className="space-y-1.5">
            <div className="flex items-center gap-2">
              {eliminatory && (
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Checkbox
                    checked={passing.has(opt.id)}
                    onCheckedChange={() => togglePassing(opt.id)}
                  />
                  <span>passa</span>
                </label>
              )}
              <Input
                value={opt.label}
                onChange={(e) =>
                  setOptions((prev) =>
                    prev.map((o) => (o.id === opt.id ? { ...o, label: e.target.value } : o)),
                  )
                }
                className="flex-1"
                disabled={pendingDeleteOptionId === opt.id}
              />
              {pendingDeleteOptionId !== opt.id && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setPendingDeleteOptionId(opt.id)}
                  disabled={options.length <= 2 || pendingDeleteOptionId !== null}
                  aria-label="Remover opção"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            {pendingDeleteOptionId === opt.id && (
              <div className="flex items-center justify-end gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1.5">
                <p className="mr-auto text-xs text-muted-foreground">Excluir esta opção?</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPendingDeleteOptionId(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => confirmDeleteOption(opt.id)}
                >
                  Confirmar exclusão
                </Button>
              </div>
            )}
          </div>
        ))}
        <div className="flex items-end gap-2">
          <Input
            value={newOptLabel}
            onChange={(e) => setNewOptLabel(e.target.value)}
            placeholder="Nova opção"
            className="flex-1"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (!newOptLabel.trim()) return;
              setOptions((prev) => [...prev, { id: optionId(), label: newOptLabel.trim() }]);
              setNewOptLabel("");
            }}
            className="gap-1"
          >
            <Plus className="h-4 w-4" /> Adicionar opção
          </Button>
        </div>
        {tooFewOptions && (
          <p className="text-xs text-destructive">Single_choice precisa de ao menos 2 opções.</p>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
        <div className="space-y-0.5">
          <Label htmlFor={`elim-${question.id}`} className="cursor-pointer">
            Eliminatória
          </Label>
        </div>
        <Switch
          id={`elim-${question.id}`}
          checked={eliminatory}
          onCheckedChange={(checked) => {
            setEliminatory(checked);
            if (!checked) setPassingOptionIds([]);
          }}
        />
      </div>
      {passingInvalid && (
        <p className="text-xs text-destructive">Selecione pelo menos uma opção que passa.</p>
      )}
      {isDirty && (
        <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-3">
          <p className="mr-auto text-xs text-muted-foreground">Alterações não salvas.</p>
          <Button type="button" variant="ghost" size="sm" onClick={discard}>
            Descartar
          </Button>
          <Button type="button" size="sm" onClick={save} disabled={!canSave}>
            Salvar opções
          </Button>
        </div>
      )}
    </div>
  );
}

function CandidateFormEditor({ template }: { template: JobTemplate }) {
  const {
    addTemplateScreeningQuestion,
    updateTemplateScreeningQuestion,
    removeTemplateScreeningQuestion,
    reorderTemplateScreeningQuestion,
  } = useTemplateCommands();
  const [prompt, setPrompt] = useState("");
  const [kind, setKind] = useState<ScreeningQuestionKind>("free_text");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingPrompt, setEditingPrompt] = useState("");
  const [pendingDeleteQuestionId, setPendingDeleteQuestionId] = useState<string | null>(null);
  const sorted = useMemo(
    () => [...template.screeningQuestions].sort((a, b) => a.position - b.position),
    [template.screeningQuestions],
  );
  const startEdit = (id: string, current: string) => {
    setEditingId(id);
    setEditingPrompt(current);
    setPendingDeleteQuestionId(null);
  };
  const cancelEdit = () => {
    setEditingId(null);
    setEditingPrompt("");
  };
  const commitEdit = async (id: string) => {
    const trimmed = editingPrompt.trim();
    if (!trimmed) {
      toast.error("O prompt não pode ficar vazio.");
      return;
    }
    const result = await updateTemplateScreeningQuestion(template.id, id, { prompt: trimmed });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Enunciado atualizado.");
    cancelEdit();
  };
  const confirmDeleteQuestion = async (id: string) => {
    const result = await removeTemplateScreeningQuestion(template.id, id);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Pergunta removida.");
    setPendingDeleteQuestionId(null);
    if (editingId === id) cancelEdit();
  };
  return (
    <div className="paper-panel space-y-5 p-6">
      <p className="text-sm text-muted-foreground">
        Perguntas de triagem são opcionais no modelo. Serão copiadas com ids novos ao materializar
        uma vaga.
      </p>
      <div className="space-y-3">
        {sorted.length === 0 && (
          <div className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            Nenhuma pergunta de triagem adicionada.
          </div>
        )}
        {sorted.map((q, i) => {
          const isEditing = editingId === q.id;
          return (
            <div key={q.id} className="rounded-md border border-border bg-surface/50 px-3 py-3">
              <div className="flex items-start gap-2">
                <span className="font-mono text-xs text-muted-foreground pt-1">{i + 1}</span>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-[10px]">
                      {q.kind}
                    </Badge>
                    {q.kind === "single_choice" && q.eliminatory && (
                      <Badge variant="outline" className="text-[10px]">
                        eliminatória
                      </Badge>
                    )}
                  </div>
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <Input
                        autoFocus
                        value={editingPrompt}
                        onChange={(e) => setEditingPrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitEdit(q.id);
                          } else if (e.key === "Escape") cancelEdit();
                        }}
                        className="h-8 flex-1"
                      />
                      <Button type="button" size="sm" onClick={() => commitEdit(q.id)}>
                        Salvar
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={cancelEdit}>
                        Cancelar
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="block w-full rounded px-1 py-0.5 text-left text-sm hover:bg-muted/40"
                      onClick={() => startEdit(q.id, q.prompt)}
                    >
                      {q.prompt}
                    </button>
                  )}
                  {q.kind === "single_choice" && (
                    <SingleChoiceEditor template={template} question={q} />
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => void reorderTemplateScreeningQuestion(template.id, q.id, "up")}
                    disabled={i === 0 || pendingDeleteQuestionId !== null}
                    aria-label="Subir"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => void reorderTemplateScreeningQuestion(template.id, q.id, "down")}
                    disabled={i === sorted.length - 1 || pendingDeleteQuestionId !== null}
                    aria-label="Descer"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  {pendingDeleteQuestionId !== q.id && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setPendingDeleteQuestionId(q.id);
                        cancelEdit();
                      }}
                      disabled={pendingDeleteQuestionId !== null}
                      aria-label="Remover"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
              {pendingDeleteQuestionId === q.id && (
                <div className="mt-3 flex items-center justify-end gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2">
                  <p className="mr-auto text-xs text-muted-foreground">Excluir esta pergunta?</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setPendingDeleteQuestionId(null)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => confirmDeleteQuestion(q.id)}
                  >
                    Confirmar exclusão
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <form
        className="grid gap-2 sm:grid-cols-[1fr_180px_auto] sm:items-end border-t border-border/60 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!prompt.trim()) return;
          void (async () => {
            const result = await addTemplateScreeningQuestion(template.id, {
              prompt: prompt.trim(),
              kind,
            });
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            setPrompt("");
            setKind("free_text");
            toast.success("Pergunta de triagem adicionada.");
          })();
        }}
      >
        <div>
          <Label htmlFor="q">Nova pergunta</Label>
          <Input
            id="q"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ex.: Descreva sua experiência com…"
          />
        </div>
        <div>
          <Label>Tipo</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as ScreeningQuestionKind)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="free_text">Texto livre</SelectItem>
              <SelectItem value="single_choice">Escolha única</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" className="gap-1">
          <Plus className="h-4 w-4" /> Adicionar
        </Button>
      </form>
    </div>
  );
}

function HiringProcessEditor({ template }: { template: JobTemplate }) {
  const { addTemplateStage, removeTemplateStage, renameTemplateStage, reorderTemplateStage } =
    useTemplateCommands();
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const commitRename = async (stageId: string) => {
    const result = await renameTemplateStage(template.id, stageId, editingName);
    if (!result.ok) {
      toast.error(result.error ?? "Não foi possível renomear.");
      return;
    }
    setEditingId(null);
    setEditingName("");
    toast.success("Etapa renomeada.");
  };
  return (
    <div className="paper-panel space-y-5 p-6">
      <p className="text-sm text-muted-foreground">
        Estrutura padrão: Triagem → Entrevista → Oferta. Modelos nunca congelam por inscrições.
      </p>
      <ol className="space-y-2">
        {template.stages.map((s, i) => {
          const isEditing = editingId === s.id;
          return (
            <li
              key={s.id}
              className="flex items-center gap-2 rounded-md border border-border bg-surface/50 px-3 py-2"
            >
              <span className="w-5 font-mono text-xs text-muted-foreground">{i + 1}</span>
              {isEditing ? (
                <Input
                  autoFocus
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitRename(s.id);
                    } else if (e.key === "Escape") {
                      setEditingId(null);
                      setEditingName("");
                    }
                  }}
                  onBlur={() => commitRename(s.id)}
                  className="h-8 flex-1"
                />
              ) : (
                <button
                  type="button"
                  className="flex-1 rounded px-1 py-0.5 text-left text-sm hover:bg-muted/40"
                  onClick={() => {
                    setEditingId(s.id);
                    setEditingName(s.name);
                  }}
                >
                  {s.name}
                </button>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={async () => {
                  const r = await reorderTemplateStage(template.id, s.id, "up");
                  if (!r.ok) toast.error(r.error ?? "");
                }}
                disabled={i === 0}
                aria-label="Mover para cima"
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={async () => {
                  const r = await reorderTemplateStage(template.id, s.id, "down");
                  if (!r.ok) toast.error(r.error ?? "");
                }}
                disabled={i === template.stages.length - 1}
                aria-label="Mover para baixo"
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={async () => {
                  const r = await removeTemplateStage(template.id, s.id);
                  if (!r.ok) {
                    toast.error(r.error ?? "Não foi possível remover.");
                    return;
                  }
                  toast.success("Etapa removida.");
                }}
                disabled={template.stages.length <= 1}
                aria-label="Remover"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          );
        })}
      </ol>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          void (async () => {
            const result = await addTemplateStage(template.id, name.trim());
            if (!result.ok) {
              toast.error(result.error ?? "Não foi possível adicionar.");
              return;
            }
            setName("");
            toast.success("Etapa adicionada.");
          })();
        }}
      >
        <div className="flex-1">
          <Label htmlFor="stage">Nova etapa</Label>
          <Input
            id="stage"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Entrevista técnica"
          />
        </div>
        <Button type="submit" className="gap-1">
          <Plus className="h-4 w-4" /> Adicionar
        </Button>
      </form>
    </div>
  );
}

function RubricEditor({ template }: { template: JobTemplate }) {
  const { addTemplateCriterion, updateTemplateCriterion, removeTemplateCriterion } =
    useTemplateCommands();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [stageId, setStageId] = useState<string>("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editStageId, setEditStageId] = useState<string>("");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const startEdit = (cId: string) => {
    const c = template.criteria.find((x) => x.id === cId);
    if (!c) return;
    setEditingId(cId);
    setEditName(c.name);
    setEditDesc(c.description);
    setEditStageId(c.stageId ?? "");
    setPendingDeleteId(null);
  };
  const cancelEdit = () => {
    setEditingId(null);
    setEditName("");
    setEditDesc("");
    setEditStageId("");
  };
  const saveEdit = async (cId: string) => {
    if (!editStageId) {
      toast.error("Selecione uma etapa.");
      return;
    }
    const result = await updateTemplateCriterion(template.id, cId, {
      name: editName,
      description: editDesc,
      stageId: editStageId,
    });
    if (!result.ok) {
      toast.error(result.error ?? "Não foi possível salvar.");
      return;
    }
    toast.success("Critério atualizado.");
    cancelEdit();
  };
  const confirmDelete = async (cId: string) => {
    const r = await removeTemplateCriterion(template.id, cId);
    if (!r.ok) {
      toast.error(r.error ?? "Não foi possível remover.");
      return;
    }
    toast.success("Critério removido.");
    setPendingDeleteId(null);
    if (editingId === cId) cancelEdit();
  };
  return (
    <div className="paper-panel space-y-5 p-6">
      <p className="text-sm text-muted-foreground">
        Critérios são ligados a etapas. Serão copiados com ids remapeados ao materializar uma vaga.
      </p>
      <ul className="space-y-2">
        {template.criteria.length === 0 && (
          <li className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            Nenhum critério adicionado.
          </li>
        )}
        {template.criteria.map((c) => {
          const stage = template.stages.find((s) => s.id === c.stageId);
          const isEditing = editingId === c.id;
          if (isEditing) {
            return (
              <li
                key={c.id}
                className="space-y-2 rounded-md border border-border bg-surface/50 px-3 py-3"
              >
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr]">
                  <div>
                    <Label htmlFor={`edit-name-${c.id}`}>Nome</Label>
                    <Input
                      id={`edit-name-${c.id}`}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Etapa</Label>
                    <Select value={editStageId} onValueChange={setEditStageId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione uma etapa" />
                      </SelectTrigger>
                      <SelectContent>
                        {template.stages.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label htmlFor={`edit-desc-${c.id}`}>Descrição</Label>
                  <Textarea
                    id={`edit-desc-${c.id}`}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    rows={2}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={cancelEdit}>
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    onClick={() => saveEdit(c.id)}
                    disabled={!editStageId || !editName.trim() || !editDesc.trim()}
                  >
                    Salvar
                  </Button>
                </div>
              </li>
            );
          }
          return (
            <li
              key={c.id}
              className="space-y-2 rounded-md border border-border bg-surface/50 px-3 py-2"
            >
              <div className="flex items-start gap-3">
                <div className="flex-1 space-y-1 text-sm">
                  <div>
                    <span className="font-medium">{c.name}</span>
                    <span className="text-muted-foreground">
                      {"  ·  "}Etapa: {stage ? stage.name : "—"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{c.description}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => startEdit(c.id)}
                  disabled={pendingDeleteId !== null}
                >
                  Editar
                </Button>
                {pendingDeleteId !== c.id && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setPendingDeleteId(c.id);
                      cancelEdit();
                    }}
                    disabled={pendingDeleteId !== null}
                    aria-label="Remover"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              {pendingDeleteId === c.id && (
                <div className="flex items-center justify-end gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2">
                  <p className="mr-auto text-xs text-muted-foreground">Excluir este critério?</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setPendingDeleteId(null)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => confirmDelete(c.id)}
                  >
                    Confirmar exclusão
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!stageId) {
            toast.error("Selecione uma etapa.");
            return;
          }
          void (async () => {
            const result = await addTemplateCriterion(template.id, { name, description, stageId });
            if (!result.ok) {
              toast.error(result.error ?? "Não foi possível adicionar.");
              return;
            }
            setName("");
            setDescription("");
            setStageId("");
            toast.success("Critério adicionado.");
          })();
        }}
      >
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr]">
          <div>
            <Label htmlFor="crit-name">Novo critério</Label>
            <Input
              id="crit-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Profundidade de pesquisa"
            />
          </div>
          <div>
            <Label>
              Etapa <RequiredAsterisk />
            </Label>
            <Select value={stageId} onValueChange={setStageId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione uma etapa" />
              </SelectTrigger>
              <SelectContent>
                {template.stages.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label htmlFor="crit-desc">Descrição</Label>
          <Textarea
            id="crit-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
          />
        </div>
        <div className="flex justify-end">
          <Button
            type="submit"
            className="gap-1"
            disabled={!stageId || !name.trim() || !description.trim()}
          >
            <Plus className="h-4 w-4" /> Adicionar
          </Button>
        </div>
      </form>
    </div>
  );
}
