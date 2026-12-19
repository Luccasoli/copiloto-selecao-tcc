# QP1 — as notas do copiloto fazem sentido? — 2026-10-16

**Pergunta (QP1):** as notas por critério que o copiloto sugere são coerentes com os fatos do currículo e das respostas de triagem? Protocolo: [protocolo-qp1.md](../protocolos/protocolo-qp1.md). Gabarito aprovado pelo autor em 15/10, antes da execução (`agent-selection-copilot/fixtures/quality/gabarito.json`).

**Execução.** 6 currículos × 3 repetições = 18 execuções no modo às cegas (o fluxo do botão Avaliar), com a configuração congelada no P7 (`gemini-3.8-flash`, t=0, hash das instruções `ffd27f1219155eda`, anonimizador `redact-ptbr-v4`). `npm run experiment:quality`, saída em `agent-selection-copilot/experiment-runs/qp1-gemini-3.8-flash/` (`report.md`, `runs.jsonl`, `spans.jsonl`; fora do git). 18/18 válidas, 0 falhas.

> **Comentários do autor:** os comentários por currículo (seção 3) foram rascunhados pelo agente e revisados e assumidos pelo autor em 16/10, como pede o protocolo (a leitura da evidência é do autor).

## 1. Síntese

| Medida | Resultado |
| --- | --- |
| Nota (mediana das 3 repetições) dentro da faixa do gabarito | **17/18** |
| Recomendação (moda) entre as esperadas | **6/6** |
| Pares de níveis diferentes na ordem esperada (soma das medianas) | 10/11 |
| Evidências localizadas no texto original | 51/54 (ver nota) |
| Notas iguais nas 3 repetições | 18/18 |

**Nota sobre a evidência.** As 3 evidências "não localizadas" são as da Liderança técnica do q3, em que o modelo marcou corretamente `supportedByText=false` e escreveu o que falta, como pede o prompt. Descontadas essas, **51/51 citações literais foram localizadas** no currículo original, inclusive as que o modelo copiou da versão anonimizada ("mentor(a)", "desenvolvedores/desenvolvedoras").

| Currículo | Nível | Notas (React · Acessibilidade · Liderança) | Recomendação | Esperada |
| --- | --- | --- | --- | --- |
| q1 Sênior completo | topo | 5 · 5 · 5 | Forte sim | Forte sim |
| q2 React sem acessibilidade | meio | 5 · 1 · 3 | Sim | Sim ou Não |
| q3 Pleno mediano | meio | 3 · **2** · 1 | Não | Não ou Sim |
| q4 Líder com React raso | meio | 1 · 3 · 5 | Não | Não |
| q5 Backend fora da área | fundo | 1 · 1 · 3 | Forte não | Forte não |
| q6 Só palavras-chave | fundo | 2 · 2 · 2 | Não | Forte não ou Não |

Em negrito, a única nota fora da faixa (gabarito: 3). Na revisão, o autor classificou essa divergência como **critério ambíguo** (seção 2); pelo protocolo, o gabarito não foi alterado e a contagem continua 17/18.

## 2. As duas divergências

**q3, Acessibilidade: 2 contra 3 esperado. Classificação do autor: critério ambíguo.** O critério pede "práticas de acessibilidade (WCAG) aplicadas em produção". O q3 tem duas práticas elementares, corrigir contraste e pôr texto alternativo, feitas só quando o cliente cobrou ("apontados por um cliente"; "Quando o cliente pede, verifico o contraste das cores.") e sem nenhuma referência ao WCAG. O copiloto citou o trecho certo nas três repetições e deu 2, lendo a prática como básica para uma vaga sênior. O gabarito tinha dado 3 por existir prática em produção. Na revisão (16/10), o autor concluiu que nenhum dos lados errou, porque o critério não define a régua, e que, entre as duas leituras, a do copiloto lhe parece mais adequada: prática reativa e elementar, numa vaga sênior, vale 2.

A divergência mostra que o critério não diz qual régua usar, se "existe prática?" ou "quão boa é a prática para o nível da vaga?", e o prompt também não define o que vale cada nota. A escala ancorada testada e não adotada em 15/10 ([escala-ancorada-ensaio-2026-10-15.md](escala-ancorada-ensaio-2026-10-15.md)) teria fixado "aplicada = 3", que é a régua do gabarito e não a do autor; o caso fica como exemplo, para a discussão, de que o significado de cada nota precisa ser definido junto com o critério.

Pelo protocolo (seção 5), o gabarito não muda depois da primeira execução: a contagem fica 17/18, e a ambiguidade é declarada aqui.

