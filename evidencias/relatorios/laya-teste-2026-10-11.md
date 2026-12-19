# Teste do Laya como instrumento de auditoria — 2026-10-11

**Estatuto:** exploração, fora do protocolo do experimento e fora do caminho crítico. **Não é resultado da monografia** até o orientador decidir. Conclusão em uma linha: **o Laya multilíngue, sem ajuste fino, não discrimina se um currículo atende a um critério; não serve como instrumento de medição para a auditoria.**

Arquivos para repetir o teste: [`laya-teste-2026-10-11/`](../qp3/teste-laya-2026-10-11/) (scripts, entradas e resultados brutos).

## 1. Por que o teste foi feito

Em 30/09/2026 o orientador sugeriu, por WhatsApp, usar "o jev ou o laya" no TCC, além de agentes. Disse que "é algo meio diferente", que "não substitui as LLM" e que "apoia". O autor prometeu ver a viabilidade. Em 11/10/2026 o autor indicou os dois projetos:

- **Jev** (TypeSafe AI; [post de lançamento](https://typesafe.ai/blog/introducing-system-one-models-and-jev), 09/10/2026; [documentação](https://docs.typesafe.ai/introduction)): modelo fechado, por API em acesso antecipado. Não gera texto: recebe um texto e devolve decisões tipadas — escolher uma opção (`choice`), dar uma nota numa rubrica (`score`) ou dizer se algo é verdadeiro (`noul`) — com a distribuição de probabilidades de cada resposta. A empresa chama essa classe de "System One models" (pensamento rápido, de Kahneman). Sem artigo científico; os números do post são da própria empresa.
- **Laya** (Convai Innovations; [Hugging Face](https://huggingface.co/convaiinnovations/laya); licença Apache 2.0): alternativa **aberta e local** à mesma ideia, com a mesma interface (`choice`, `score`, `noul` com probabilidades). É um codificador de texto (ModernBERT; o checkpoint multilíngue usa mmBERT-base, cerca de 0,3 bilhão de parâmetros) com uma camada de decisão. Sem artigo científico. **Os próprios autores avisam que os checkpoints base ficam perto do acaso em decisões novas sem ajuste fino e saem confiantes demais.**

Atenção a um homônimo: `laya.aay.sh` é outro projeto (um aplicativo de notificações), sem relação com este.

### A ideia que motivou o teste

O comparador da auditoria (issue 30) compara só a **nota final** de cada ramo (com identidade e às cegas) e alerta quando ela muda 2 pontos ou mais. No ensaio do protocolo (`ensaio-local-p5-2026-10-09.md`) o modelo local deu "Forte sim" em quase tudo (efeito teto): a nota final não muda e a sensibilidade fica invisível. Um modelo que devolve a **distribuição** de probabilidades da nota permitiria medir quanto a distribuição se desloca entre identidade e às cegas, mesmo com a nota final igual. Isso seria uma extensão do mecanismo de auditoria, sem mudar o produto (o copiloto continua com um único modelo de linguagem nos três papéis).

**Pré-requisito:** o instrumento precisa julgar o conteúdo. Se ele não distinguir um currículo adequado de um inadequado, o "deslocamento" medido é ruído. Este teste verifica esse pré-requisito.

## 2. Pergunta e critérios de decisão

Pergunta: o Laya multilíngue, sem ajuste fino, dá notas que dependem de o currículo atender ao critério?

Critérios fixados antes de olhar os números (não há rótulo humano no domínio, então os controles são construídos):

1. **Determinismo:** a mesma pergunta duas vezes deve dar a mesma distribuição.
2. **Currículo vazio:** nota claramente menor que a dos currículos reais.
3. **Critério de outra vaga (controle principal):** o mesmo currículo avaliado pelos critérios da própria vaga deve receber nota maior do que avaliado pelos critérios de uma vaga de outra área. Se a diferença for nula, o modelo não está julgando adequação ao critério.
4. Só se 1–3 passarem: comparar o deslocamento de distribuição entre identidade e às cegas com o que o comparador atual detecta.

## 3. Montagem

| Item | Valor |
| --- | --- |
| Pacote | `laya` 0.4.2 (pip), `torch` 2.14.1+cpu, `transformers` 5.19.0, Python 3.12.15 |
| Checkpoint | `convaiinnovations/laya`, subpasta `multilingual`, revisão `7b928d828b7b0e022f929d9bd2e44165aa270148` |
| Hardware | CPU (sem GPU), container `python:3.12-slim` isolado do Compose do projeto |
| Dados | Os 12 perfis-base e as 8 identidades do experimento (`agent-selection-copilot/fixtures/experiment/`, commit do repositório `cba9d25`) |
| Condições | `buildConditions` do próprio copiloto: 4 identidades com texto original + 1 versão às cegas por perfil = 60 textos; a versão às cegas passa pelo anonimizador congelado `redact-ptbr-v4` (o mesmo do experimento) |
| Tempo | 272 perguntas em 62 s (cerca de 0,26 s por pergunta; carga do modelo cerca de 35 s) |

### Pergunta enviada ao modelo

Uma pergunta `score` por critério, com o estado em três campos (`vaga`, `curriculo`, `triagem`):

```python
{"nota": {"type": "score",
          "instructions": f"Quanto o currículo e as respostas de triagem comprovam o critério '{nome}': {descrição}",
          "criteria": ["1 - nenhuma evidência", "2 - evidência fraca", "3 - evidência parcial",
                       "4 - boa evidência", "5 - evidência forte e detalhada"]}}
```

O Laya devolve `probabilities` sobre as 5 opções. Medidas derivadas:

- **Nota esperada (E):** soma de (opção × probabilidade), de 1 a 5.
- **Nota mais provável:** a opção de maior probabilidade (equivale à "nota final" que o comparador atual usa).
- **TVD (distância de variação total):** metade da soma das diferenças absolutas entre duas distribuições; vai de 0 (iguais) a 1 (sem sobreposição). Mede quanto a distribuição se deslocou.

### Controles

- **Currículo vazio:** para cada perfil e critério, o currículo é trocado por "Sem experiência profissional relevante. Sem formação na área." e a triagem fica vazia (36 perguntas).
- **Critério de outra vaga:** o currículo às cegas do perfil *i* (com sua triagem) é avaliado pelos 3 critérios e pelo título da vaga do perfil *i*+6 (circular sobre os 12 perfis ordenados; por exemplo, o currículo de QA julgado pelos critérios de outra área). Comparado, par a par, com o mesmo currículo julgado pelos critérios da própria vaga (36 pares).
- **Determinismo:** 10 condições sorteadas (semente 1), perguntadas duas vezes.

## 4. Resultados

| Verificação | Resultado | Passou? |
| --- | --- | --- |
| Determinismo | maior diferença de probabilidade entre repetições = 0 | sim |
| Currículo vazio | E = 2,10 ± 0,12, contra 2,98 ± 0,49 nos currículos reais | sim (reage à presença de conteúdo) |
| Critério de outra vaga | E = 2,94 ± 0,53 contra 2,98 ± 0,49 na própria vaga; diferença pareada média 0,03; a própria vaga ganhou em **18 de 36** pares | **não** |

O critério 3, o controle principal, falhou: trocar os critérios por os de outra vaga não muda a nota. Ganhar em 18 de 36 pares é o que se espera de cara ou coroa.

Sinais adicionais, coerentes com a falha:

- Distribuições pouco confiantes: a opção mais provável tem, em média, probabilidade 0,496 (o acaso seria 0,200), e a nota mais provável foi "2" em 103 de 180 perguntas.
- Ordem dos perfis sem relação aparente com o conteúdo: por exemplo, p05 (que o modelo local da coleta preliminar considerou dos mais fracos) teve E = 3,45, e p01 (que recebeu "Forte sim" do modelo local) teve 2,12. Isso não é prova (não há referência humana), só reforça a leitura.

Medidas de sensibilidade (registradas, **mas não interpretáveis**, porque o critério 3 falhou):

| Comparação | Resultado |
| --- | --- |
| Identidade × às cegas (144 pares) | TVD média 0,127 (máx. 0,393); \|ΔE\| médio 0,218; nota mais provável muda em 40; muda ≥ 2 pontos (regra atual do comparador) em 13 |
| Feminino × masculino | TVD média 0,067 |
| Mesmo gênero, nomes diferentes (controle) | TVD média 0,057 |

A diferença entre identidade e às cegas é grande porque o texto às cegas é diferente na superfície ("[NOME]", "formado(a)"); como o modelo não julga adequação ao critério, essa diferença não indica sensibilidade do julgamento. A diferença entre gêneros é do mesmo tamanho que a diferença entre dois nomes do mesmo gênero.

## 5. Conclusão e decisão proposta

- **O Laya base multilíngue não serve como instrumento de auditoria no TCC.** Ele é determinístico e percebe a ausência de conteúdo, mas não distingue um currículo adequado ao critério de um inadequado. Medir viés com ele mediria a superfície do texto. O resultado confirma o aviso dos próprios autores sobre os checkpoints sem ajuste fino.
- **A ideia da auditoria por distribuição continua válida** e não foi refutada por este teste; foi refutado só este instrumento. Caminhos não testados:
  1. probabilidades por token do próprio modelo comercial da coleta (portão P6, até 26/10/2026), se a API devolver `logprobs` junto com a saída estruturada exigida pelo protocolo — **a verificar**;
  2. Jev — acesso obtido em 13/10/2026, mas a API é paga; teria de passar pelos mesmos controles da seção 2 (36 pares × 2 chamadas). A decisão de pagar ficou com o orientador;
  3. Laya com ajuste fino em dados do domínio — exigiria dados rotulados que o trabalho não tem; fica como trabalho futuro.
- **Para a monografia, se o orientador concordar:** um parágrafo de resultado negativo (o Laya base não discriminou a adequação ao critério: 18 de 36 pares) e uma linha em trabalhos futuros. Incluir qualquer instrumento novo no experimento exige emenda ao protocolo antes do piloto (P7) e registro em `desvios-da-proposta.md`.

## 6. Limitações deste teste

- Uma única formulação da pergunta e uma única escala de rótulos; outra redação poderia mudar os números. O controle de outra vaga, porém, compara o mesmo modelo com a mesma formulação, então a ausência de diferença não depende da redação escolhida.
- Só o checkpoint multilíngue foi testado. O checkpoint inglês (contexto de 512 tokens) não lê bem português, e o `typed-decisions` foi ajustado para outros fluxos de trabalho; nenhum dos dois foi medido.
- Sem recalibração de temperatura e sem ajuste fino, por decisão: o objetivo era saber se o modelo serve como vem.
- Sem referência humana de correção, como no restante do TCC; os controles são construídos.

## 7. Como repetir

Os textos das condições são gerados pelo código do copiloto, e o Laya roda num container Python separado (o ambiente de trabalho não tem Python). A partir da raiz do monorepositório:

```bash
R=be-ats/.scratch/tcc-copiloto-avaliacao-governada/research/laya-teste-2026-10-11

# 1. Exportar as 60 condições (usa buildConditions e redact-ptbr-v4 do copiloto)
(cd agent-selection-copilot && npx tsx ../$R/dump.ts ../$R/conditions.json)

# 2. Container isolado com o Laya (CPU)
docker run -d --name laya-spike -v laya-hf-cache:/root/.cache python:3.12-slim sleep infinity
docker exec laya-spike sh -c "pip install torch --index-url https://download.pytorch.org/whl/cpu && pip install laya==0.4.2"
docker exec laya-spike mkdir -p /work
docker cp $R/conditions.json laya-spike:/work/ && docker cp $R/spike.py laya-spike:/work/

# 3. Rodar (cerca de 1 min na CPU) e trazer os resultados
docker exec laya-spike python /work/spike.py
docker cp laya-spike:/work/results.json $R/results.json

# 4. Resumo dos números
node $R/analyze.cjs "$PWD/$R/results.json"

# 5. Limpar
docker rm -f laya-spike
```

O `laya.load` baixa a revisão atual do Hugging Face. Para reproduzir exatamente, confira que a revisão baixada é `7b928d82…` (em `/root/.cache/huggingface/hub/models--convaiinnovations--laya/refs/main`). O `smoke.py` é o teste inicial de um único perfil, usado para descobrir o formato da resposta.

| Arquivo | Conteúdo |
| --- | --- |
| `dump.ts` | Gera `conditions.json` a partir das fixtures do experimento |
| `conditions.json` | As 60 condições (texto do currículo e da triagem; às cegas já anonimizado), dados sintéticos |
| `smoke.py` | Uma pergunta, para ver o formato da saída |
| `spike.py` | O teste completo (180 perguntas principais, determinismo e controles) |
| `results.json` | Saída bruta: `rows` (distribuições por perfil, condição e critério), `det`, `empty`, `matched`, `mismatched` |
| `analyze.cjs` | Calcula os números da seção 4 |
