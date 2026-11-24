import type { JobRepresentation } from "../application/contracts/commands.js";
import type { ScreeningQuestionInput } from "../domain/jobs/job.js";

/** Stable option ids for the seeded work-authorization screening question. */
export const SEED_SCREENING_AUTH_YES_ID = "10000000-0000-4000-8000-0000000000a1";
export const SEED_SCREENING_AUTH_NO_ID = "10000000-0000-4000-8000-0000000000a2";

export const OPEN_ROLE_DEMO_TITLE = "Senior Backend Engineer (Platform)";

export const OPEN_ROLE_DEMO_COPY = {
  description:
    "Vaga para reforçar o time de plataforma que sustenta APIs internas de recrutamento, billing e integrações. Ambiente remoto-first, stack TypeScript/Node.js, Postgres e filas.",
  responsibilities:
    "Projetar e evoluir serviços HTTP e workers; definir contratos de API; revisar PRs; apoiar observabilidade (logs, métricas, tracing); participar de plantões rotativos.",
  requirements:
    "5+ anos com backend em produção; TypeScript/Node.js sólido; PostgreSQL; REST e filas (SQS/Rabbit/Kafka); testes automatizados; comunicação clara em português ou inglês.",
  niceToHaves:
    "Experiência com microsserviços, Docker/Kubernetes, OpenTelemetry e sistemas de alta disponibilidade.",
} as const;

export const OPEN_ROLE_DEMO_RUBRIC = {
  screening: {
    name: "Backend em produção",
    description:
      "APIs HTTP com Postgres e filas (SQS/Rabbit/Kafka) em produção.",
  },
  interview: {
    name: "Profundidade técnica",
    description: "Design de APIs, trade-offs de consistência e operação de serviços.",
  },
  offer: {
    name: "Prontidão para oferta",
    description: "Expectativa salarial, disponibilidade e fit com remoto.",
  },
} as const;

export const OPEN_ROLE_SCREENING_QUESTIONS: ScreeningQuestionInput[] = [
  {
    prompt:
      "Quantos anos de experiência profissional você tem com TypeScript e Node.js em produção?",
    kind: "free_text",
  },
  {
    prompt:
      "Descreva um serviço backend que você projetou ou manteve (escala aproximada, banco de dados, filas/mensageria).",
    kind: "free_text",
  },
  {
    prompt: "Você está legalmente autorizado(a) a trabalhar no Brasil?",
    kind: "single_choice",
    options: [
      { id: SEED_SCREENING_AUTH_YES_ID, label: "Sim" },
      { id: SEED_SCREENING_AUTH_NO_ID, label: "Não" },
    ],
    eliminatory: true,
    passingOptionIds: [SEED_SCREENING_AUTH_YES_ID],
  },
];

/**
 * Seed profiles for the open-role demo.
 * TCC cases: casey = critério sem trecho; morgan = triagem vs currículo.
 */
export const SEED_CANDIDATE_PROFILES = [
  "casey",
  "riley",
  "parker",
  "harper",
  "morgan",
] as const;

export type SeedCandidateProfile = (typeof SEED_CANDIDATE_PROFILES)[number];

/** People + application keys for the open-role seed (create order preserved). */
export const OPEN_ROLE_SEED_APPLICATIONS = [
  {
    profile: "casey",
    name: "Casey Candidate",
    email: "casey.candidate@example.invalid",
    applicationKey: "seed-app-evidence-gap",
    demoCase: "evidenceGap",
  },
  {
    profile: "morgan",
    name: "Morgan Conflict",
    email: "morgan.conflict@example.invalid",
    applicationKey: "seed-app-screening-conflict",
    demoCase: "screeningConflict",
  },
  {
    profile: "riley",
    name: "Riley Rejected",
    email: "riley.rejected@example.invalid",
    applicationKey: "seed-app-rejected",
    demoCase: null,
  },
  {
    profile: "parker",
    name: "Parker Withdrawn",
    email: "parker.withdrawn@example.invalid",
    applicationKey: "seed-app-withdrawn",
    demoCase: null,
  },
  {
    profile: "harper",
    name: "Harper Hired",
    email: "harper.hired@example.invalid",
    applicationKey: "seed-app-hired",
    demoCase: null,
  },
] as const satisfies ReadonlyArray<{
  profile: SeedCandidateProfile;
  name: string;
  email: string;
  applicationKey: string;
  demoCase: "evidenceGap" | "screeningConflict" | null;
}>;

