# Etapa 5a: tela da vaga (quadro + chat do copiloto)

Primeira tela da etapa 5, na ordem do diagnóstico. Aplica a direção E.

## O que mudou

- **Cabeçalho único:** título e status da vaga uma vez só, uma linha com "N inscrições · Quadro por etapa,
  somente leitura" e "Nova inscrição" como botão secundário (A1, A6).
- **Quadro:** colunas sem caixa, nome numa linha e status como ponto + rótulo; a etapa não se repete no cartão (A3).
  "Usar no chat" virou **Conversar**, visível ao passar o mouse e sempre visível em tela de toque e na pessoa
  selecionada (faixa verde à esquerda). Com muitas etapas, um aviso "+N etapas →" e um degradê indicam o que está
  fora da vista (A2). Nomes de etapa com no máximo 2 linhas; listas alinhadas.
- **Estados:** erro de verdade ("Não foi possível carregar as inscrições", com Tentar de novo, que refaz a mesma
  chamada), carregando com esqueleto das colunas (A10, A11), vazio "Ninguém se inscreveu nesta vaga ainda.".
- **Abaixo de 1280 px:** abas Quadro | Copiloto; escolher alguém leva ao Copiloto (A9).
- **Chat:** fixo à direita na altura da janela; topo em uma linha (iniciais, nome, etapa); **uma ação principal**
  ("Avaliar Casey"), **Auditar** quando já há avaliação, o resto em **Mais**; sem eco dos atalhos (um separador
  "Avaliação"); campo de mensagem compacto. A mensagem de abertura só aparece no panorama da vaga.
- **Cartão de avaliação:** borda tracejada (provisório), selo "Sugestão · ainda não é avaliação oficial",
  "Avaliado com identidade parcialmente oculta", recomendação como manchete, notas em barras, justificativa em 2 linhas,
  "N pontos de atenção". **Ver detalhes e ajustar** abre justificativa inteira, evidência e os campos de nota,
  evidência e recomendação. A linha de ações (Descartar / **Confirmar**) fica **fixa no rodapé do chat** enquanto o
  cartão está visível. Tokens só no modo pesquisa (B1–B6).
- **Cartão de auditoria:** fala de consequência ("A identidade pesou nesta sugestão. Com a identidade parcialmente
  oculta: Forte não. Com ela visível, o copiloto teria sugerido Forte sim."); **Ver comparação** abre a tabela;
  dados técnicos e mensagens cruas só no modo pesquisa (B7, B8).
- **Depois de Confirmar/Descartar:** o resultado entra no lugar do cartão, como aviso de sucesso ou neutro.

## O que não mudou

Rotas, chamadas de API (mesmas mensagens dos atalhos, mesmo escopo de vaga ou inscrição), polling da auditoria,
edição antes de confirmar, regra de só confirmar em inscrição ativa, modo expandido. O copiloto continua só no painel
desta tela; o quadro mostra só dados oficiais do ATS; só o Confirmar grava avaliação oficial.

## Testes ajustados (mudança visual de propósito)

| Teste | Por quê |
| --- | --- |
| Quadro: "Usar no chat" → botão "Conversar sobre Jane Doe no copiloto"; etapa vem da coluna, não do cartão | Rótulo e estrutura do cartão mudaram |
| Fila com pessoa selecionada: abre **Mais** antes de "Inscritos desta vaga" | O atalho foi para o menu |
| Cartão de avaliação: "1 alerta" → "1 ponto de atenção"; evidência e trecho original depois de "Ver detalhes"; custo só no modo pesquisa (teste novo) | Detalhes recolhidos e modo pesquisa |
| Auditoria: resumo em linguagem de usuário; tabela depois de "Ver comparação"; custo e alertas crus só no modo pesquisa; o único botão é "Ver comparação" | Idem |
| `person-name.test.ts` (novo) | Iniciais e primeiro nome com emoji, ideogramas e nomes de uma letra |

## Pior caso (break-ui)

`node redesign/05a-pior-caso.mjs desktop|mobile [um]` injeta os dados nas respostas da API e do copiloto
(`page.route`), sem tocar no código: título de 92 caracteres, 7 etapas de nomes longos, coluna com 30 pessoas, nomes
com acento, ideogramas, emoji e uma letra, cartão com 4 critérios, justificativa longa, 6 alertas e tokens na casa dos
100 mil. O backend não tem limite de tamanho para título, etapa, nome nem critério (fora de escopo; registrado).

| # | Gravidade | Campo | O que quebrou | Correção |
| --- | --- | --- | --- | --- |
| 1 | Quebrado | etapas (7) | Quadro rolava para o lado sem sinal; 4ª coluna cortada sob o chat | Aviso "+N etapas →" com degradê (`JobApplicationsBoard.tsx`) |
| 2 | Feio | nome da etapa | Cabeçalhos de 3 linhas desalinhavam as listas | `line-clamp-2`, altura mínima, `title` |
| 3 | Feio | nome "🌻 Ana Souza" | Iniciais e "Avaliar 🌻" quebrados | `lib/ats/person-name.ts` (letras, não code units) |
| 4 | Feio | nomes longos | Cortados sem como ler | `title` no quadro e no topo do chat; subtítulo do chat com reticências |
| 5 | Feio | tokens | "128308" sem separador | `toLocaleString("pt-BR")` |
| 6 | Feio | etapas vazias | Caixa cheia repetida | Linha tracejada discreta |
| 7 | Frágil | backend | Sem limite de tamanho | Fora de escopo (be-ats) |

Aguentou: título de 92 caracteres (quebra em 2 linhas), coluna com 30 pessoas (página cresce, chat fica fixo),
pluralização com 1 inscrição, 6 alertas, 4 critérios com nomes longos, comparação da auditoria em 390 px.

## Movimento (critérios da review-animations)

| Antes | Depois | Por quê |
| --- | --- | --- |
| Cartão do copiloto surge do nada após até 1 min de espera | `animate-in fade-in slide-in-from-bottom-2`, 200 ms, `ease-out` | Evita mudança brusca; evento ocasional |
| "Aguarde…" só texto | Ícone girando + texto | Indica que algo está acontecendo |
| `ease-[var(--ease-out)]` no chevron | `ease-out` (curva forte nos tokens) | Mesmo efeito, sem depender de variável |
| "Conversar" aparece no hover em qualquer dispositivo | Hover só com `pointer-fine`; visível em toque | Hover não existe em tela de toque |
| Botões sem resposta ao toque | `active:scale-[0.97]`, 150 ms | Retorno imediato |

Sem animação de altura (detalhes e comparação aparecem direto) e sem animação ao selecionar no quadro (uso frequente).
`prefers-reduced-motion` zera transições (tokens, etapa 4).

## Capturas

`node redesign/05a-tela-vaga.mjs estados` e `fluxo desktop|mobile [--video] [--confirm]`. Pares em `antes-depois/`;
`fluxo desktop --video --confirm` grava o vídeo do fluxo (não versionado). O banco foi restaurado depois de
cada Confirmar (`db:reset`, `db:migrate`, `db:seed`).

## Imagens do pior caso

![](antes-depois/pior-caso--1440.png)

Os vídeos e as capturas brutas não são versionados (peso); refaça com os scripts acima.
