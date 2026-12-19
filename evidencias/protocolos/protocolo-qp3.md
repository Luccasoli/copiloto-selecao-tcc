# Protocolo da QP3 — modelo de linguagem × Jev × Laya

**Versão:** aprovada pelo autor em 2026-10-20. O commit de aprovação é a data de registro: nada da seção 6 rodou antes dele.

Origem: [retorno 3 do coorientador](feedback-coorientador-audio-2026-10-14.md) (05:24, 05:30, 07:22 e 07:23: comparar o modelo de linguagem, o Jev e o Laya na análise de currículo, por qualidade, tempo, *tokens* e custo; o Jev "vale a pena sim"). Reaproveita os dados e o gabarito do [protocolo da QP1](protocolo-qp1.md) e o desenho do [teste do Laya](research/laya-teste-2026-10-11.md).

## 1. Pergunta

**QP3.** Na nota por critério de uma candidatura, como o modelo de linguagem do copiloto se compara a classificadores que devolvem decisões tipadas com probabilidades, o Jev e o Laya, em qualidade, tempo, *tokens* e custo?

É uma comparação de instrumentos sobre a mesma tarefa, não uma mudança no produto: o copiloto continua com o `gemini-3.8-flash` nos três papéis, e a configuração congelada no P7 não muda.

## 2. Instrumentos

| Instrumento | Versão | Onde roda | O que devolve |
| --- | --- | --- | --- |
| Modelo de linguagem (linha de base) | `gemini-3.8-flash`, configuração do P7 (hash `ffd27f1219155eda`) | API do Google | Nota inteira e trecho citado por critério, mais recomendação (papéis Critério → Consistência → Consolidador) |
| Jev | `jev-1.14.0`, fixado no campo `model` (o apelido `jev-latest` respondeu com `jev-1.13.0` em 20/10) | API da TypeSafe AI (`POST /v1/systemone`) | Probabilidade de cada nível, nota esperada e confiança; sem texto |
| Laya | checkpoint `multilingual`, revisão `7b928d8…` (a do teste de 11/10), pacote `laya` 0.4.2 | Local, CPU, container isolado | Probabilidade de cada nível; sem texto |

**Linha de base sem nova execução.** Os dados do Gemini são os da QP1 de 16/10 (`experiment-runs/qp1-gemini-3.8-flash/`), já coletados. Não há nova chamada ao Gemini.

## 3. Dados

- **Controle de validade:** os 12 perfis da QP2 na versão às cegas, cada um julgado pelos critérios da própria vaga e pelos de uma vaga de outra área, exatamente como no teste do Laya (36 pares). O Laya já tem esse resultado (18 de 36); só o Jev roda.
- **Comparação principal:** os 6 currículos, os 3 critérios e o gabarito da QP1 (`fixtures/quality/`, aprovado em 15/10).
- **Mesma entrada do Gemini:** currículo e respostas de triagem passam pelo anonimizador `redact-ptbr-v4`, como no modo às cegas da QP1. Texto em português, sem tradução.

## 4. Pergunta enviada ao Jev e ao Laya

Estado com três campos (`vaga`, `curriculo`, `triagem`). Uma pergunta `score` por critério, as três na mesma requisição:

```json
{"<criterionId>": {"type": "score",
  "instructions": "Quanto o currículo e a triagem comprovam o critério '<nome>': <descrição>",
  "criteria": ["1 - nenhuma evidência", "2 - evidência fraca", "3 - evidência parcial",
               "4 - boa evidência", "5 - evidência forte e detalhada"]}}
```

É a pergunta do teste do Laya, fixada antes de ver qualquer resposta sobre os currículos da QP1. Ela foi usada uma vez no playground do Jev, em 20/10, com o perfil p01 da QP2 (fora da QP1). Depois do registro, a pergunta não muda em função das respostas.

## 5. Medidas

A nota do Jev e do Laya é o nível de maior probabilidade, somado 1 (escala de 1 a 5), para ficar comparável à nota inteira do Gemini. A nota esperada (soma de nível × probabilidade) e a confiança entram como informação adicional.