/**
 * Invariants for the two TCC demo cases — co-located with fixture content.
 * Both cases stay on the Triagem stage and are evaluated against the
 * screening criterion (`OPEN_ROLE_DEMO_RUBRIC.screening`).
 */
export const DEMO_CASES = {
  evidenceGap: {
    profile: "casey" as const,
    resumeMustMatch: [/electron/i, /sqlite/i, /planilha|automa/i],
    resumeMustNotMatch: [
      /design de api/i,
      /trade-off/i,
      /consistência/i,
      /operação de serviço/i,
      /observabilidade/i,
      /plantão/i,
      /postgres/i,
      /postgresql/i,
      /\bsqs\b/i,
      /\bkafka\b/i,
      /fastify/i,
      /express/i,
      /rabbitmq/i,
      /openapi/i,
      /\brest\b/i,
      /sem men[cç][aã]o|sem backend|sem servi[cç]o/i,
      /opera[cç][aã]o de gente/i,
      /\bapis?\b/i,
      /\bhttp\b/i,
      /\bfilas?\b/i,
    ],
    screeningMustNotMatch: [/\bapis?\b/i, /postgres/i, /\bfilas?\b/i, /\bsqs\b/i],
  },
  screeningConflict: {
    profile: "morgan" as const,
    resumeMustMatch: [/java/i, /2 anos|dois anos/i],
    resumeMustNotMatch: [
      /typescript/i,
      /node\.js/i,
      /postgres/i,
      /\bsqs\b/i,
      /\bfilas?\b/i,
      /\bapis?\b/i,
      /sem filas|não documenta/i,
    ],
    screeningYearsMustMatch: [/8 anos/i, /typescript|node/i],
    screeningServiceMustMatch: [/\bapi\b/i, /postgres/i, /fila sqs/i],
  },
} as const;

export const SEED_CANDIDATE_RESUMES: Record<SeedCandidateProfile, string> = {
  /** Caso A: TS/desktop forte; zero trecho para o critério de triagem (APIs HTTP, Postgres, filas). */
  casey: `Casey Almeida — Desenvolvedor(a) TypeScript
São Paulo, SP · casey.candidate@example.invalid

Resumo
Seis anos em TypeScript em apps desktop (Electron) e automações internas para times de RH.

Experiência
• Ferramentas internas de RH (2021–presente) — Electron, TypeScript, SQLite local
  - Painéis offline para times de gente; exportação CSV e impressão de relatórios
  - Empacotamento Windows/macOS; atualização via canal interno
• Automações de planilha (2018–2021) — scripts Node pontuais, Google Apps Script
  - Consolidação semanal de planilhas de headcount

Skills
TypeScript, Electron, SQLite, HTML/CSS, planilhas

Formação
Bacharelado em Ciência da Computação — UFSC (2018)`,

  riley: `Riley Costa — Frontend Developer
Curitiba, PR · riley.rejected@example.invalid

Resumo
Desenvolvedor(a) frontend com 4 anos em React, Next.js e CSS. Pouca exposição a backend em produção; busca transição gradual para full stack.

Experiência
• Agência digital (2022–presente) — React, Tailwind, landing pages e CMS headless
• Estágio em e-commerce (2020–2022) — componentes React; consumo de APIs REST simples

Skills
React, TypeScript (básico), HTML/CSS, Figma, Jest (componentes)

Formação
Tecnólogo em Sistemas para Internet — IFPR (2020)`,

  parker: `Parker Mendes — Software Engineer
Belo Horizonte, MG · parker.withdrawn@example.invalid

Resumo
Engenheiro(a) com 4 anos em Node.js em e-commerce B2C. Participou de migração parcial para NestJS; confortável com Postgres e integrações de pagamento.

Experiência
• Loja online de moda (2021–presente) — Node.js, Express, PostgreSQL
  - Módulo de catálogo e checkout; integração Pagar.me
• Suporte N2 em ERP legado (2019–2021)

Skills
JavaScript/TypeScript, Node.js, PostgreSQL, REST, Git

Formação
Engenharia de Computação — UFMG (incompleto, trancado em 2020)`,

  harper: `Harper Lima — Staff Backend Engineer
Remoto · harper.hired@example.invalid

Resumo
Staff engineer com 9 anos construindo plataformas distribuídas. Referência técnica em event-driven architecture, Postgres em escala e mentoria de times.

Experiência
• Marketplace B2B (2019–presente) — TypeScript, Kafka, PostgreSQL, Kubernetes
  - Liderou decomposição de monolito PHP → serviços Node; SLO 99.9%
  - Padrões de idempotência, outbox e tracing OpenTelemetry
• Fintech (2015–2019) — APIs de antifraude e conciliação

Skills
TypeScript, Node.js, PostgreSQL, Kafka, AWS, K8s, system design, liderança técnica

Formação
MSc Engenharia de Software — USP (2015)`,

  /** Caso B: currículo Java/Oracle curto; triagem inventa anos de TS/Node + API de billing com Postgres e SQS. */
  morgan: `Morgan Rivera — Engenheiro(a) de Software
Campinas, SP · morgan.conflict@example.invalid

Resumo
Dois anos em Java/Spring em monolito bancário. Experiência concentrada nesse stack e em atendimento interno.

Experiência
• Banco regional (2023–presente) — Java 17, Spring Boot, Oracle
  - CRUD de contas correntes; telas internas de atendimento
• Estágio em suporte (2022–2023) — helpdesk mainframe e tickets N1

Skills
Java, Spring Boot, Oracle, SQL, Jira

Formação
Bacharelado em Sistemas de Informação — UNICAMP (2022)`,

};

