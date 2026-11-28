# Definir o núcleo de domínio e suas invariantes

Type: `grilling`
Status: `resolved`
Blocked by:

## Question

Qual é o modelo mínimo e coerente de entidades, value objects, relacionamentos, ciclos de vida e invariantes para Jobs, Candidates, Applications, Hiring Processes, Stages, Stage Transitions e Resume Snapshots, incluindo os comportamentos permitidos e proibidos em cenários-limite?

## Answer

### Entidades e relacionamentos

- `Job` possui identidade opaca e contém exclusivamente um `Hiring Process`, criado junto com ele, sem ciclo de vida independente, compartilhamento ou transferência.
- `Hiring Process` contém uma sequência ordenada de `Stages` com identidade própria. Nasce com `Screening`, `Interview` e `Offer`, nessa ordem.
- `Candidate` possui identidade opaca, nome atual editável e e-mail editável, normalizado e globalmente único na organização.
- `Application` representa permanentemente a participação de um `Candidate` em um `Job`. A combinação Candidate–Job é única, inclusive após encerramento e reabertura.
- Cada `Application` contém exatamente um `Resume Snapshot` textual, obrigatório e imutável, e referencia sua Stage atual.
- Cada mudança de Stage acrescenta um `Stage Transition` imutável, pertencente à Application, com identidades das Stages de origem e destino, instante UTC gerado pelo sistema e ator iniciador.

Todas as entidades usam IDs opacos e estáveis. Instantes autoritativos do sistema são registrados em UTC e nunca aceitos do caller. O instante de ocorrência de uma entrevista é uma exceção explícita: constitui fato informado pelo Recruiter e é preservado separadamente do instante em que o sistema registrou essa informação.

### Ciclo de vida do Job

- Estados: `draft`, `open` e `closed`.
- Transições permitidas: `draft → open`, `open → closed` e `closed → open`.
- Um Job nunca retorna a `draft`.
- Apenas Jobs abertos aceitam novas Applications.
- Fechar um Job não encerra nem congela suas Applications; elas continuam operáveis.
- Reabrir um Job volta a permitir novas Applications.

### Configuração do Hiring Process

- Antes da primeira Application, Recruiters podem adicionar, renomear, reordenar e remover Stages.
- O processo deve sempre conservar ao menos uma Stage.
- Nomes de Stage devem ser não vazios e únicos no processo após normalização de caixa e espaços.
- Renomear ou reordenar uma Stage não altera sua identidade.
- A criação da primeira Application congela permanentemente a estrutura do Hiring Process.

### Criação e ciclo de vida da Application

- A criação exige Candidate existente, Job aberto, inexistência da combinação Candidate–Job e Resume Snapshot não vazio após remoção de espaços.
- A Application nasce com status `active` na primeira Stage do processo. Essa colocação inicial não gera Stage Transition.
- Estados: `active`, `hired`, `rejected` e `withdrawn`.
- Uma Application ativa pode assumir qualquer estado terminal a partir de qualquer Stage.
- Qualquer estado terminal pode ser explicitamente reaberto como `active`, preservando a Stage atual.
- O status é independente da Stage: contratação, rejeição e desistência não exigem uma Stage específica.

### Movimentação entre Stages

- Apenas Applications ativas podem mudar de Stage.
- O destino deve ser uma Stage diferente pertencente ao Hiring Process do mesmo Job.
- Avanços, saltos e retornos são permitidos; adjacência não é obrigatória.
- Toda mudança válida cria exatamente um Stage Transition; o histórico nunca é alterado ou removido.
- Applications encerradas devem ser reabertas antes de qualquer movimentação.

### Preservação e proibições

- Alterar nome ou e-mail do Candidate não altera Applications nem Resume Snapshots existentes; o novo e-mail continua sujeito à unicidade global.
- Resume Snapshots não podem ser substituídos nem versionados nesta etapa.
- Jobs, Candidates e Applications não sofrem exclusão definitiva. Jobs fecham e Applications encerram, preservando identidade e histórico.
- São inválidos: criar Application em Job não aberto; duplicar Candidate por e-mail normalizado; duplicar Application por Candidate–Job; usar snapshot vazio; mover para Stage do processo de outro Job; mover para a mesma Stage; mover Application encerrada; ou editar Stages depois da primeira Application.
