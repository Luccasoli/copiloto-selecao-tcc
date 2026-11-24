# Definir a operação local e a observabilidade

Type: `grilling`
Status: `resolved`
Blocked by: 06, 07, 08

## Question

Quais configuração, empacotamento, health checks, logging operacional, inicialização, encerramento e instruções de execução são necessários para que o backend e seu PostgreSQL sejam reproduzíveis localmente e demonstráveis no contexto acadêmico?

## Answer

### Ambiente e empacotamento

- O único pré-requisito do host é Docker com Compose. Node.js, npm, PostgreSQL e todas as ferramentas de desenvolvimento e verificação executam em containers.
- O Dev Container é o fluxo principal de desenvolvimento e reutiliza o serviço de desenvolvimento do Compose. A execução direta com `docker compose` permanece como alternativa documentada, sem exigir `make`, `just` ou npm no host.
- O ambiente possui perfis distintos: `dev`, com código montado, dependências em volume e `tsx` em watch mode; `demo`, com imagem imutável e sem bind mounts; e verificação, com PostgreSQL separado e descartável.
- O Dockerfile multi-stage usa imagens oficiais Alpine de Node.js 24 e gera uma imagem final somente com código compilado e dependências de produção. Node.js e PostgreSQL são fixados por versão exata e digest; dependências npm são fixadas pelo lockfile e instaladas com `npm ci`.
- A compatibilidade com `musl` é parte do ambiente suportado e deve ser exercitada pelo build e pelas suítes. O container de demonstração roda como usuário não-root, com filesystem somente leitura, capabilities removidas, `no-new-privileges` e `tmpfs` apenas onde necessário.

### Configuração e rede

- A demonstração é zero-config: valores locais, dados e credenciais inteiramente sintéticos são versionados e documentados como inseguros para qualquer ambiente real.
- Configurações substituíveis entram por variáveis de ambiente, são validadas antes da abertura da porta e falham imediatamente quando ausentes ou inválidas. Segredos e URLs com credenciais nunca aparecem em logs.
- Somente o backend é publicado, em `127.0.0.1:3000`. PostgreSQL permanece na rede interna do Compose e é alcançado pelo backend, Dev Container e ferramentas da IDE como `postgres:5432`.
- O PostgreSQL de desenvolvimento usa volume nomeado e sobrevive a reinicializações. Nenhuma subida remove dados, aplica seed ou executa reset implicitamente.

### Inicialização, dados e comandos

- Migrações são aplicadas por um container de tarefa antes do backend e nunca pelo bootstrap HTTP. O backend valida a conexão e a versão esperada do schema antes de ficar pronto.
- Serviços de tarefa oferecem comandos estáveis para `migrate`, `seed`, `reset`, `verify` e `demo`. O reset destrói somente o banco local descartável; o seed exige banco migrado e vazio.
- A demonstração executa reset, migrações, seed e o roteiro automatizado completo. A verificação cria PostgreSQL isolado, aplica migrações, executa typecheck, lint e testes e remove seus containers e volumes ao terminar.
- O README documenta comandos exatos para Dev Container, Compose direto, desenvolvimento, migração, seed, reset, verificação, demonstração, inspeção de logs e encerramento.

### Integração com a IDE

- `.devcontainer/devcontainer.json` reutiliza o Compose, monta o workspace, usa usuário não-root e instala dependências em volume nomeado. Seu `postCreateCommand` executa `npm ci` e migrações idempotentes, sem reset ou seed.
- `.vscode/tasks.json` expõe tarefas para migrar, iniciar o backend, verificar, resetar, semear e demonstrar. `.vscode/launch.json` depura o backend dentro do Dev Container, executa a migração como pré-requisito e reinicia em watch mode quando o código muda.
- Execuções normais e de debug usam o terminal integrado, preservando todo o console do serviço e permitindo interrupção e reinício explícitos. Abrir a IDE não inicia o backend automaticamente, evitando processos duplicados.
- As recomendações do Dev Container incluem apenas extensões necessárias a TypeScript, lint, testes e acesso ao PostgreSQL.

### Health checks e logging

- `GET /health/live`, fora de `/v1` e sem autenticação, confirma apenas que o processo responde. `GET /health/ready` confirma conexão com PostgreSQL e schema na versão esperada. Ambos retornam respostas mínimas, sem detalhes internos.
- PostgreSQL possui health check próprio; o container de migração aguarda o banco e o backend depende da conclusão das migrações. O Compose usa readiness para declarar o backend disponível.
- O logger nativo do Fastify/Pino escreve logs estruturados em JSON para `stdout` e `stderr`. Cada requisição registra nível, instante, rota, método, status, duração e `correlationId`, além de `operationId` quando existente.
- Tokens, headers sensíveis, payloads, Resume Snapshots e dados pessoais não são registrados. O perfil `dev` pode formatar logs para leitura humana; `demo` preserva JSON.
- Logging operacional e Audit Entries são mecanismos separados. Prometheus, OpenTelemetry, tracing distribuído, dashboards e SLOs ficam fora desta etapa.

### Encerramento e limite operacional

- O processo trata `SIGTERM` e `SIGINT`, para de aceitar requisições, aguarda as requisições em andamento, fecha o pool PostgreSQL e termina dentro de um timeout alinhado ao `stop_grace_period` do Compose. Os containers usam `init: true`.
- O escopo operacional cobre Dev Container, Docker Compose local e execução automatizada em CI. Kubernetes, Helm, cloud, TLS, reverse proxy, backups, recuperação de desastre e operação de produção não fazem parte desta especificação.