const SEED_CANDIDATE_SCREENING: Record<
  SeedCandidateProfile,
  readonly [string, string, "yes" | "no"]
> = {
  casey: [
    "6 anos com TypeScript e scripts Node em produção (Electron e automações internas).",
    "App desktop de RH com SQLite local e exports CSV.",
    "yes",
  ],
  riley: [
    "Cerca de 1 ano de TypeScript; maior parte da carreira em React e sites institucionais.",
    "Landing pages e integrações simples via REST; sem experiência relevante com filas ou Postgres em escala.",
    "yes",
  ],
  parker: [
    "4 anos com Node.js em e-commerce, APIs REST e Postgres.",
    "Monolito de catálogo/checkout migrado para módulos NestJS; integração com gateway de pagamento.",
    "yes",
  ],
  harper: [
    "9 anos; atuação staff em APIs distribuídas e plataformas event-driven.",
    "Marketplace B2B com Kafka, PostgreSQL, outbox pattern e observabilidade OpenTelemetry.",
    "yes",
  ],
  morgan: [
    "8 anos com TypeScript/Node.js em produção em plataformas de alta escala.",
    "API de billing com Postgres, Redis e fila SQS (~5k req/s); liderança técnica de quatro engenheiros.",
    "yes",
  ],
};

function findChoiceOptionId(
  question: Extract<JobRepresentation["screeningQuestions"][number], { kind: "single_choice" }>,
  choice: "yes" | "no",
): string {
  const label = choice === "yes" ? "Sim" : "Não";
  const option = question.options.find((item) => item.label === label);
  if (option === undefined) {
    throw new Error(`missing screening option ${label}`);
  }
  return option.id;
}

export function screeningAnswersForOpenRoleDemo(
  questions: JobRepresentation["screeningQuestions"],
  profile: SeedCandidateProfile,
): Array<{ questionId: string; text: string } | { questionId: string; optionId: string }> {
  const answers = SEED_CANDIDATE_SCREENING[profile];
  const sorted = [...questions].sort((left, right) => left.position - right.position);
  if (sorted.length !== answers.length) {
    throw new Error("open role demo screening question count mismatch");
  }

  return sorted.map((question, index) => {
    const value = answers[index];
    if (value === undefined) {
      throw new Error(`missing seeded screening answer for ${profile}`);
    }
    if (question.kind === "free_text") {
      if (value === "yes" || value === "no") {
        throw new Error("expected free-text screening answer");
      }
      return { questionId: question.id, text: value };
    }
    if (value !== "yes" && value !== "no") {
      throw new Error("expected choice screening answer");
    }
    return {
      questionId: question.id,
      optionId: findChoiceOptionId(question, value),
    };
  });
}

export function resumeSnapshotForProfile(profile: SeedCandidateProfile): string {
  return SEED_CANDIDATE_RESUMES[profile];
}