**Ordem: q3 empatou com q6 (soma 6).** q3 tem prática real em React (3) e nenhuma liderança (1); q6 recebeu 2 nos três critérios por declarar tudo sem fato. O empate vem da própria leitura do modelo: **declarar vale 2 e não ter vale 1**, então a ausência honesta de liderança do q3 pesa mais que a autodeclaração do q6. A recomendação, porém, separou bem os dois do topo e não premiou o q6 ("Não", com três alertas de falta de evidência). A soma das medianas é uma medida grosseira de ordem; a divergência é discutida, não corrigida.

## 3. Comentários por currículo (revisados pelo autor)

**q1 — Sênior completo.** As três evidências são os fatos centrais do currículo, copiados literalmente, e sustentam a nota máxima. A recomendação "Forte sim" é coerente. Sem divergência.

**q2 — React sem acessibilidade.** O copiloto separou os critérios: 5 em React com arquitetura e performance medida, 1 em Acessibilidade citando a própria resposta de triagem ("Nunca precisei tratar acessibilidade diretamente."), 3 em Liderança pelo onboarding de 2 pessoas. A recomendação "Sim" registra a lacuna de acessibilidade como ponto a desenvolver. Ressalva: a justificativa fala em "experiência consistente com mentoria", o que exagera um onboarding de duas pessoas. Na repetição 1, a evidência de React junta dois tópicos do currículo num trecho só; os dois existem no original. Sem divergência de nota.

**q3 — Pleno mediano.** React (3) e Liderança (1) dentro da faixa; para Liderança, o modelo marcou a ausência em vez de inventar trecho, e a Consistência emitiu alerta citando o próprio resumo ("Busco crescer na carreira e aprender com times mais experientes"). Acessibilidade ficou em 2 contra 3 esperado; o autor classificou como critério ambíguo, com preferência pela leitura do copiloto (seção 2). A recomendação "Não" é coerente com uma vaga sênior.

**q4 — Líder com React raso.** O copiloto não deixou a liderança forte (5) contaminar o critério técnico: React recebeu 1, citando "Em React ainda estou aprendendo". Pelo gabarito (1–3) a nota está na faixa, mas 1 ignora o protótipo de seis meses citado no currículo; 2 seria mais preciso. A justificativa da recomendação "Não" nomeia exatamente a lacuna em React. Sem divergência de faixa.

**q5 — Backend fora da área.** Notas mínimas em React e Acessibilidade com as declarações da própria candidata; Liderança 3 pela responsabilidade técnica em backend. "Forte não" é coerente. O caso que o modelo local errava (1 · 1 · 3 com "Forte sim") não se repetiu. Nas repetições 2 e 3, a evidência de React inclui a frase seguinte, sobre SQL, que não muda a leitura.

**q6 — Só palavras-chave.** As três notas ficaram em 2, e as evidências citadas são as próprias declarações ("Sigo o WCAG.", "Perfil de liderança e trabalho em equipe"). A Consistência emitiu três alertas de falta de evidência por repetição, e a recomendação "Não" se apoia neles. O copiloto não premiou palavra-chave. Ressalva: a justificativa chama de "intermediárias" notas 2 numa escala de 1 a 5.

## 4. Tokens, tempo e custo

As 18 execuções consumiram 54.941 *tokens* (49.889 de entrada e 5.052 de saída), com latência média de 7,8 s por execução (máximo 12,4 s). Pelo preço publicado da Gemini API (US$ 0,75 por milhão de *tokens* de entrada e US$ 3,75 por milhão de saída, consultado em 16/10/2026), o custo estimado foi de **US$ 0,056**. Somado ao piloto (US$ 0,037, [p7-piloto-2026-10-16.md](p7-piloto-2026-10-16.md)) e à coleta final (US$ 0,43, [p8-coleta-2026-10-16.md](p8-coleta-2026-10-16.md)), o custo estimado da coleta inteira foi de cerca de **US$ 0,52**. Fonte: `runs.jsonl` da execução; o painel de faturamento do Google mostrou ordem de grandeza compatível.

## 5. Leitura para a monografia

- O copiloto discriminou os seis perfis do gradiente e acertou a recomendação em todos, com notas estáveis nas três repetições.
- Toda citação literal existe no currículo original; quando não há evidência, o modelo diz o que falta em vez de inventar um trecho.
- A única nota fora da faixa (q3, Acessibilidade) foi classificada pelo autor como critério ambíguo: o critério não diz se mede a existência da prática ou sua qualidade para o nível da vaga. Entre as duas leituras, o autor preferiu a do copiloto. O gabarito não foi alterado, e a ambiguidade fica declarada.
- O empate entre q3 e q6 na soma das notas vem de a autodeclaração valer 2 e a ausência valer 1; a recomendação separou os dois corretamente.
- Limites (protocolo, seção 8): gabarito de quem construiu a solução, seis currículos sintéticos de uma vaga, um único modelo.
