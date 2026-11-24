# Etapa 2: diagnóstico

Leitura das capturas da [etapa 1](../01-inventario/README.md) com o critério da skill `emil-design-eng`.
Os números batem com as marcas vermelhas nas imagens desta pasta (regeradas por
`node redesign/annotate.mjs redesign/02-diagnostico/marcas.json`). Sem mudança de código nesta etapa.

Ordem das telas = ordem de impacto: quanto a tela é usada na demonstração do TCC × quanto o problema atrapalha.
Dentro de cada tela, do mais grave ao menos grave.

---

## A. Tela da vaga: quadro por etapa + chat (`/jobs/:id/applications`)

![](A-vaga--1440.png)
![](A-vaga--390.png)

| # | O que se vê | Por que importa | Categoria |
| --- | --- | --- | --- |
| 10 | Com a API em erro, o quadro diz "Nenhuma inscrição ainda." e mostra colunas vazias ([erro](A-vaga-erro--1440.png)). | O recrutador conclui que não há candidatos. É informação falsa, não só feia. | Estados |
| 2 | A coluna "Oferta" (e Harper, a contratada) fica cortada embaixo do painel do chat; nada indica que o quadro rola para o lado. Em 390 px, só uma coluna e meia aparecem. | Uma etapa inteira do funil some sem aviso. | Densidade / layout |
| 1 | Dois cabeçalhos empilhados dizem a mesma coisa: "Senior Backend Engineer (Platform) · ABERTA · Inscrições da vaga" e logo abaixo "Inscrições desta vaga · ABERTA". Em 390 px, o título ocupa 3 linhas e o selo flutua solto à direita. | Gasta ~190 px verticais antes do quadro; dois selos ABERTA iguais disputam atenção. | Hierarquia |
| 3 | O cartão da inscrição repete a etapa ("Entrevista" dentro da coluna Entrevista) e "Usar no chat" é texto cinza de 12 px, igual a uma legenda. A seleção ativa é só um fundo levemente esverdeado. | "Usar no chat" é a porta de entrada do copiloto e é o elemento mais apagado do cartão. | Hierarquia / cor |
| 4 | Os 4 atalhos do chat são pílulas cinzas idênticas, em duas linhas. "Avaliar esta pessoa" (a ação principal do TCC) pesa o mesmo que "Inscritos desta vaga". | Nenhum atalho guia o próximo passo. | Hierarquia |
| 5 | Antes da primeira pergunta, ~240 px do painel ficam vazios entre a dica tracejada e o composer. Em 390 px o painel inteiro vai para baixo do quadro. | Espaço morto no lugar onde o cartão vai aparecer; no celular, o chat fica longe do cartão que o abriu. | Espaçamento |
| 9 | Em 390 px o painel do chat fica abaixo do quadro, a ~760 px do topo; ao tocar "Usar no chat" nada rola até ele. | O toque parece não ter efeito. | Estados / movimento |
| 6 | "Nova inscrição" é o único botão sólido da tela, num quadro descrito como "somente leitura". | O olhar vai para uma ação secundária desta tela. | Hierarquia |
| 7 | O gradiente do fundo para na altura da janela (900 px em 1440, ~845 px em 390) e deixa uma faixa lisa embaixo. | Parece um bug de renderização. Vale para todas as telas longas. | Cor |
| 8 | Em 390 px não há navegação: o cabeçalho mostra só a marca (em 2 linhas) e o seletor de recrutador ocupando metade da largura. | No celular não dá para ir de Vagas para Inscrições. Vale para todas as telas. | Layout |
| 11 | Carregando = o texto "Carregando inscrições…" centralizado num vão vazio ([carregando](A-vaga-carregando--1440.png)); o cabeçalho e o chat já aparecem prontos. | Quando os dados chegam, o quadro "pula" de 1 linha para ~300 px. Um esqueleto das colunas evitaria o salto. | Estados |

## B. Cartões do copiloto (dentro do chat)

![](B-cartao-avaliacao.png) ![](B-cartao-auditoria.png)

