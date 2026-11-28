# Definir o contrato HTTP, a autenticação e a autorização

Type: `grilling`
Status: `resolved`
Blocked by: 02, 05

## Question

Qual interface HTTP expõe os comandos e consultas do ATS com recursos, payloads, paginação, idempotência e erros consistentes; como Recruiters e automações são autenticados; e quais regras de autorização e delegação se aplicam a cada operação?

## Answer

### Convenções do contrato

- O adapter Fastify expõe JSON sob `/v1`. JSON usa `camelCase`, rejeita campos desconhecidos e representa IDs opacos como UUIDs e instantes como RFC 3339 em UTC.
- IDs são gerados pela aplicação por meio do gerador injetável já definido, e não por sequências do banco. O mesmo comportamento vale para os adapters PostgreSQL e em memória.
- Criações retornam `201 Created`, a representação criada e `Location`; atualizações e transições retornam `200 OK` e a representação atual do recurso afetado. Não há operações `DELETE`.
- `PATCH` aceita somente um objeto parcial definido explicitamente pelo schema da operação. Não há JSON Patch, merge recursivo nem significado implícito para `null`.
- Schemas TypeBox são a fonte única dos contratos de entrada e saída. O backend gera OpenAPI 3.1 a partir deles e o publica em `GET /openapi.json`; uma interface Swagger não faz parte desta etapa.

### Recursos e comandos

- Jobs: `POST /v1/jobs`, `GET /v1/jobs`, `GET /v1/jobs/{jobId}` e `PATCH /v1/jobs/{jobId}` implementam criação, lista, detalhe e alteração de título ou descrição.
- A configuração integral usa `PUT /v1/jobs/{jobId}/hiring-process`, com a lista ordenada de Stages, e `PUT /v1/jobs/{jobId}/evaluation-rubric`, com os Criteria ordenados e agrupados por Stage. IDs presentes preservam itens; itens sem ID criam; itens omitidos removem, respeitando a janela de configuração e congelamento já definida.
- `POST /v1/jobs/{jobId}/open`, `/close` e `/reopen` implementam as transições explícitas de Job Status. Seus corpos são objetos vazios.
- Candidates: `POST /v1/candidates`, `GET /v1/candidates`, `GET /v1/candidates/{candidateId}` e `PATCH /v1/candidates/{candidateId}` implementam criação, lista, detalhe e correção de nome ou e-mail.
- Applications: `POST /v1/applications` recebe `candidateId`, `jobId` e `resumeSnapshot`; `GET /v1/applications` e `GET /v1/applications/{applicationId}` implementam lista e detalhe.
- `POST /v1/applications/{applicationId}/move` recebe `stageId`, justificativa e IDs opcionais das Evaluations consideradas. `/hire`, `/reject` e `/reopen` recebem justificativa e IDs opcionais de Evaluations; `/withdraw` aceita esses campos como opcionais. Cada resposta contém a Application atual e a Application Decision criada; `move` inclui também a Stage Transition.
- `POST /v1/applications/{applicationId}/evaluations` recebe respostas completas por `criterionId`, com nota e evidência, Recommendation, comentário final opcional, `interviewRecordId` opcional e `supersedesEvaluationId` opcional.
- `POST /v1/applications/{applicationId}/interviews` recebe Stage, participantes, resumo e `occurredAt`; `POST /v1/applications/{applicationId}/notes` recebe texto e uma Stage opcional. Esses registros retornam IDs próprios, mas não ganham rotas independentes nesta etapa: são imutáveis e aparecem no detalhe da Application.
- `GET /v1/audit-entries` oferece a consulta somente leitura da trilha. Não existe interface HTTP inicial para criar, alterar ou consultar credenciais, permissões ou o cadastro de Actors.

### Consultas e paginação

