# Projetar proveniência e auditoria das ações

Type: `grilling`
Status: `resolved`
Blocked by: 02, 03

## Question

Como atribuir ações e resultados a atores humanos ou automatizados e registrar uma trilha auditável que sustente comparações acadêmicas futuras, sem introduzir prompts, modelos ou conceitos de LLM no domínio ATS?

## Answer

### Atores e atribuição

- `Actor` é a identidade persistente que inicia uma ação, com tipo `recruiter` ou `automation`, ID estável, nome exibível atual e estado ativo ou inativo.
- Um Actor desativado não inicia novas ações, mas nunca é apagado; registros históricos preservam a referência ao seu ID mesmo após renomeação ou desativação.
- Uma automação pode indicar opcionalmente o Recruiter em nome de quem opera. O Actor continua sendo a autoria técnica, e o Recruiter delegado registra a responsabilidade humana sem substituir essa autoria. Automações também podem operar sem delegação.
- Regras autorais, como substituir apenas a própria Evaluation, comparam o `actor_id`; a delegação não torna dois Actors equivalentes.
- Registros de domínio que materializam ações ou resultados preservam `actor_id` e instante próprios. Isso inclui, conforme aplicável, Stage Transitions, Evaluations, Interview Records, Application Notes, Application Decisions e alterações de recursos mutáveis.

### Operações auditadas

- Toda tentativa de comando que alcança a camada de aplicação gera uma entrada de auditoria imutável, tenha terminado em sucesso ou rejeição de domínio. Consultas de leitura não são auditadas nesta etapa.
- A atribuição existente nos registros de domínio e a auditoria operacional são complementares: a primeira mantém a autoria junto ao fato de negócio; a segunda registra a tentativa e seu resultado.
- Cada entrada contém `operation_id` único gerado pelo sistema, nome e versão estáveis da operação, Actor, Recruiter delegado opcional, instante UTC gerado pelo sistema, recursos envolvidos e resultado `succeeded` ou `rejected`.
- Uma rejeição registra uma categoria estável de falha, sem stack trace. Falhas anteriores à identificação do Actor e eventos de infraestrutura pertencem ao logging operacional, não a esta trilha de domínio.

### Correlação e conteúdo

- O caller pode fornecer um `correlation_id` para agrupar uma execução e um `causation_id` que referencia a operação auditada que motivou a atual. Nenhum dos dois codifica arquitetura de agente, modelo, prompt ou experimento.
- O conteúdo auditado segue um esquema tipado e versionado por operação, em vez de copiar requisições e respostas completas.
- A entrada registra referências, campos alterados e valores anteriores ou novos apenas quando o esquema da operação os exigir para preservar o histórico. Resume Snapshots, justificativas, notas, evidências, comentários e outros textos livres não são duplicados automaticamente.
- Autenticação, autorização e as políticas futuras de retenção ou anonimização também se aplicam à trilha, mas suas regras concretas pertencem aos tickets próprios.

### Integridade e consulta

- Entradas de auditoria não podem ser editadas nem excluídas pela API.
- Uma mutação bem-sucedida e sua entrada de auditoria são confirmadas atomicamente. Se a auditoria não puder ser persistida, o comando inteiro falha. Tentativas rejeitadas são persistidas sem mutação de domínio.
- A trilha oferece uma consulta paginável, ordenada por `occurred_at` e `operation_id`, com filtros por intervalo temporal, Actor, tipo de Actor, operação, recurso, resultado e `correlation_id`.
- O ATS expõe fatos, não métricas ou agregações experimentais. Comparações acadêmicas futuras derivam suas métricas externamente a partir dessa interface genérica.
