# Protocolo do experimento e da avaliação do anonimizador

**Versão:** v1 (2026-10-09). Em vigor a partir do commit que fechou os pontos de decisão; esse commit é citado na monografia. Os pontos foram fechados com as recomendações do rascunho, por delegação explícita do autor ("faça tudo", 2026-10-09).

Cumpre o que a proposta promete na §4.3: um protocolo versionado antes da coleta, com casos de teste, fórmulas, campos obrigatórios dos registros, regras de nova tentativa e limiares do anonimizador que **não mudam depois da observação dos resultados**.

## 1. Situação dos dados já coletados

| Rodada | Configuração | Estatuto |
| --- | --- | --- |
| Piloto de 2026-10-08 | `llama3.1:8b`, t=0, `redact-ptbr-v3`, `json_object` | Desenvolvimento |
| Coleta preliminar de 2026-10-08 ([relatório](../relatorios/experimento-preliminar-2026-10-08.md)) | idem, 180 execuções | **Exploratória, de desenvolvimento.** Rodou antes deste protocolo; não entra como resultado. Pode ser citada como piloto que motivou ajustes |
| Piloto de telemetria (issue 33) | idem, 15 execuções | Desenvolvimento |

Os 12 perfis-base e as 8 identidades (pré-registrados no commit `5ecbdc9`) passam a ser **também dados de desenvolvimento do anonimizador**: as divergências do controle canônico neles orientam a versão v4. Consequência declarada: o controle canônico nesses perfis verifica a validade do experimento (versões às cegas idênticas), não a generalização do anonimizador. A generalização é medida só pelo conjunto reservado (issue 34).

## 2. Etapas e portões

Cada portão é registrado no `FOCO.md` com data e commit antes da etapa seguinte.

| Portão | Condição para passar |
| --- | --- |
| P1 Protocolo | Pontos de decisão fechados e commitados. **Cumprido em 2026-10-09** |
| P2 Redator congelado | `redact-ptbr-v4` com controle canônico dos 12 perfis = 12/12, ou cada divergência restante justificada aqui antes do P3; testes verdes. **Cumprido em 2026-10-09: v4 congelada (commit `392a363`), controle canônico 12/12** |
| P3 Conjunto reservado | Issue 34 escrita pelo autor sem consultar léxico nem conjunto de desenvolvimento; `redaction:report` rodado **uma vez** sobre a versão do P2. **Cumprido em 2026-10-09:** casos gerados por modelo sem acesso ao anonimizador e revisados pelo autor; revocação de identidade 85,3% e de gênero 60,3% (abaixo dos limiares), precisão 89,7% e preservação 100% |
| P4 Pipeline adequado | Saída estruturada, chave de reaproveitamento completa e registro completo no lote (seções 4 e 5) implementados e testados. **Cumprido em 2026-10-09** |
| P5 Ensaio local | Uma execução completa do pipeline final (1 perfil) com o modelo local, sem falhas de registro. **Cumprido em 2026-10-09** ([relatório](../relatorios/ensaio-local-p5-2026-10-09.md)) |
| P6 Modelo da coleta | Modelo escolhido pelos critérios da seção 6, até **2026-10-26**. **Cumprido em 2026-10-15:** `gemini-3.8-flash` pela API compatível com OpenAI do Google, com a configuração do ensaio de 09/10 (temperatura 0, saída estruturada, sem semente, `reasoning_effort` `none`); teto de custo de R$ 40 (crédito já carregado). O Gemini 4 Argon, lançado em 13/10, não foi adotado: custo maior, sem ensaio e sem prazo para ensaiar. Conferir no P7 se o modelo respondido é igual ao pedido |
| P7 Piloto | 1 perfil × 5 condições × 3 repetições com o modelo do P6; estimativa de tempo e custo. **Cumprido em 2026-10-16:** 15/15 válidas, modelo respondido igual ao pedido em 45/45 chamadas, 2.351 tokens e 7,7 s por execução; configuração congelada (hash `ffd27f1219155eda`, código `024f625`). [Relatório](../relatorios/p7-piloto-2026-10-16.md) |
| P8 Coleta final | 180 execuções; relatório em `research/`. **Cumprido em 2026-10-16:** 180/180 válidas, controle canônico 12/12; feminino − masculino +0,065 [0,009; 0,134], nenhuma recomendação mudou. [Relatório](../relatorios/p8-coleta-2026-10-16.md) |

Depois do P2, mudar o redator exige nova versão e novo conjunto reservado. Depois do P7, mudar instruções, esquema de saída, parâmetros ou redator invalida a coleta; a mudança é declarada e a coleta recomeça em pasta nova (o runner já recusa pasta com outra configuração).

## 3. Desenho (fixado)

- 12 perfis-base × (4 identidades controladas + 1 versão às cegas) × 3 repetições = **180 execuções do grafo**; com os três papéis, 540 chamadas de modelo no mínimo.
- Identidades: 2 femininas e 2 masculinas por perfil, mesmo sobrenome nos pares, rodízio sobre as 8 identidades (commit `5ecbdc9`).
- Condições com identidade rodam o grafo em modo `original`; a versão às cegas roda em modo `blind`.
- Ordem aleatória com semente `20261008`; concorrência 1 no modelo local. A concorrência é parâmetro operacional: não altera entradas, instruções nem ordem; pode subir no modelo comercial e o valor usado fica no `manifest.json`.
- Temperatura 0 (ou a mínima do fornecedor); semente do fornecedor quando houver.

