# Etapa 4: fundação

Direção escolhida na etapa 3: **E** (layout de A, cartão-documento de B, sem serifa nem fundo creme, chat enxuto,
cabeçalho com duas áreas e modo pesquisa). Esta etapa aplica só a base: tokens e `PortalShell`. As telas mudam
de verdade na etapa 5.

## O que mudou

**Tokens (`src/styles.css`)**
- Fundo neutro frio (`oklch(0.975 0.003 250)`), superfícies e cartões brancos, bordas `slate-200`.
- Verde-petróleo (`--primary: oklch(0.46 0.075 195)`) só para ação e seleção; `--accent` é um verde bem claro.
- Uma família só, Public Sans. `--font-serif` aponta para ela, então os 17 títulos que usavam `font-serif` mudam
  sem editar tela por tela. `h1–h3` em 600. Fraunces sai do link do Google Fonts.
- Sem o gradiente do `body` (resolve A7: a faixa lisa onde o gradiente terminava).
- Novos: `--font-mono`, `--ease-out`, `--ease-in-out`, `--shadow-xs/sm/lg`; `prefers-reduced-motion` zera transições.

**`PortalShell`**
- Menu com duas áreas: **Vagas** (Vagas, Modelos, e o Assistente pela lista de vagas) e **Candidatos**
  (Inscrições, Pessoas). Faixa de abas embaixo do cabeçalho nas quatro listas. Rotas iguais.
- 390 px: hambúrguer com as duas áreas e a tela atual marcada (resolve A8).
- Recrutador: botão compacto (iniciais + nome) com menu: Ada/Ben e o interruptor **Modo pesquisa (TCC)**,
  guardado no navegador (`src/lib/ats/research-mode.ts`); selo "pesquisa" no botão quando ligado. Os cartões passam
  a usar o modo na etapa 5.
- `/jobs`: botão "Com o assistente" para o Assistente continuar acessível sem item no menu (vira "Nova vaga ▾" na etapa 5).

## Antes e depois

Mesmos dados do seed, mesmas larguras. Antes = capturas da etapa 1; depois = `OUT_DIR=04-fundacao node redesign/01-inventario.mjs`
e `node redesign/04-fundacao.mjs` (menus). Pares em `antes-depois/`.

![](antes-depois/30-vagas--1440.png)
![](antes-depois/10-vaga-inscricoes--1440.png)
![](antes-depois/menus--390.png)

## Ainda não resolvido (etapa 5)

- Lista de vagas: com o terceiro botão, as ações descem para baixo da descrição em 1440.
- Listas em 390 px continuam com colunas cortadas (E1); pílulas de status em caixa alta.
- Tela da vaga: cabeçalho duplicado, coluna cortada, chat antigo.
