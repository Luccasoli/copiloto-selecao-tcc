# Arquitetura do backend-base de um ATS simplificado

Label: `wayfinder:map`

## Destination

Uma especificação implementável de um backend ATS simplificado, independente de LLM, com domínio, regras, casos de uso, interface HTTP e persistência definidos, além de interfaces estáveis para futuras arquiteturas de agentes. A implementação dos agentes e sua comparação experimental não fazem parte deste mapa.

## Notes

- Projeto acadêmico para servir de base à comparação futura entre mais de uma arquitetura de agentes inteligentes.
- Consultar `/domain-modeling` ao resolver linguagem e invariantes do domínio.
- Consultar `/codebase-design` ao definir módulos, interfaces, seams e adapters.
- O sistema representa uma única organização.
- Recruiters são autenticados; Candidates não possuem login nesta etapa.
- Cada Candidate pode possuir no máximo uma Application por Job.
- Cada Job possui seu próprio Hiring Process, iniciado com Stages padrão.
- Application Status é separado da Stage atual e cada mudança gera um Stage Transition imutável.
- Jobs fechados não recebem novas Applications, mas Applications existentes continuam operáveis.
- Cada Application preserva um Resume Snapshot textual; upload e extração de arquivos ficam fora desta etapa.
- A preparação para agentes deve ser genérica: proveniência e auditoria sem conceitos de LLM no domínio ATS.

## Decisions so far

- [Definir o núcleo de domínio e suas invariantes](issues/01-definir-nucleo-de-dominio-e-invariantes.md) — Fixou entidades, identidades, relacionamentos, ciclos de vida, congelamento das Stages, unicidade, transições e preservação histórica do núcleo ATS.
- [Definir os fluxos do Recruiter e os comandos do sistema](issues/02-definir-fluxos-do-recrutador-e-comandos.md) — Definiu jornadas, comandos explícitos, consultas filtráveis, pré-condições, resultados e falhas para Jobs, Candidates e Applications.
- [Definir avaliações e colaboração no processo seletivo](issues/03-definir-avaliacoes-e-colaboracao.md) — Definiu rubricas congeladas por Job e Stage, pareceres e contexto imutáveis, correções históricas e decisões explícitas sem automação do fluxo.
- [Projetar proveniência e auditoria das ações](issues/04-projetar-proveniencia-e-auditoria.md) — Definiu Actors humanos ou automatizados, delegação opcional, atribuição de domínio e uma trilha imutável, correlacionável e genérica de tentativas de comando.
- [Escolher a stack e a arquitetura de módulos](issues/05-escolher-stack-e-arquitetura-de-modulos.md) — Escolheu TypeScript, Node.js, Fastify, PostgreSQL e Kysely em um monólito modular com interface de aplicação comum, dependências explícitas e transações auditadas.
- [Definir o contrato HTTP, a autenticação e a autorização](issues/06-definir-contrato-http-e-autorizacao.md) — Fixou a interface HTTP versionada, recursos e ações, paginação, idempotência, erros, tokens opacos, allowlists de automações, delegação e OpenAPI.
- [Projetar persistência, concorrência e migrações](issues/07-projetar-persistencia-concorrencia-e-migracoes.md) — Definiu o schema relacional, constraints e históricos, versões e locks, atomicidade de auditoria e idempotência, stores, consultas e migrações forward-only.
- [Definir verificação e dados de demonstração](issues/08-definir-verificacao-e-dados-de-demonstracao.md) — Definiu testes pela interface da aplicação contra adapters em memória e PostgreSQL, matriz rastreável de aceite, seed sintético, documentação executável e gates objetivos.
- [Definir a operação local e a observabilidade](issues/09-definir-operacao-local-e-observabilidade.md) — Fixou operação integralmente dockerizada, Dev Container e integração com a IDE, perfis reproduzíveis, ciclo de vida, health checks, logs estruturados e comandos de desenvolvimento, verificação e demonstração.
- [Definir privacidade, retenção e anonimização](issues/10-definir-privacidade-retencao-e-anonimizacao.md) — Limitou o backend a dados sintéticos, preservou os registros de domínio até o reset integral e proibiu cópias sensíveis em logs e auditoria, com expiração dos resultados idempotentes.

## Not yet specified

<!-- O fog atual foi convertido em tickets especificáveis. -->

## Out of scope

- Implementação ou orquestração de agentes inteligentes.
- Persistência de prompts, modelos, tokens ou traces específicos de LLM.
- Experimentos e comparação entre arquiteturas de agentes.
- Frontend e portal do Candidate.
- Multi-tenancy.
- Upload, armazenamento e extração de currículo em PDF ou outros binários.
- Integrações com e-mail, calendário, job boards ou serviços externos.
- Uso com dados pessoais reais, conformidade regulatória, atendimento a titulares, retenção legal e anonimização seletiva.
