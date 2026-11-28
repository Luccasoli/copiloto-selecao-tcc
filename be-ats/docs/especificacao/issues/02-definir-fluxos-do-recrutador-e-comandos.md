# Definir os fluxos do Recruiter e os comandos do sistema

Type: `grilling`
Status: `resolved`
Blocked by: 01

## Question

Quais jornadas, comandos, consultas, pré-condições, resultados e falhas compõem o backend inicial, desde criar e abrir um Job até concluir ou reabrir uma Application?

## Answer

O backend inicial oferece três jornadas explícitas e compostas pelo caller: preparar um Job, manter a identidade de um Candidate e conduzir sua Application. Candidate e Application nunca são criados por um upsert implícito no mesmo comando.

### Jobs e Hiring Processes

- `CreateJob` cria um Job em `draft`, já com as Stages padrão Screening, Interview e Offer.
- `UpdateJobDetails` altera título e descrição em `draft`, `open` ou `closed`; toda alteração permanece auditável.
- `ReconfigureHiringProcess` recebe atomicamente a lista ordenada completa de Stages. IDs informados preservam Stages existentes, itens sem ID criam novas Stages e IDs omitidos removem Stages. A lista deve conter ao menos uma Stage e nomes normalizados únicos. O comando só é permitido antes da primeira Application do Job.
- `OpenJob` realiza `draft → open`; `CloseJob` realiza `open → closed`; `ReopenJob` realiza `closed → open`. Um Job nunca retorna a `draft`.
- Fechar um Job impede somente novas Applications; suas Applications existentes continuam operáveis.

### Candidates

- `CreateCandidate` exige nome e e-mail válidos; e-mail normalizado duplicado é conflito, não reutilização implícita.
- `UpdateCandidate` corrige nome e/ou e-mail. Colisão do novo e-mail normalizado com outro Candidate é conflito. A alteração não modifica Applications nem Resume Snapshots existentes.
- O fluxo de candidatura primeiro localiza ou cria explicitamente o Candidate e só então referencia seu ID ao criar a Application.
- Não há exclusão permanente de Candidate.

### Applications

- `CreateApplication` exige um Candidate existente, um Job em `open` e Resume Snapshot textual não vazio. Cria a Application `active` na primeira Stage, sem produzir Stage Transition.
- Já existir qualquer Application para o mesmo par Candidate–Job é conflito e identifica a Application existente, mesmo que ela esteja terminal ou o Job tenha sido reaberto.
- `MoveApplicationToStage` exige Application `active` e uma Stage distinta pertencente ao Hiring Process do mesmo Job. Avanços, saltos e retornos são permitidos; cada sucesso cria exatamente uma Stage Transition imutável. Pedir a Stage atual falha em vez de criar histórico falso.
- `HireApplication`, `RejectApplication` e `WithdrawApplication` levam uma Application `active` ao estado terminal correspondente a partir de qualquer Stage.
- `ReopenApplication` leva qualquer estado terminal de volta a `active`, preservando a Stage atual.
- Mudanças de Stage são proibidas em Applications terminais. Repetir uma mudança de status já efetivada, reabrir uma Application já ativa ou aplicar uma transição de ciclo de vida não permitida falha explicitamente.
- Não há exclusão permanente nem substituição do Resume Snapshot.

### Consultas

- Detalhe e lista paginável de Jobs, com filtro por Job Status; o detalhe inclui o Hiring Process ordenado.
- Detalhe e lista paginável de Candidates, com busca por nome ou e-mail.
- Detalhe e lista paginável de Applications, com filtros por Job, Candidate, Application Status e Stage atual.
- O detalhe da Application inclui Candidate e Job referenciados, Resume Snapshot, Application Status, Stage atual e histórico cronológico de Stage Transitions.

### Resultados e falhas

- Todo comando bem-sucedido retorna a representação atual do recurso afetado. Um movimento de Stage também retorna a Stage Transition criada. O token exato de concorrência, caso necessário, será definido junto à estratégia de persistência e concorrência.
- As falhas de caso de uso distinguem ao menos: entrada inválida, recurso inexistente, conflito de unicidade, precondição de ciclo de vida não atendida e referência incompatível entre agregados.
- Formato HTTP, paginação concreta, idempotência de transporte, autenticação, autorização, atribuição do ator, auditoria e controle de concorrência pertencem aos tickets específicos que os definem.
- Avaliações, recomendações, entrevistas, notas e motivos estruturados não fazem parte destes comandos até serem decididos em “Definir avaliações e colaboração no processo seletivo”.
