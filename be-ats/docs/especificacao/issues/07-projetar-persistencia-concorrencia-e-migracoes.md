# Projetar persistência, concorrência e migrações

Type: `grilling`
Status: `resolved`
Blocked by: 01, 04, 05

## Question

Como mapear o domínio e a trilha de auditoria para persistência, preservando unicidade, histórico, transações e consistência diante de comandos concorrentes, e como evoluir esse schema por migrações?

## Answer

### Modelo relacional

- O adapter PostgreSQL usa um schema relacional normalizado. `jsonb` fica restrito aos envelopes tipados e versionados de auditoria e idempotência; aggregates, relacionamentos e históricos não são documentos.
- IDs de domínio são UUIDs gerados pela aplicação. Instantes autoritativos são `timestamptz` em UTC, produzidos pelo relógio injetável e persistidos sem substituição por defaults do banco.
- As raízes mutáveis ficam em `jobs`, `candidates` e `applications`, cada uma com `version` inteira monotônica, `created_at` e `updated_at`. `jobs` também materializa `configuration_frozen_at`; a primeira Application o preenche e incrementa a versão do Job no mesmo commit.
- O Job é normalizado em `jobs`, `stages` e `criteria`. Posições são inteiros não negativos e únicos em seu contêiner; nomes normalizados são persistidos junto ao valor original e únicos por Hiring Process ou Stage. Uma Stage com Criteria não pode ser removida: o Recruiter deve retirar explicitamente seus Criteria antes de reconfigurar o Hiring Process.
- `candidates` preserva nome, e-mail original e e-mail normalizado. O e-mail normalizado é único em toda a organização.
- `applications` referencia Candidate, Job e Stage atual, contém Application Status e Resume Snapshot e possui unicidade permanente em `(candidate_id, job_id)`. FKs compostas garantem que a Stage atual pertença ao Job da Application.
- Stage Transitions, Evaluations e suas respostas, Interview Records e seus participantes, Application Notes, Application Decisions e suas referências a Evaluations ocupam tabelas próprias append-only. FKs compostas preservam pertencimento à mesma Application, Job, Stage e autoria onde a regra exigir.
- Cada participante de entrevista é um `Interview Participant Snapshot` ordenado, com nome, papel `candidate`, `interviewer` ou `other` e `actor_id` opcional para um Recruiter conhecido. Nome e papel são preservados mesmo que o Actor mude; participantes externos não viram Actors.
- `supersedes_evaluation_id` é único e só pode apontar para uma Evaluation anterior da mesma Application, Stage e autoria. Correções formam uma cadeia linear; duas correções concorrentes da mesma antecessora resultam em um sucesso e um conflito.
- Actors, hashes de tokens e allowlists de automações usam tabelas próprias. A auditoria usa `audit_entries` e uma relação normalizada de recursos para suportar filtros; seu payload contém nome e versão de schema e os campos tipados definidos para a operação.
- O schema reforça com PKs, FKs, FKs compostas, `UNIQUE` e `CHECK` todas as invariantes declarativas representáveis. Regras temporais ou que atravessam conjuntos de linhas permanecem nos handlers transacionais. Não há triggers de regra de negócio.
- O papel de runtime não recebe `UPDATE` nem `DELETE` nas tabelas imutáveis. O proprietário usado por migrações é separado. Alterações e exclusões permanentes de históricos não fazem parte das interfaces dos stores.

### Concorrência otimista

- Todo comando que atua sobre Job, Candidate ou Application existente recebe `expectedVersion` na interface da aplicação. HTTP publica a versão como `ETag`, exige `If-Match`, retorna `428 Precondition Required` quando ausente e `412 Precondition Failed` quando divergente.
- Alterações do estado da raiz incrementam sua versão. Mudanças de Job incluem detalhes, Status, Hiring Process, Evaluation Rubric e o primeiro congelamento; mudanças de Candidate incluem nome ou e-mail; mudanças de Application incluem Stage ou Application Status.
- `SubmitEvaluation`, `RecordInterview` e `AddApplicationNote` verificam a versão da Application sob lock, mas não a incrementam. Registros imutáveis concorrentes não se invalidam entre si, enquanto uma mudança concorrente de Stage ou Status invalida um comando baseado em estado antigo.
- Criações de Job e Candidate não usam token. `CreateApplication` também não usa token: trava o Job e usa a configuração válida no instante do commit. A corrida com reconfiguração é serializada; se a criação vencer, congela a configuração, e se a reconfiguração vencer, a Application usa a nova configuração.
- O adapter HTTP produz ETags fortes vinculadas ao tipo, ID e versão do recurso. O valor numérico continua disponível no resultado tipado da aplicação para callers não HTTP.