- Listas usam cursor opaco por meio de `cursor` e `limit`; o limite padrão é 20 e o máximo é 100. A resposta tem `{ data, page: { nextCursor } }`, com `nextCursor` nulo quando não há outra página, e não calcula total.
- O cursor incorpora consulta, filtros e ordenação; reutilizá-lo com parâmetros diferentes é entrada inválida. Toda ordenação inclui o ID como desempate determinístico.
- Jobs aceitam filtro por Job Status; Candidates aceitam busca por nome ou e-mail; Applications aceitam filtros por Job, Candidate, Application Status e Stage atual; a trilha aceita os filtros definidos no ticket de auditoria.
- Jobs, Candidates e Applications são ordenados por criação decrescente e ID decrescente. A trilha é ordenada por `occurredAt` decrescente e `operationId` decrescente.
- O detalhe de Job inclui Hiring Process e Evaluation Rubric. O detalhe de Application agrega as referências de Candidate e Job, Resume Snapshot, estado atual, histórico e todos os registros colaborativos definidos, preservando suas ordens de domínio.

### Autenticação, autorização e delegação

- Toda rota `/v1` exige `Authorization: Bearer <token>`. Recruiters e automações recebem tokens opacos, aleatórios e pré-provisionados; somente hashes dos tokens são armazenados.
- Não há login, senha, refresh token ou provedor externo. Actors, tokens e permissões são provisionados fora da interface HTTP inicial.
- Um token válido resolve para exatamente um Actor ativo. Actor ausente, token inválido ou Actor inativo falha como não autenticado e não alcança a camada de aplicação.
- Todo Recruiter ativo pode executar todas as operações do ATS da organização única. Cada automação possui uma allowlist de nomes estáveis de comandos e consultas da interface de aplicação; ausência da operação na allowlist é proibida.
- Uma automação pode enviar `Delegated-Recruiter-Id`. O Recruiter indicado deve existir e estar ativo, a delegação não amplia a allowlist da automação e o header é rejeitado quando usado por um Recruiter.
- O Actor técnico é sempre derivado da credencial e nunca aceito em payload ou header declarativo. Credenciais não conferem acesso entre organizações porque multi-tenancy está fora do sistema.

### Correlação e proveniência

- `Correlation-Id` é opcional na requisição. O servidor valida um UUID informado ou gera um novo e sempre o devolve na resposta.
- `Causation-Id` é opcional e, quando presente, deve identificar uma operação auditada anterior.
- Todo comando que alcança a camada de aplicação devolve seu `Operation-Id`, inclusive quando termina em rejeição de domínio. Falhas anteriores à identificação do Actor permanecem apenas no logging operacional, conforme a decisão de auditoria.
- `Delegated-Recruiter-Id`, `Correlation-Id` e `Causation-Id` entram no `context` da aplicação; o adapter HTTP não os injeta nos payloads de domínio.

### Idempotência de transporte

- Toda mutação `POST`, `PUT` ou `PATCH` exige `Idempotency-Key`. A chave é isolada por Actor e possui uma janela garantida de 24 horas.
- O registro vincula a chave ao método, rota e payload canônico. Uma repetição igual devolve o status, corpo e headers relevantes da resposta original sem executar nem auditar outro comando.
- Reutilizar a chave com outra operação ou outro payload retorna conflito. Requisições concorrentes com a mesma chave executam no máximo um comando; enquanto o primeiro resultado não estiver disponível, as demais retornam um conflito específico e podem tentar novamente.
- Validação sintática e autenticação acontecem antes do registro de idempotência. Sucessos e rejeições de domínio são armazenados; falhas de infraestrutura não são convertidas em resultados definitivos reutilizáveis.
- Após 24 horas o servidor pode remover o registro e tratar a chave novamente como inédita. O conteúdo temporariamente armazenado fica sujeito às políticas de privacidade e retenção a serem definidas.

### Erros

- Erros usam `application/problem+json` conforme RFC 9457, com `type`, `title`, `status`, `detail`, `instance`, `code` estável e `correlationId`. Falhas de validação acrescentam `errors` por campo.
- `400` cobre JSON, headers, cursores e entradas inválidas; `401`, autenticação ausente ou inválida; `403`, operação não permitida ou delegação inválida; `404`, recurso de domínio inexistente; `409`, unicidade, precondição de ciclo de vida, referência incompatível, movimento para a Stage atual e conflitos de idempotência.
- O controle de concorrência poderá acrescentar `412 Precondition Failed` quando seu token concreto for definido no ticket de persistência e concorrência.
- Respostas nunca expõem hashes, tokens, stack traces ou detalhes que permitam distinguir credenciais inexistentes, inválidas e vinculadas a Actors inativos.
