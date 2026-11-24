# Redesign do portal do recrutador

Registro do redesign de UI/UX de `fe-ats-recruiter-portal` (11 e 12/10/2026). Só visual e de UX: mesmas rotas,
mesmas chamadas de API, mesmos fluxos. Regras do TCC mantidas: a lista clássica e o detalhe da inscrição mostram só
dados oficiais do ATS; o copiloto aparece só no painel de chat da tela da vaga; só o Confirmar grava avaliação
oficial, sempre com clique explícito do recrutador.

## Direção escolhida: E

**O quê.** Layout da direção A (quadro com todas as etapas e chat encaixado à direita; abas Quadro | Copiloto em
telas estreitas) com o cartão-documento da direção B (recomendação como manchete, evidência como citação), em
**Public Sans** e **neutros frios**, com o verde-petróleo só para ação e seleção. Mais:

- **chat enxuto:** uma ação principal ("Avaliar Casey"), o resto em "Mais", sem eco dos atalhos, cartão resumido com
  "Ver detalhes", Confirmar fixo enquanto o cartão está na tela;
- **auditoria em linguagem de usuário:** "A identidade pesou nesta sugestão. Com a identidade parcialmente oculta:
  Forte não. Com ela visível, o copiloto teria sugerido Forte sim.";
- **modo pesquisa (TCC):** interruptor no menu do recrutador; desligado, a tela não mostra tokens, tempos nem versões;
  ligado, cada cartão do copiloto ganha "Dados técnicos";
- **arquitetura de informação:** duas áreas no menu, **Vagas** (Vagas · Modelos, "Nova vaga ▾") e
  **Candidatos** (Inscrições · Pessoas).

**Por quê.** Na etapa 3 o recrutador ficou entre A (operacional) e B (editorial), mas não gostou da serifada e do
fundo creme de B. D juntou as duas; a E respondeu a dois retornos sobre a D: o chat tinha texto demais ("quero uma
experiência confortável e prática") e o cabeçalho misturava coisas de naturezas diferentes (modelos e assistente
são jeitos de criar vaga; candidatos e inscrições soltos confundiam). O último ajuste veio da frase da auditoria:
a interface deve ter cara útil para um usuário final, com um extra "científico" para o TCC à parte. Daí o modo pesquisa.

## Etapas e PRs (empilhados; integrar nesta ordem)

| Etapa | PR | Pasta |
| --- | --- | --- |
| 1 · Inventário (capturas, scripts) e selo "identidade parcialmente oculta" | #38 | [`01-inventario/`](01-inventario/README.md) |
| 2 · Diagnóstico (sem código) | #39 | [`02-diagnostico/`](02-diagnostico/README.md) |
| 3 · Direções A–E no protótipo `/prototype/vaga` | #40 | [`03-direcoes/`](03-direcoes/README.md) |
| 4 · Fundação: tokens e `PortalShell` | #41 | [`04-fundacao/`](04-fundacao/README.md) |
| 5a · Tela da vaga: quadro e chat do copiloto | #42 | [`05a-tela-vaga/`](05a-tela-vaga/README.md) |
| 5b · Detalhe da inscrição | #43 | [`05b-inscricao/`](05b-inscricao/README.md) |
| 5c · Listas: Vagas, Modelos, Inscrições, Pessoas | #44 | [`05c-listas/`](05c-listas/README.md) |
| 5d · Resumo e seções da vaga e do modelo | #45 | [`05d-vaga-secoes/`](05d-vaga-secoes/README.md) |
| 6 · Limpeza: protótipo removido; este registro | este PR | — |

O código do protótipo (cinco direções, seletor e fixture das respostas do copiloto) fica preservado no histórico da
branch `chore/redesign-recruiter-03-direcoes` (PR #40). Os scripts `03-direcoes.mjs` dependem dessa rota e só rodam
naquela branch.

## Galeria: antes e depois

Mesmos dados do seed, mesmas larguras (1440 e 390 px). Cada pasta tem mais pares, os estados (vazio, carregando,
erro) e o pior caso.

**Tela da vaga**

![](05a-tela-vaga/antes-depois/14-vaga-inscricao-selecionada--1440.png)
![](05a-tela-vaga/antes-depois/cartao-avaliacao--1440.png)
![](05a-tela-vaga/antes-depois/auditoria--1440.png)
![](05a-tela-vaga/antes-depois/13-vaga-inscricoes-erro--1440.png)
![](05a-tela-vaga/antes-depois/chat--390.png)

**Detalhe da inscrição**

![](05b-inscricao/antes-depois/40-inscricao-detalhe-ativa--1440.png)
![](05b-inscricao/antes-depois/40-inscricao-detalhe-ativa--390.png)

**Listas**

![](05c-listas/antes-depois/30-vagas--1440.png)
![](05c-listas/antes-depois/34-inscricoes--390.png)

**Resumo e seções da vaga**

![](05d-vaga-secoes/antes-depois/23-vaga-rascunho-resumo--1440.png)
![](05d-vaga-secoes/antes-depois/20-vaga-resumo--390.png)

**Cabeçalho e menus (fundação)**

![](04-fundacao/antes-depois/menus--390.png)

## Como refazer as capturas

Com a stack no ar (`backend`, `frontend-recruiter`, `selection-copilot`) e o banco no estado do seed:

```sh
node fe-ats-recruiter-portal/redesign/01-inventario.mjs                 # antes (ou OUT_DIR=<pasta> para um depois)
node fe-ats-recruiter-portal/redesign/05a-tela-vaga.mjs estados
node fe-ats-recruiter-portal/redesign/05a-tela-vaga.mjs fluxo desktop --video --confirm
node fe-ats-recruiter-portal/redesign/05a-pior-caso.mjs desktop|mobile
node fe-ats-recruiter-portal/redesign/05b-inscricao.mjs estados|pior
node fe-ats-recruiter-portal/redesign/05c-pior-caso.mjs
node fe-ats-recruiter-portal/redesign/montage.mjs <saida.png> <largura> "Antes=a.png" "Depois=b.png"
```

`--confirm` grava uma avaliação oficial que o seed não remove: depois, `db:reset`, `db:migrate` e `db:seed` no backend.

## Fica para depois (fora do escopo)

- O texto da auditoria que vem do copiloto ainda diz "Com identidade oculta…"
  (`agent-selection-copilot/src/graph/audit-comparator.ts`); na interface ele só aparece no modo pesquisa.
- O backend não limita o tamanho de título de vaga, nome de etapa, nome de pessoa nem nome de critério.
- Depois do redesign, a tela do Assistente de criar vaga (`/assistant`) saiu do portal, com o botão "Continuar no
  assistente" e a opção "Com o assistente" do "Nova vaga ▾": não é mais o foco do TCC. O pacote
  `agent-job-creation-copilot` e o serviço dele no Compose continuam no repositório.
