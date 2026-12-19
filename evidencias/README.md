# Evidências dos experimentos

Esta pasta reúne o material bruto dos experimentos descritos na monografia: os protocolos, as execuções com o modelo de linguagem, os dados da comparação com classificadores (QP3) e os relatórios escritos a partir deles. Todo o material é sintético. Nenhum dado é de pessoa real.

A pasta foi publicada em dezembro de 2026, depois da defesa, a pedido da banca. O código do copiloto não mudou: ele é o mesmo da versão `v1.0-defesa`.

## O que há em cada pasta

| Pasta | Conteúdo | Seção da monografia |
| --- | --- | --- |
| `protocolos/` | Protocolos do experimento (QP2), da QP1 e da QP3, como registrados antes das execuções | Metodologia |
| `execucoes/qp1-gemini-3.8-flash/` | QP1: 18 avaliações (6 currículos × 3 repetições) com o `gemini-3.8-flash` | Resultados, QP1 |
| `execucoes/p8-coleta-gemini-3.8-flash/` | QP2, coleta final: 180 avaliações (12 perfis × 5 versões × 3 repetições) | Resultados, QP2 |
| `execucoes/p7-piloto-gemini-3.8-flash/` | Piloto da coleta (portão P7): 15 avaliações de um perfil | Resultados, ensaio e piloto |
| `execucoes/ensaio-p5-v4/` | Ensaio local (portão P5), com o modelo local `llama3.1:8b` | Resultados, ensaio e piloto |
| `execucoes/preliminar-llama3.1-8b-t0/` | Coleta preliminar, anterior ao protocolo; não integra os resultados | Resultados, ensaio e piloto |
| `qp3/comparacao-2026-10-20/` | QP3: respostas brutas do Jev e do Laya e os scripts usados | Resultados, QP3 |
| `qp3/teste-laya-2026-10-11/` | Teste exploratório do Laya, anterior à QP3 | Metodologia, QP3 |
| `relatorios/` | Relatórios de cada etapa, incluindo os do anonimizador (conjuntos de desenvolvimento e reservado) | Resultados |

Cada pasta de execução tem:

- `manifest.json`: o modelo, os parâmetros e as versões do grafo e do anonimizador usados;
- `runs.jsonl`: uma linha por avaliação, com as entradas, as respostas e o horário (UTC);
- `results.csv` e `roles.csv`: as tabelas extraídas dos registros;
- `report.md` ou `analysis.md`: o resumo gerado pelo executor.

Os protocolos e os relatórios foram copiados do repositório de desenvolvimento sem mudança de conteúdo. Só os links entre arquivos foram ajustados para a organização desta pasta. A transcrição de uma conversa de orientação, citada em dois protocolos, não foi publicada, e a citação ficou como texto, sem link.

Os conjuntos de dados (currículos, gabarito da QP1, perfis e identidades da QP2 e casos do anonimizador) estão no código, em `agent-selection-copilot/fixtures/`.

## Ordem dos acontecimentos

A [cronologia](CRONOLOGIA.md) lista, com data e hora, quando cada conjunto de dados e cada protocolo foi registrado e quando cada execução aconteceu.

Uma ressalva: os registros dos conjuntos de dados e dos protocolos foram feitos no repositório de desenvolvimento, que é privado. Este repositório público foi criado depois, com o histórico compactado num único commit. Por isso, quem lê de fora pode conferir os horários das execuções nos próprios registros desta pasta, mas não pode conferir de forma independente as datas de registro do gabarito e dos protocolos.