| # | O que se vê | Por que importa | Categoria |
| --- | --- | --- | --- |
| 1 | "INSIGHT" em caixa alta de 10 px e "Ainda não é avaliação oficial" em 11 px cinza, na mesma linha. | É a frase que separa sugestão de decisão oficial (regra do TCC) e é o menor texto do cartão. | Hierarquia / tipografia |
| 2 | O cartão abre com um `select` "Forte não" do mesmo tamanho dos campos do formulário oficial, seguido de um parágrafo de 5 linhas sem destaque. | O primeiro elemento é um campo editável, então o cartão parece um formulário já preenchido, não uma sugestão para revisar. A recomendação deveria ser lida antes de ser editada. | Hierarquia |
| 3 | A evidência é uma `textarea` de 3 linhas com rolagem própria, dentro de um painel que também rola; o texto aparece cortado no meio ("Painéis offline para times de gente: exportação CSV"). | Rolagem dentro de rolagem; a evidência, que justifica a nota, é a parte menos legível. | Densidade |
| 4 | "2 alertas" é uma linha laranja fechada por padrão. | Alertas escondidos atrás de um clique, logo acima do Confirmar. | Estados / cor |
| 5 | Confirmar é preto (`bg-foreground`), fora da paleta verde do resto do portal; Descartar tem quase o mesmo tamanho. | Única ação que grava avaliação oficial: precisa ser inequívoca, mas no tom do sistema. | Cor |
| 6 | "Custo: 2271 tokens (1925 prompt + 346 completion)" e "Tempo: 10,4 s · Gasto: 2320 tokens" com o mesmo peso do resto. | Informação técnica (útil ao TCC) no mesmo nível do conteúdo; e em inglês ("prompt", "completion"). | Hierarquia |
| 7 | Tabela da auditoria com cabeçalhos de 10 px em caixa alta e espaçamento largo ("COM IDENTIDADE  ÀS CEGAS"); as notas iguais (3/5 e 3/5) pesam o mesmo que as divergentes. | A diferença, que é o que o recrutador precisa ver, não salta. | Tipografia |
| 8 | A divergência aparece toda em laranja (linha "Recomendação" + frase), a cor de aviso, logo antes de "Nenhuma das versões é tratada como a correta". | A cor diz "erro" e o texto diz "não é erro". | Cor |

## C. Detalhe da inscrição (`/applications/:id`): só dados oficiais

![](C-inscricao--1440.png)

| # | O que se vê | Por que importa | Categoria |
| --- | --- | --- | --- |
| 1 | Contratar (verde sólido) e Reprovar (vermelho sólido) são os primeiros botões da página, colados, antes de qualquer informação sobre a pessoa. | Decisões irreversíveis no topo, com o mesmo peso; o vermelho grita mais que o nome. | Hierarquia / cor |
| 3 | Uma coluna de 6 cartões iguais (Mover etapa, Currículo, Triagem, Registrar avaliação, Avaliações, Histórico) com ~2000 px de altura (~5900 em 390). Nada de navegação interna. | Para ver o histórico, rola-se a página inteira; ler (currículo) e agir (mover, avaliar) se misturam. | Densidade / layout |
| 2 | "Recrutador: aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" no cabeçalho e o mesmo UUID em cada linha do histórico. | Ruído; o nome do recrutador já existe no seletor (Ada/Ben). | Conteúdo |
| 4 | Mesmo corte do gradiente da tela A, aqui no meio do cartão do currículo. | Idem A7. | Cor |

## D. Resumo da vaga e seções (`/jobs/:id`, `/jobs/:id/:section`)

![](D-vaga-resumo--1440.png)

