# Definir verificação e dados de demonstração

Type: `grilling`
Status: `resolved`
Blocked by: 06, 07

## Question

Qual estratégia de testes, fixtures, seed data, documentação executável e critérios de aceite demonstra que o backend respeita suas invariantes e está pronto para servir de base aos experimentos acadêmicos posteriores?

## Answer

### Estratégia e superfícies

- Vitest é o runner padronizado. A suíte principal exercita comportamento pela interface pública da aplicação, `execute` e `query`, sem atravessar interfaces internas para testar a implementação.
- Os mesmos testes de contrato da aplicação rodam contra os adapters em memória e PostgreSQL. Eles devem produzir os mesmos resultados, versões, falhas estáveis, históricos e efeitos de rollback.
- Testes HTTP exercitam o adapter Fastify junto da aplicação e de PostgreSQL real, cobrindo autenticação, autorização, headers, schemas, status, respostas, ETags, idempotência e erros RFC 9457.
- Testes unitários próximos dos módulos ficam reservados a funções puras e lógica de domínio cuja matriz de casos seja mais clara isoladamente. Eles não substituem a verificação pela interface da aplicação.

### PostgreSQL e isolamento

- A integração usa uma instância PostgreSQL real, descartável e com versão fixada, nunca SQLite nem mocks de SQL. Migrações são aplicadas antes da suíte.
- Cada worker ou teste recebe estado isolado por banco ou schema limpo, sem depender da ordem de execução. O mecanismo concreto de provisionamento deve funcionar tanto localmente quanto em CI.
- Migrações são verificadas, no mínimo, aplicando todo o caminho forward-only sobre um banco vazio. Seeds e fixtures não fazem parte dessa verificação de schema.
- Cenários concorrentes usam conexões distintas, barreiras controladas e pontos explícitos de sincronização. Não usam `sleep` nem probabilidades; verificam vencedor, falha estável do perdedor, estado persistido e auditoria final.

### Builders e fixtures

- Builders tipados fornecem defaults mínimos válidos e aceitam sobrescritas explícitas. Cada teste prepara apenas o estado que interessa ao cenário.
- Relógio e gerador de IDs injetáveis tornam instantes, ordenação, correlação e identidades determinísticos.
- Não existe seed global como pré-condição da suíte. Fixtures estáticas são limitadas a contratos externos estáveis, como exemplos HTTP e documentos OpenAPI esperados.

### Matriz de aceite e rastreabilidade

- A especificação atribui identificadores estáveis às regras verificáveis. Testes referenciam esses identificadores em nome ou metadado, e uma checagem automática falha quando uma regra obrigatória não possui teste associado.
- A matriz cobre cada comando em sucesso, validação e precondições; invariantes e históricos imutáveis; autorização, delegação e auditoria; idempotência e concorrência; paginação e filtros; migrações; paridade dos adapters; e contrato HTTP/OpenAPI.
- A rastreabilidade é o gate de cobertura das regras. Cobertura de linhas e branches é publicada para diagnóstico, mas não recebe um percentual arbitrário como critério de aceite.

### Dados e roteiro de demonstração

- Um seed explícito e determinístico, executado somente após reset de ambiente descartável, cria dados integralmente sintéticos. Ele é independente das fixtures de teste.
- O cenário inclui Recruiters e uma automação com permissões distintas; Jobs em `draft`, `open` e `closed`; Candidates e Applications em diferentes Stages e Status; Evaluations e correções; Interview Records; Application Notes; Application Decisions; Stage Transitions; e Audit Entries úteis para demonstrar filtros e histórico.
- Um roteiro automatizado inicializa o banco e percorre um fluxo completo, da criação e abertura do Job até uma decisão terminal sobre a Application, comprovando também autenticação, concorrência otimista, auditoria e consultas.

### Documentação executável e gates

- OpenAPI 3.1 é gerado dos schemas TypeBox e validado por teste. Exemplos de requisição e resposta são executados contra o servidor para impedir divergência do contrato real.
- O README registra comandos exatos para migrar, semear, iniciar e verificar o backend; o roteiro automatizado constitui a demonstração reproduzível da documentação.
- O backend é aceito quando typecheck, lint e todas as suítes passam; as migrações funcionam sobre banco vazio; o roteiro de demonstração termina com sucesso; o OpenAPI não diverge; e toda regra obrigatória aparece na matriz de aceite.
- Metas de desempenho e benchmarks não fazem parte desta etapa, pois não há carga experimental nem SLO definidos. A verificação se limita à paginação, aos índices previstos e à ausência de operações públicas obviamente não limitadas; medições comparativas pertencem aos experimentos futuros.