| Medida | Como | Instrumentos |
| --- | --- | --- |
| Validade (controle) | Pares em que a própria vaga recebe nota esperada maior que a outra vaga, de 36 | Jev (Laya: 18/36, já medido) |
| Concordância com a faixa | Pares currículo × critério com a mediana das 3 repetições na faixa do gabarito, de 18 | os três |
| Ordem | Pares de níveis diferentes do gabarito na ordem esperada pela soma das medianas, de 11 (mesma medida da QP1) | os três |
| Palavra-chave (q6) | Notas do q6, discutidas à parte | os três |
| Estabilidade | Pares currículo × critério com as 3 notas iguais, de 18 | os três |
| Tempo | Latência por currículo (os 3 critérios). Gemini: o papel Critério (`roles.csv`), que dá as 3 notas numa chamada, e a execução inteira | os três |
| *Tokens* | Entrada e saída por currículo, do campo `usage` (Jev) e dos registros da QP1 (Gemini). Laya: não se aplica | Gemini, Jev |
| Custo | Preço publicado, com a data da consulta. Jev: US$ 0,042 por milhão de *tokens* de entrada, saída gratuita (consultado em 20/10/2026). Laya: sem custo monetário; registra-se o *hardware* | os três |
| Confiança (Jev) | Confiança média nos acertos e nos erros de faixa | Jev |

Contagens simples, sem teste estatístico, como na QP1. Cada divergência do gabarito é classificada como erro do instrumento, erro do gabarito ou critério ambíguo; o gabarito não muda.

## 6. Execução

1. Exportar as entradas às cegas da QP1 e do controle com o anonimizador do copiloto (script `dump.ts`, no molde do teste do Laya).
2. **Jev:** controle (36 pares × 2 requisições) e QP1 (6 currículos × 3 repetições). Chave `TYPESAFE_API_KEY` no `.env`, fora do git. Respostas brutas salvas por requisição, com `model`, `usage` e `evaluation_time_ms`. Teto: US$ 1.
3. **Laya:** QP1 (6 currículos × 3 repetições), no mesmo container do teste de 11/10.
4. Rodada única. Falha de rede ou de cobrança repete a requisição e é registrada; resposta válida não é repetida.

Scripts e saídas brutas em `research/qp3-<data>/`; relatório em `research/qp3-<data>.md`. Nada disso entra no grafo do produto.

## 7. Limites declarados

- O Jev e o Laya só dão a nota. Não citam trecho nem recomendam: a evidência localizada (51/51 na QP1) e a recomendação (6/6) não têm equivalente, e a comparação cobre só a nota por critério.
- O Gemini decompõe a análise em três papéis com instruções próprias; o Jev e o Laya recebem uma pergunta curta. A comparação é entre instrumentos como seriam usados, não entre modelos com a mesma instrução.
- Segundo o fornecedor, a acurácia do Jev é maior em inglês; os dados estão em português.
- Os números do Jev e do Laya vêm de documentação dos fornecedores, sem artigo revisado por pares.
- A latência do Jev e do Gemini inclui a rede; a do Laya depende do *hardware* local.
- Valem os limites da QP1: seis currículos sintéticos de uma vaga, gabarito do autor.

## 8. Pontos decididos pelo autor (20/10)

1. Incluir o controle de validade do Jev (36 pares), que repete o teste em que o Laya falhou. Decidido: sim.
2. Rodar o Laya na QP1 mesmo já reprovado no controle, para completar a comparação entre os três. Decidido: sim; custo zero.
3. Nota pelo nível mais provável, com a nota esperada como informação adicional. Decidido: sim.
4. Teto de US$ 1 para o Jev. Decidido: sim; a estimativa é inferior a US$ 0,01.

## 9. Ordem de trabalho

1. ~~Autor aprova este protocolo (commit de registro)~~ (20/10).
2. Exportar as entradas; escrever os scripts com resposta simulada antes de gastar crédito.
3. Rodar o Jev (controle, depois QP1) e o Laya (QP1).
4. Relatório; depois desvio 13, matriz, monografia e `banca/perguntas-e-respostas.md` (pergunta 8).