### Transações, locks e auditoria

- Comandos executam em `READ COMMITTED` e travam a raiz relevante com `SELECT ... FOR UPDATE` antes de validar a versão e as precondições dependentes do estado. Quando mais de uma raiz precisar de lock, a ordem global é Job, Candidate e Application, com IDs em ordem crescente dentro da mesma categoria.
- Constraints são a última defesa contra corridas. A tentativa de mutação roda em um savepoint: violações esperadas, identificadas por SQLSTATE e nome estável da constraint, voltam ao savepoint, viram falhas discriminadas e permitem gravar a auditoria `rejected`. Erros SQL inesperados abortam tudo como falha de infraestrutura.
- Um sucesso confirma atomicamente a mutação, todos os históricos derivados, a auditoria e o resultado idempotente. Uma rejeição confirma apenas sua auditoria e seu resultado idempotente. Falha de infraestrutura faz rollback integral e não cria resultado definitivo reutilizável.
- Divergência de `expectedVersion` que alcança a aplicação é uma tentativa rejeitada e auditada. Ausência ou sintaxe inválida de `If-Match`, recusada no adapter antes do dispatch, permanece no logging operacional.
- O instante e IDs são calculados uma vez pela aplicação e compartilhados entre fatos produzidos pelo mesmo comando. Nenhum handler abre transações aninhadas ou decide `commit` e `rollback`.

### Idempotência

- `idempotency_records` é único por `(actor_id, key)` e guarda fingerprint canônico de método, rota e payload, expiração, resultado da aplicação e metadados necessários para reconstruir status, corpo e headers originais.
- A coordenação usa `pg_try_advisory_xact_lock` sobre uma chave estável derivada de Actor e Idempotency Key. Não obter o lock produz o conflito “em andamento”; obter o lock permite verificar replay ou executar.
- O `context` de `execute` transporta um descritor técnico opcional de idempotência. A implementação persiste um envelope versionado do resultado da aplicação na mesma transação de domínio e auditoria. Em replay, devolve esse envelope sem redispatch nem nova auditoria; o HTTP reconstrói deterministicamente a resposta e conserva Correlation ID e Operation ID originais.
- Crash ou rollback libera o advisory lock e não deixa estado `pending`; sem registro confirmado, uma tentativa posterior pode executar. Registros confirmados podem ser removidos depois da garantia de 24 horas conforme a política de retenção a ser definida.

### Stores e consultas

- `TransactionManager.run` entrega uma Unit of Work com stores transacionais tipados para Jobs, Candidates, Applications e Actors/Audit. Os stores operam em aggregates e históricos, não em repositories CRUD genéricos, e não expõem Kysely, SQL, `commit` ou `rollback`.
- Consultas usam stores de projeção separados e moldados aos requests públicos. PostgreSQL e memória implementam as mesmas interfaces e os mesmos resultados de versão e concorrência; a implementação em memória serializa transações e oferece rollback real de seu estado.
- Listas usam keyset pagination pelos pares de ordenação já definidos, nunca `OFFSET`. O cursor versionado carrega a posição e um hash da consulta e dos filtros, validado antes de consultar.
- Detalhes compostos executados em mais de um statement usam transação `REPEATABLE READ READ ONLY`; consultas resolvidas por um único statement usam `READ COMMITTED`.
- Busca de Candidates é substring case-insensitive sobre nome e e-mail normalizados. A migração habilita `pg_trgm` e cria índices GIN; espaços externos são removidos, sem apagar acentos dos nomes.
- Índices cobrem todas as FKs, unicidades, filtros e pares de ordenação das listas e da auditoria. Índices parciais só são usados quando o predicado corresponder diretamente a uma consulta definida.

### Migrações

- Migrações Kysely ordenadas e versionadas vivem no repositório e são aplicadas por comando explícito antes do start da aplicação, nunca automaticamente durante o bootstrap HTTP.
- Cada migração roda em transação quando o PostgreSQL suportar a operação. A migração que habilita uma extensão ou executa operação não transacional deve declarar isso e ser isolada.
- Migrações aplicadas são imutáveis; qualquer correção entra em uma nova migração. O caminho suportado é somente para frente.
- Bancos locais descartáveis são recriados por comandos separados de reset e seed. Não há promessa de `down` seguro sobre dados reais, e seeds ou fixtures nunca fazem parte das migrações de schema.