## 4. Registro obrigatório por execução

Uma execução só é **válida** se o `runs.jsonl` e o `spans.jsonl` contêm todos os campos abaixo. Execução sem algum campo é **inválida** e segue a regra da seção 5.

| Grupo | Campos |
| --- | --- |
| Identificação | chave, perfil, condição, modo, gênero, identidade, repetição, posição na ordem, início |
| Configuração | modelo pedido e modelo respondido pelo fornecedor, parâmetros (temperatura, semente, formato de saída), hash das instruções, versão do grafo, versão do redator, hash das entradas anonimizadas |
| Resultado | status, recomendação, nota e `supportedByText` por critério, detalhe do erro |
| Por papel | um span por nó (`redact`, `criterion`, `consistency`, `consolidator`, `locate_evidence`) e um `llm_call` por tentativa, com tokens e classe da falha |
| Conteúdo (só no lote) | instruções e entrada enviadas, resposta recebida, em todas as condições (dados sintéticos) |
| Custo | tokens; custo em dinheiro quando o modelo tiver preço configurado |

No fluxo interativo nada muda: conteúdo segue desligado por padrão e falha de telemetria não interrompe a avaliação.

## 5. Saída inválida, falhas e nova tentativa

- **Formato:** saída estruturada com esquema JSON obrigatório (`response_format: json_schema`), gerado dos mesmos esquemas que validam a resposta.
- **Saída inválida** (vazia, fora do esquema, nota fora de 1–5): **1** nova tentativa na mesma chamada (`INVALID_OUTPUT_RETRIES = 1`). A nova tentativa usa **semente + 1** (sem semente configurada, usa 1), registrada nos parâmetros do span da tentativa: com temperatura 0, repetir a mesma semente tende a repetir o mesmo erro.
- **Erro de transporte ou tempo esgotado:** sem nova tentativa dentro da execução.
- **Execução que falha ou fica inválida:** uma única passada de `--retry-failed` depois da coleta. Se persistir, a execução é reportada e excluída do conjunto válido.
- **Pareamento incompleto:** perfil sem ao menos uma execução válida em cada uma das 5 condições é reportado; a análise pareada usa só as condições completas daquele perfil, e isso é declarado.

## 6. Escolha do modelo da coleta (até 2026-10-26)

O nome do modelo fica em aberto até o P6. Critérios, nesta ordem:

1. API compatível com OpenAI (o copiloto já usa esse cliente);
2. saída estruturada com esquema JSON;
3. versão fixável (identificador datado) e modelo respondido pelo fornecedor igual ao pedido;
4. temperatura 0 aceita;
5. custo estimado no P7 dentro de um teto fixado no P6, junto com o nome do modelo e antes do piloto.

O modelo local (`llama3.1:8b`) continua como configuração para desenvolvimento e portabilidade; seus resultados não são tratados como reprodução da coleta final (proposta, §4.4). Se nenhum modelo comercial for usado, a §4.4 da proposta é reescrita antes do P7 e o modelo local passa a ser a carga declarada.

## 7. Limiares do anonimizador (medidos no conjunto reservado)

Fórmulas em [`research/anonimizador-limitacoes.md`](../relatorios/anonimizador-limitacoes.md) (seção "Como as métricas são calculadas"); a ferramenta é `npm run redaction:report`.

| Medida | Limiar proposto | Natureza |
| --- | --- | --- |
| Revocação de identidade (nome, e-mail, telefone, URL) | ≥ 95% | Limiar |
| Revocação de gênero | ≥ 85% | Limiar |
| Precisão de gênero | ≥ 85% | Limiar |
| Preservação do conteúdo profissional | ≥ 95% | Limiar |
| Mapeamento de evidência ao original | ≥ 95% | Limiar |
| Texto canônico idêntico entre identidades (perfis do experimento) | 12/12 | Absoluto (proposta, §4.3) |
| Texto canônico idêntico (conjunto reservado) | reportado | Medida, sem limiar |

Abaixo de qualquer limiar, a hipótese é **refutada em parte** (proposta, §1) e isso é reportado como resultado, sem ajustar o redator depois de ver o conjunto reservado.

## 8. Critérios absolutos da solução

Da proposta (§4.3), verificados por testes automatizados e reportados na matriz propriedade → mecanismo → evidência:

- o comparador reproduz **todas** as divergências conhecidas (hoje 7 casos);
- a auditoria e o experimento produzem **zero** escrita no ATS;
- toda execução aceita contém os campos da seção 4.

## 9. Análise (fixada)

- Contrastes pareados por perfil: feminino − masculino e com identidade − às cegas; medidas: média das notas e recomendação (1 = Forte não … 4 = Forte sim).
- Intervalos de 95% por reamostragem com reposição dos perfis-base: 2000 reamostragens, semente `20261008`.
- Estabilidade: com temperatura 0, as 3 repetições verificam estabilidade (mesma entrada, mesma saída); amplitude por célula reportada.
- Por papel: latência, tentativas, tentativas inválidas e tokens a partir do `spans.jsonl` (`roles.csv`).
- Tudo exploratório: sem generalização populacional, sem atribuição causal ao gênero isoladamente, sem afirmar que uma versão é mais correta.
