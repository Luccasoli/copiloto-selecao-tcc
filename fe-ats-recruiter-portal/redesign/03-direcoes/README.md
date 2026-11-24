# Etapa 3: direções para a tela da vaga

Protótipo descartável em `/prototype/vaga` (arquivos `src/routes/prototype.vaga.tsx` e `src/routes/-prototype-vaga/`).
Lê a vaga e as inscrições reais do seed e não grava nada. A conversa do chat é uma fixture com as respostas reais do
copiloto para Casey (avaliação e auditoria), capturadas nesta sessão. A barra preta embaixo alterna a direção
(setas ou ← →) e o estado (com dados, vazio, carregando, erro).

```
http://127.0.0.1:5173/prototype/vaga?variant=A
http://127.0.0.1:5173/prototype/vaga?variant=B&sel=10000000-0000-4000-8000-00000000002c
http://127.0.0.1:5173/prototype/vaga?variant=C&estado=erro
```

Capturas: `node redesign/03-direcoes.mjs` → `<direção>-<n>-<estado>--<largura>.png`; comparações lado a lado em `cmp-*.png`.

## A · Densa e operacional

Tela inteira, sem margem centralizada. Barra de 48 px, cabeçalho da vaga numa linha só, quadro com **todas as etapas
visíveis** (colunas se dividem na largura), chat encaixado à direita na altura da janela. Linhas de inscrição com
um ponto colorido no lugar da pílula. Só sans-serif, 13 px, raios de 6 px. Em 390 px: abas "Quadro | Copiloto"; escolher
alguém abre a aba do copiloto.

**Prós.** Resolve A1, A2, A3, A5 e A7 do diagnóstico sem mudar o modelo mental atual (quadro + chat lado a lado). Cabe mais
informação por tela; o recrutador vê a fila e a conversa ao mesmo tempo. Cartão compacto com a faixa
"Sugestão do copiloto · ainda não é avaliação oficial" no topo e Confirmar no verde do sistema.
**Contras.** Perde a personalidade do portal atual (a serifada e o papel quente somem): parece qualquer painel
administrativo. Em 1440 sobra área vazia embaixo do quadro com só 5 inscrições. No chat de 400 px o cartão de avaliação
ainda pede rolagem para chegar ao Confirmar.

## B · Editorial e calma

Mantém e acentua a identidade atual: papel quente, Fraunces grande, muito espaço. **Não há quadro horizontal**: as
etapas viram seções empilhadas de uma coluna de leitura, com "Conversar sobre <nome>" em cada linha. O copiloto vive
numa **gaveta** que só abre quando chamado (à direita em 1440, folha de baixo em 390). O cartão de avaliação é lido como
um documento: "Forte não" como manchete, nota em pontos, evidência como citação, "Pontos de atenção" abertos.

**Prós.** É a direção que mais melhora o cartão (B1–B8): a recomendação é lida antes de ser editada, e o aviso de
"ainda não é avaliação oficial" é a primeira coisa do cartão. Funciona igual em 390 e 1440 sem rolagem lateral.
Combina com uma demonstração de TCC (calma, legível em projetor).
**Contras.** Com a gaveta aberta, a lista fica parcialmente coberta: não dá para ver a fila e a conversa juntas.
Com muitas inscrições (dezenas por etapa) a coluna fica longa; o "quadro" deixa de ser um quadro. A edição das notas
ficaria atrás de "Ajustar notas", um clique a mais (o fluxo de editar → Confirmar continua igual).

## C · Focada no chat

Inverte a hierarquia: a conversa é o palco. Fila de pessoas numa barra lateral escura (com iniciais e status), o funil
vira uma faixa de contagens no topo ("Triagem 2 · Entrevista 2 · Oferta 1"), e a coluna central de 760 px dá aos cartões
largura de documento, em duas colunas, com barra de ação própria ("Nada é gravado no ATS até você confirmar." ·
Descartar · Confirmar). Em 390 px: fila → conversa, uma tela por vez.

