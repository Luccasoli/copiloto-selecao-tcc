# Escolher a stack e a arquitetura de módulos

Type: `grilling`
Status: `resolved`
Blocked by: 02, 04

## Question

Quais linguagem, framework, banco de dados e organização de módulos oferecem a implementação mais simples e testável para os fluxos definidos, com interfaces profundas e seams reais para persistência, identidade e futuros callers automatizados?

## Answer

### Stack e execução

- O backend usa TypeScript estrito sobre Node.js 24 LTS, módulos ESM e compilação com `tsc`, sem bundler.
- `npm` gerencia dependências e fixa suas versões no lockfile; `tsx` executa scripts TypeScript durante o desenvolvimento.
- Fastify implementa o adapter HTTP, TypeBox define e valida os contratos, PostgreSQL é o banco de dados e Kysely sobre `pg` oferece SQL tipado, migrações e transações explícitas.
- Bun foi descartado: sua toolchain mais compacta não elimina o type-checking nem as dependências da aplicação, enquanto Node.js oferece uma base mais conservadora e reproduzível para avaliação acadêmica.

### Forma da aplicação

- O sistema é um monólito modular organizado pelas capacidades `jobs`, `candidates`, `applications`, `evaluations` e `actors/audit`.
- A interface pública da camada de aplicação possui duas operações tipadas: `execute(command, context)` para mutações e `query(request, context)` para leituras. Commands e requests são uniões discriminadas; o contexto transporta Actor, delegação e correlação.
- HTTP, testes e futuros callers automatizados atravessam essa mesma interface. Conceitos de transporte ou de agentes não entram no domínio.
- Módulos colaboram de forma síncrona e explícita. O módulo dono do resultado principal coordena o caso de uso e consome interfaces internas estreitas dos demais módulos. Não há event bus interno; eventos de domínio só serão introduzidos quando existir um consumidor real.

### Domínio, contratos e falhas

- Regras são implementadas com funções puras, value objects e aggregates independentes de framework. Dependências são recebidas por factories, com IDs e relógio injetáveis para testes determinísticos.
- Não há decorators, container de injeção, classes-base genéricas ou estado implícito de ORM.
- TypeBox define os schemas de comandos e consultas na interface de aplicação, reutilizados pelo adapter HTTP. Value objects e aggregates reafirmam as invariantes, sem confiar na validação do caller.
- Falhas esperadas são resultados discriminados com códigos estáveis; exceções ficam reservadas a defeitos e falhas de infraestrutura.

### Persistência e transações

- Kysely e tipos de banco ficam confinados ao adapter PostgreSQL, que converte linhas para objetos do domínio. Não há entidades ORM, lazy loading nem uma interface genérica de repository para cada entidade.
- Cada `execute` abre uma transação por meio do seam `TransactionManager`. O handler usa stores tipados e persiste a mutação e sua auditoria antes do mesmo commit.
- Rejeições de domínio são auditadas em uma transação sem mutação. Se a auditoria de um sucesso falhar, todo o comando falha.
- PostgreSQL e uma implementação em memória são os dois adapters reais desse seam, destinados respectivamente à execução e aos testes rápidos.

### Estrutura e dependências

- O repositório contém um único package Node, não um monorepo.
- `src/domain/<module>` contém linguagem e invariantes; `src/application/<module>` contém handlers e interfaces internas; `src/application/contracts` contém comandos, consultas, resultados e contexto; `src/adapters/http` e `src/adapters/postgres` contêm os adapters; `src/bootstrap` faz composição e configuração.
- Testes unitários ficam próximos dos módulos e testes de integração em uma área separada.
- Dependências apontam para dentro: domínio não importa application, adapters, Fastify ou Kysely; bootstrap é a única raiz de composição.