| # | O que se vê | Por que importa | Categoria |
| --- | --- | --- | --- |
| 1 | As 9 seções aparecem duas vezes: na lista lateral e na grade "Visão geral" logo ao lado. Em 390 px, uma embaixo da outra (18 itens). | Duplicação pura; a grade não acrescenta nada além de "Completa". | Densidade |
| 2 | "Inscrições (5)", "Duplicar vaga", "Salvar como modelo" e "Fechar vaga" são 4 botões contornados idênticos. "Inscrições" é navegação (leva à tela A), e "Fechar vaga" muda o status. | O caminho para a tela principal do TCC parece uma ação qualquer. | Hierarquia |
| 3 | Texto mistura idiomas: "Escolha uma Job Section para editar". Nos campos, valores crus: `full_time`, `senior` ([21](../01-inventario/21-vaga-secao-basics--1440.png)). | Acabamento. | Conteúdo |

## E. Listas (`/jobs`, `/applications`, `/candidates`)

![](E-vagas--390.png) ![](E-inscricoes--390.png)

| # | O que se vê | Por que importa | Categoria |
| --- | --- | --- | --- |
| 1 | Em 390 px as tabelas cortam as colunas da direita: em Vagas some "Abrir/Board"; em Inscrições somem status, etapa e "Abrir". Os títulos quebram palavra por palavra. | No celular não há como abrir uma vaga ou inscrição a partir da lista. | Layout |
| 2 | O campo de busca de Vagas fica deslocado ~20 px à direita em 390 px. | Desalinhamento visível. | Espaçamento |
| 4 | Em Inscrições (390 px), os três filtros ocupam ~210 px, um por linha, com larguras diferentes. | O conteúdo começa abaixo da metade da tela. | Densidade |
| — | Com a API em erro, Vagas diz "Nenhuma vaga corresponde aos filtros." e mostra contadores "0" ([32](../01-inventario/32-vagas-erro--1440.png)); Inscrições, idem ([35](../01-inventario/35-inscricoes-erro--1440.png)). Carregando também não tem estado próprio ([31](../01-inventario/31-vagas-carregando--1440.png)). | Mesmo problema de A10. | Estados |

## F. Modelos e Assistente (legado)

Mesma linguagem visual das telas acima; o Assistente de criar vaga é legado do TCC anterior. Herdam o que
for feito na fundação (etapa 4) e não recebem PR próprio, salvo se você pedir.

---

## Transversal

**Tipografia.** Três tamanhos de rótulo convivem: 10 px caixa alta com `tracking-[0.18em]` ("ASSISTENTE",
"INSIGHT", "PORTAL DO RECRUTADOR"), 11 px e 12 px. A serifada dos títulos é boa, mas a do H1 da vaga (≈32 px) e a do H2
(≈24 px) ficam próximas demais para marcar níveis.

**Cor.** O verde-petróleo é o primário; Confirmar foge dele (preto), o laranja serve tanto para alerta quanto para
"diferente", e o vermelho sólido de Reprovar é a cor mais forte do portal.

**Raios e sombras.** Cartões, colunas, pílulas e campos usam raios parecidos mas não iguais, e quase não há
sombra: tudo é borda de 1 px. O quadro e o chat parecem do mesmo nível que os cartões dentro deles.

**Movimento.** Hoje só existe `transition-colors` em links e o `scrollTo({ behavior: "smooth" })` do chat.
- O cartão do copiloto surge de uma vez depois de ~10–60 s de "Aguarde…" (texto de 12 px, sem indicador). Merece
  entrada curta (opacidade + `translateY` pequeno, ~200 ms, `ease-out`) e um indicador de progresso de verdade.
- Botões não têm resposta ao toque (`:active` com `scale(0.97)`).
- A seleção de um cartão do quadro e a troca de contexto do chat acontecem sem transição; um destaque breve no
  cabeçalho do chat ajudaria a ligar as duas coisas.
- Nada deve animar ao trocar de etapa no quadro nem em navegação de lista (uso frequente).

## Ordem proposta para a etapa 5 (um PR por item)

1. Tela da vaga (A), incluindo estados de erro e carregando do quadro.
2. Cartões do copiloto (B).
3. Detalhe da inscrição (C).
4. Listas (E), com os estados de erro e o layout em 390 px.
5. Resumo da vaga e seções (D).

A fundação (etapa 4) resolve antes os itens transversais: tokens, gradiente (A7), navegação em 390 px (A8) e
o cabeçalho do `PortalShell`.
