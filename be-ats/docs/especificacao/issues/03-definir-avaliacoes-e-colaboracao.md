# Definir avaliações e colaboração no processo seletivo

Type: `grilling`
Status: `resolved`
Blocked by: 01

## Question

Quais registros adicionais — avaliações, critérios, recomendações, entrevistas ou notas — são necessários para que Recruiters avaliem Applications e para que futuros agentes possam produzir resultados comparáveis sem dominar o modelo do ATS?

## Answer

### Rubrica e critérios

- Cada Job possui uma `Evaluation Rubric` composta por critérios ordenados e associados individualmente a uma Stage do seu Hiring Process.
- Recruiters podem reconfigurar a rubrica enquanto o Hiring Process ainda for configurável. A criação da primeira Application exige ao menos um critério em cada Stage e congela permanentemente a rubrica junto com a estrutura do processo.
- Cada critério possui identidade estável, nome não vazio e descrição. Nomes normalizados são únicos dentro da mesma Stage.

### Evaluations

- Uma `Evaluation` é um parecer imutável sobre uma Application na Stage que ela ocupa no momento da submissão. Ela responde exatamente uma vez a todos os critérios daquela Stage.
- Cada resposta contém uma nota inteira de 1 a 5 e uma evidência textual não vazia. A Evaluation também exige uma recomendação geral `strong_no`, `no`, `yes` ou `strong_yes` e aceita um comentário final opcional.
- Vários autores podem avaliar a mesma Application e Stage, sem agregação ou escolha automática de um parecer vencedor.
- Uma correção cria uma nova Evaluation que declara substituir uma Evaluation anterior do mesmo autor. A substituída permanece no histórico; um autor nunca substitui o parecer de outro.
- Recomendações são insumos informativos: não movem a Application nem alteram seu Status automaticamente.

### Contexto colaborativo

- Um `Interview Record` registra imutavelmente uma entrevista relativa a uma Application e Stage, seus participantes e resumo. `occurred_at` é um fato em UTC informado pelo Recruiter, não pode estar no futuro, e `recorded_at` é gerado pelo sistema para tornar eventual registro tardio visível.
- Uma `Application Note` registra imutavelmente texto colaborativo sobre uma Application e pode indicar a Stage a que se refere.
- Uma Evaluation pode referenciar um Interview Record. Todos esses registros são compartilhados entre os Recruiters autorizados; não existem rascunhos privados, edição nem exclusão do histórico.

### Decisões

- `MoveApplicationToStage`, `HireApplication`, `RejectApplication`, `WithdrawApplication` e `ReopenApplication` criam atomicamente um `Application Decision` imutável além de aplicar a transição já definida.
- O registro contém o tipo e o resultado da decisão, a justificativa, as Evaluations usadas como apoio e a atribuição temporal e autoral. A justificativa é não vazia, exceto no caso de desistência, em que é opcional.
- Referenciar Evaluations é opcional e nunca constitui pré-condição da decisão. A ausência de parecer permanece observável em vez de incentivar uma Evaluation artificial.
- As Evaluations referenciadas devem pertencer à mesma Application. Uma Application Decision não altera nem invalida os pareceres que cita.

### Comandos e consultas

- `ReconfigureEvaluationRubric` substitui atomicamente a lista ordenada de critérios por Stage e segue a mesma janela de configuração e congelamento do Hiring Process.
- `SubmitEvaluation` cria um parecer completo para a Stage atual e aceita opcionalmente a identidade de uma Evaluation anterior do mesmo autor que será substituída.
- `RecordInterview` e `AddApplicationNote` acrescentam contexto sem alterar Stage ou Application Status.
- O detalhe da Application expõe rubrica aplicável, Evaluations com sua cadeia de substituição, Interview Records, Application Notes e Application Decisions. Consultas preservam autores e as ordens cronológicas de criação e ocorrência.
- A representação concreta de atores e as regras HTTP de autorização serão definidas nos tickets de auditoria e contrato HTTP.
