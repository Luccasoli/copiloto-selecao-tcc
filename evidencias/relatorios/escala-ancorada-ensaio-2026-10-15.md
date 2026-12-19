# Ensaio da escala ancorada com o Gemini — 2026-10-15

**Estatuto:** desenvolvimento, antes do P7 (piloto que congela a configuração). **Não é resultado.** Decide se o papel Critério recebe a escala ancorada proposta em [escalas-ancoradas-2026-10-15.md](escalas-ancoradas-2026-10-15.md) (1 Ausente, 2 Só declarada, 3 Aplicada, 4 Com resultado ou responsabilidade, 5 Domínio; evidência pedida antes da nota).

**Desenho.** Quatro currículos sintéticos novos, para uma vaga fora da tecnologia (Analista de Marketing Digital), em `agent-selection-copilot/fixtures/scale-dev/`; **nenhum currículo da QP1** foi usado. Configuração do P6 (`gemini-3.8-flash`, t=0, sem semente, `reasoning_effort` `none`), 2 repetições, prompt atual (`main`) contra o prompt com a escala (implementado na branch `feat/escala-ancorada` e descartado). Saídas em `experiment-runs/dev-escala-antigo/` e `dev-escala-nova/` (fora do git).

| Currículo | Prompt atual | Com a escala |
| --- | --- | --- |
| d1 Só palavras-chave | 2 · 2 · 2 → Não | 2 · 2 · 2,5 → Não |
| d2 Forte, com fatos e resultados | 5 · 5 · 4 → Forte sim | 5 · 4 · 4 → Forte sim |
| d3 Misto | 5 · 4 · 1 → Sim | 4 · 4 · 1 → Sim |
| d4 Só cursos e certificações | 1 · 1 · 1 → Forte não | 2 · 2 · 2 → Forte não |

| Medida | Prompt atual | Com a escala |
| --- | --- | --- |
| Nota na faixa esperada | 11/12 | 10/12 |
| Recomendação entre as esperadas | 4/4 | 4/4 |
| Ordem esperada | 5/5 | 5/5 |
| Evidência localizada no original | 18/24 | 22/24 |
| Notas iguais nas repetições | 12/12 | 11/12 |

**Leitura.** O Gemini já não premia palavra-chave sem a escala (d1 = 2); o problema que motivou a escala apareceu com o `llama3.1:8b`. Com a escala, as notas ficaram praticamente iguais. A evidência localizada subiu (18 → 22 de 24), provavelmente por pedir o trecho antes da nota, mas com 8 execuções não é conclusivo. A faixa "baixa" prevista para "Análise de dados" no d3 estava errada no rascunho: "redistribuiu a verba segundo a ocupação das turmas" é análise aplicada, e os dois prompts deram 4.

**Decisão do autor (15/10):** não adotar a escala. Mesmo critério da recomendação calculada (B1): mudar o copiloto só com evidência de erro no modelo da coleta, e os dois testes com o Gemini deram negativo. A escala e a pesquisa entram na monografia como discussão e trabalho futuro; a QP1 roda com o prompt atual.