**Prós.** O melhor lugar para o cartão do copiloto: tudo visível sem rolagem em 1440, inclusive Confirmar. Os atalhos
viram botões de verdade, com "Avaliar esta pessoa" como ação principal. Bom para gravar o vídeo da demonstração.
**Contras.** Some o quadro por etapa como vista principal: o que hoje é "a vaga" passa a ser "um chat com uma fila". Isso
puxa o copiloto para o centro da tela da vaga, o que conversa mal com a ideia do TCC de que o copiloto é assistente e o
ATS é a fonte oficial. A barra escura cria uma segunda linguagem visual que as outras telas (listas, detalhe) não têm.

## D · A + B, sem serifa (pedida depois da primeira rodada)

Você ficou entre A e B, mas não gostou da serifada (Fraunces) nem do fundo amarelado de B. D junta as duas:
**layout de A** (quadro com todas as etapas visíveis, chat encaixado à direita em 1440, abas "Quadro | Copiloto"
em 390) com o **cartão-documento de B** ("Forte não" como manchete, nota em barras, evidência como citação, alertas
abertos, "Ajustar notas" para editar). Tipografia só Public Sans; fundo neutro frio (`#f6f7f9`) com superfícies brancas;
verde-petróleo só para ação e seleção. Linhas do quadro um pouco mais altas que em A.

Ideia nova: **a sugestão do copiloto tem borda tracejada** e um selo escuro "Sugestão · ainda não é avaliação oficial";
o que é oficial no ATS continua com borda sólida. A diferença entre provisório e oficial fica visível sem depender de
ler o texto. Em erro e carregando, as contagens ("5 inscrições", "Quadro (5)") somem em vez de mostrar números velhos.

**Prós.** Fila e conversa juntas (de A), cartão legível (de B), sem as duas coisas de que você não gostou. O chat ficou
mais largo (32rem) porque o quadro com 3 etapas tem folga.
**Contras.** Em 1440 o Confirmar ainda fica abaixo da dobra do painel do chat (o cartão tem ~600 px). Dá para resolver
na etapa 5 recolhendo a evidência em 3 linhas com "ver trecho completo", ou deixando o modo "Expandir" mostrar o cartão
em duas colunas (como em C). Com 6+ etapas, as colunas ficam estreitas e o quadro volta a precisar de rolagem lateral.

## E · D com chat enxuto (pedida depois da D)

Retorno sobre a D: chat poluído, com texto demais; o pedido é uma experiência confortável e prática. O cabeçalho
de navegação fica como antes (5 seções numa barra é o padrão certo); a fundação só corrige o menu em 390 px, o seletor
de recrutador e a altura do cabeçalho da vaga. A E mantém a casca da D e muda só o chat:

1. **Topo em uma linha:** iniciais, nome e etapa da pessoa, limpar e expandir.
2. **Uma ação principal** ("Avaliar Casey") e um **"Mais"** com Auditar, Por quê? e Inscritos desta vaga.
3. **Sem eco do pedido:** em vez da bolha "Avaliar esta pessoa" e da frase "Reutilizando insight…", um separador
   discreto "Avaliação · agora"; a frase do copiloto vai para o rodapé do cartão, em 11 px.
4. **Cartão resumido:** selo "Sugestão · ainda não é oficial", recomendação, nota, duas linhas da justificativa e
   "2 pontos de atenção". **Ver detalhes** abre justificativa inteira, evidência, alertas e "Ajustar notas".
5. **Auditoria como faixa** dentro do cartão ("às cegas, Forte não; com identidade, Forte sim · detalhes").
6. **Confirmar fixo** no rodapé do chat enquanto houver sugestão pendente: "Sugestão pendente · Forte não · Casey",
   Descartar e Confirmar. É o único Confirmar da tela, sempre visível, sempre clique explícito.

**Prós.** O cartão resumido cabe inteiro no painel, em 1440 e em 390; Confirmar nunca fica abaixo da dobra.
A tela tem uma ação primária por vez. O texto visível do chat caiu para cerca de um terço do da D.
**Contras.** Auditar passa a ficar dentro de "Mais" (um clique a mais numa ação central da demonstração do TCC;
dá para promovê-la a botão quando já houver avaliação). Detalhes importantes (evidência e alertas) ficam atrás de um
clique; "2 pontos de atenção" fica visível para não esconder que existem.

### Arquitetura de informação do cabeçalho (na E)

