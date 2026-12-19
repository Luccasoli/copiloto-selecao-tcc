# Copiloto de seleção

Código do Trabalho de Conclusão de Curso *Copiloto baseado em modelos de linguagem para apoio à avaliação de candidaturas em sistemas de acompanhamento de candidatos*. Um ATS (sistema de acompanhamento de candidatos) mantém vagas, inscrições e avaliações oficiais; um copiloto separado lê o ATS, sugere uma avaliação por critério com o trecho do currículo que sustenta cada nota e só grava uma avaliação oficial quando o recrutador confirma.

> Todos os dados deste repositório são **sintéticos**. O sistema não é adequado para dados pessoais reais.

## Componentes

| Pasta | O que é | Porta |
| --- | --- | --- |
| [`be-ats/`](be-ats/README.md) | ATS: domínio de seleção, API REST e servidor MCP (Node.js, Fastify, PostgreSQL). Sem modelo de linguagem | 3000 |
| [`agent-selection-copilot/`](agent-selection-copilot/README.md) | Copiloto de seleção: chat, grafo de avaliação (Critério → Consistência → Consolidador), anonimizador, auditoria e Confirmar (Node.js, LangGraph.js) | 3002 |
| [`fe-ats-recruiter-portal/`](fe-ats-recruiter-portal/README.md) | Portal do recrutador, com o chat do copiloto na tela de inscrições da vaga (React) | 5173 |
| [`fe-ats-candidate-portal/`](fe-ats-candidate-portal/README.md) | Portal do candidato: inscrição em vagas abertas (React) | 5174 |

## Como rodar

Único pré-requisito: Docker com Docker Compose.

```sh
# 1. Chave do modelo (opcional; sem ela, o copiloto sobe sem modelo)
cp .env.example .env    # preencha GEMINI_API_KEY

# 2. Banco: migrações e dados sintéticos de demonstração
docker compose --profile tools run --rm migrate
docker compose --profile tools run --rm seed

# 3. Tudo no ar
docker compose up -d
```

Depois, abra o portal do recrutador em <http://localhost:5173>, entre numa vaga e use o chat do copiloto. O portal do candidato fica em <http://localhost:5174>.

### Modelo de linguagem

O copiloto usa o `gemini-3.8-flash`, com a mesma configuração dos experimentos da monografia (temperatura zero, saída estruturada). A chave é de quem roda o sistema: crie uma no Google AI Studio e coloque em `GEMINI_API_KEY`, no `.env`. Sem chave, o ATS e os portais funcionam normalmente, e o copiloto responde que o modelo está indisponível.

Alternativa sem chave, com o modelo local `llama3.1:8b` (Ollama). Não é o modelo dos experimentos, e os resultados são diferentes:

```sh
docker compose -f docker-compose.yml -f docker-compose.ollama.yml up -d
```

### Registros de execução (opcional)

```sh
docker compose --profile observability up -d phoenix
```

Os registros de cada Avaliar e Auditar ficam em <http://localhost:6006> (Arize Phoenix).

## Evidências dos experimentos

Os protocolos, as execuções brutas e os relatórios dos experimentos da monografia estão em [`evidencias/`](evidencias/README.md), com uma [cronologia](evidencias/CRONOLOGIA.md) dos registros e das execuções.

## Testes

```sh
docker compose --profile verify run --rm verify             # ATS: tipos, lint, testes e verificações
docker compose --profile verify down                        # limpa o banco de verificação antes de rodar de novo
docker compose run --rm selection-copilot npm test          # copiloto
docker compose run --rm frontend-recruiter npm test         # portal do recrutador
docker compose run --rm frontend-candidate npm test         # portal do candidato
```

## Avaliação

Os conjuntos sintéticos usados na avaliação ficam em [`agent-selection-copilot/fixtures/`](agent-selection-copilot/fixtures/): os currículos e o gabarito da QP1 (`quality/`), os perfis com identidades controladas da QP2 (`experiment/`) e os casos de desenvolvimento e o conjunto reservado do anonimizador (`redaction/`). As execuções em lote usam `npm run experiment:quality`, `npm run experiment:bias` e `npm run redaction:report` no copiloto.

A especificação do ATS está em [`be-ats/docs/especificacao/`](be-ats/docs/especificacao/spec.md), e as decisões de arquitetura, em [`be-ats/docs/adr/`](be-ats/docs/adr/).
