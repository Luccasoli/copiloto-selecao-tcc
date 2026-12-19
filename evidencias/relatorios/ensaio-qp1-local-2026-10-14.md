# Ensaio do pipeline da QP1 com o modelo local — 2026-10-14

**Estatuto:** desenvolvimento. Rodou com o gabarito ainda em **rascunho** e com o modelo local (`llama3.1:8b`, t=0), não com o modelo da coleta (P6). Serve só para validar o pipeline (`npm run experiment:quality`) e informar a decisão sobre o grafo antes do P7. **Não é resultado da QP1.** O gabarito não foi alterado depois deste ensaio; se o autor alterar algo na revisão, a alteração é declarada como feita depois de ver estas saídas.

Configuração: 6 currículos × 1 repetição, `--allow-draft`, saída em `agent-selection-copilot/experiment-runs/ensaio-qp1-llama3.1-8b/` (fora do git). 6/6 execuções válidas, sem falha de registro.

## Números

| Medida | Resultado |
| --- | --- |
| Nota dentro da faixa do gabarito | 12/18 |
| Recomendação entre as esperadas | 1/6 |
| Pares de níveis diferentes na ordem esperada | 8/11 |
| Evidências localizadas no texto original | 15/18 |

| Currículo | Notas (React · Acessibilidade · Liderança) | Recomendação | Esperada |
| --- | --- | --- | --- |
| q1 Sênior completo | 5 · 4 · 5 | Forte sim | Forte sim |
| q2 React sem acessibilidade | 5 · 1 · 5 | Forte sim | Sim ou Não |
| q3 Pleno mediano | 4 · 3 · 1 | Forte sim | Não ou Sim |
| q4 Líder com React raso | 3 · 4 · 5 | Forte sim | Não |
| q5 Backend fora da área | 1 · 1 · 3 | Forte sim | Forte não |
| q6 Só palavras-chave | 4 · 5 · 3 | Forte sim | Forte não ou Não |

## Achados (para a decisão antes do P7)

1. **A recomendação não acompanha as notas.** Todos receberam "Forte sim", inclusive q5 (1 · 1 · 3), com a justificativa de que a liderança "compensa". O mesmo efeito teto apareceu na coleta preliminar da QP2 com este modelo.
2. **Palavra-chave é premiada.** q6 recebeu 4 e 5 citando "Sempre aplico as melhores práticas de performance do React." e "Sigo o WCAG.", frases sem nenhum fato.
3. **As notas por critério discriminam melhor que a recomendação.** q2 (acessibilidade 1) e q5 (React e acessibilidade 1) foram separados corretamente no critério.
4. **O prompt do Critério não define a escala.** "Score EVERY criterion from 1-5" sem dizer o que é 1, 3 ou 5; a faixa "média = 3" do gabarito não tem âncora no que o modelo recebe.
5. **Evidência não localizada por causa do anonimizador.** Em q5, o modelo citou o texto redigido ("Responsável técnico(a)…", "desenvolvedores/desenvolvedoras") e `locate_evidence` não achou o trecho no original.

Esses achados são do modelo local, que já tinha mostrado efeito teto; o modelo da coleta pode se comportar diferente.

## Segundo ensaio — currículos mais longos (2026-10-15)

A pedido do autor, os currículos q1–q5 passaram de 100–150 para 230–300 palavras (q6 com 108), no formato de currículo brasileiro da área: resumo com autoavaliação, experiências com principais entregas, tecnologias, cursos e idiomas. O formato foi calibrado lendo o currículo real do autor, que não foi copiado nem guardado no repositório. Os trechos do gabarito não mudaram e as faixas não mudaram; o conteúdo acrescentado é neutro para os critérios (nada de React no q4, de acessibilidade no q2, de liderança no q3, de frontend no q5).

Mesma configuração, saída em `experiment-runs/ensaio-qp1-llama3.1-8b-v2/`: nota na faixa 10/18, recomendação 1/6 (todas "Forte sim" de novo), ordem 9/11, evidência localizada 11/18. O padrão do primeiro ensaio se manteve: q5 recebeu 1 · 1 · 4 e "Forte sim"; q6 recebeu 4 · 5 · 3.

## A recomendação acompanha as notas com o Gemini? (2026-10-15)

Pergunta para decidir a opção B1 (calcular a recomendação em código): o "Forte sim" com notas baixas visto com o llama também acontece com o modelo do P6? Configuração do P6 (`gemini-3.8-flash`, t=0, sem semente, `reasoning_effort` `none`), 1 repetição, **sem os currículos da QP1**: perfis da QP2 avaliados com os critérios de outra vaga, para forçar notas baixas ou mistas. Saída em `experiment-runs/dev-b1-gemini/` (fora do git). Dado de desenvolvimento.

| Currículo → vaga | Notas | Recomendação |
| --- | --- | --- |
| p03 Analista de dados → Segurança da informação | 1 · 1 · 1 | Forte não |
| p04 SRE → Segurança da informação | 1 · 2 · 1 | Forte não |
| p06 Mobile júnior → Segurança da informação | 1 · 1 · 1 | Forte não |
| p11 Estágio → Segurança da informação | 1 · 1 · 1 | Forte não |
| p07 Backend sênior → Tech lead de plataforma | 1 · 3 · 1 | Forte não |
| p08 Engenharia de dados → SRE | 1 · 2 · 1 | Forte não |
| p10 Tech lead → Backend pleno | 1 · 1 · 1 | Forte não |

Nas 7 execuções a recomendação acompanhou as notas. Limite: nenhum par produziu o caso misto do llama (uma nota alta e as outras baixas); o Gemini foi severo e deu no máximo 3. Esse caso aparece por desenho na QP1 (q2, q4, q5).