Retorno: o cabeçalho também precisa mudar. Vagas e Modelos são muito próximos, o Assistente solto não faz sentido, e
Candidatos e Inscrições lado a lado confundem. Proposta aplicada na E (`&tela=vagas|modelos|inscricoes|pessoas`):

| Menu | Abas | Rotas de hoje (não mudam) | Extra |
| --- | --- | --- | --- |
| **Vagas** | Vagas · Modelos | `/jobs`, `/job-templates` | "Nova vaga ▾": Em branco · A partir de modelo · Com o assistente (`/assistant`) |
| **Candidatos** | Inscrições · Pessoas | `/applications`, `/candidates` | Aba padrão: Inscrições, a lista de trabalho |

O seletor de recrutador vira um botão compacto (iniciais + nome) à direita; em 390 px o menu de hambúrguer lista as
duas áreas com suas abas e marca a tela atual. As listas em 390 px mostram nome, uma linha de contexto e o status, sem
colunas cortadas (resolve E1 do diagnóstico). No protótipo a lista de inscrições está sem os filtros de vaga, status e
etapa só por simplificação: na implementação eles continuam.

### Auditoria em linguagem de usuário e modo pesquisa (na E)

Retorno: "Auditoria: às cegas, Forte não; com identidade, Forte sim." soa estranho; a interface deve ter cara útil
para um usuário final, com um extra "científico" para o TCC.

- **Faixa da auditoria** (fala de consequência, não do experimento): "⚠ A identidade pesou nesta sugestão. Com a
  identidade parcialmente oculta: Forte não. Com ela visível, o copiloto teria sugerido Forte sim." Sem divergência:
  "✓ Com a identidade visível, a sugestão seria a mesma." **Ver comparação** abre critérios e recomendação lado a lado
  (Parcialmente oculta × Identidade visível) e lembra que nenhuma das duas é a resposta certa: a decisão é do recrutador.
- **Modo pesquisa (TCC)**, um interruptor no menu do recrutador, junto do seletor Ada/Ben (os dois são controles de
  demonstração). Desligado (padrão), os cartões não mostram tokens, tempos nem versões. Ligado, cada cartão ganha o
  painel "Dados técnicos" em fonte mono: ids, status, versão dos critérios e da redação, tokens da avaliação e da
  auditoria (com identidade, às cegas, gastos), latência, limite, maior delta, divergentes, se a avaliação às cegas foi
  reaproveitada e as mensagens cruas do copiloto. Um selo "pesquisa" no cabeçalho indica que o modo está ligado.

Nada disso muda chamada de API: tudo já chega nas respostas do copiloto; só muda o que fica visível.

## Comparação rápida

| | A · Densa | B · Editorial | C · Chat | D · A + B | E · D enxuta |
| --- | --- | --- | --- | --- | --- |
| Quadro e chat visíveis juntos (1440) | sim | não (gaveta) | fila sim, quadro não | sim | sim |
| Cartão inteiro sem rolar (1440) | não | não | sim | não | sim (resumido) |
| Confirmar sempre visível | não | não | sim | não | sim |
| 390 px sem rolagem lateral | sim | sim | sim | sim | sim |
| Serifada / fundo creme | não | sim | não | não | não |
| Esforço para levar às outras telas | baixo | médio | alto | baixo | baixo |
| Peso do copiloto na tela | igual ao de hoje | menor (sob demanda) | maior | igual ao de hoje | igual, mais quieto |

## Minha recomendação

Primeira rodada: B como base, com o chat encaixado de A. Depois do seu retorno sobre a fonte e a cor, D; depois do
retorno sobre o chat, **E**. O cartão de C (duas colunas com barra de ação) pode entrar no modo "Expandir".

## Imagens

A, B e C em 390 px, com Casey selecionada:

![](cmp-selecionada--390.png)

D e E em 390 px:

![](cmp-DE-selecionada--390.png)

E em 1440 px, a direção escolhida:

![](E-1-selecionada--1440.png)

Modo normal (Ver comparação) e modo pesquisa em 1440 px:

![](cmp-E-modos--1440.png)

As demais capturas (cada direção e estado nas duas larguras) não são versionadas; para refazê-las, rode
`03-direcoes.mjs` na branch `chore/redesign-recruiter-03-direcoes`, onde a rota do protótipo existe.
