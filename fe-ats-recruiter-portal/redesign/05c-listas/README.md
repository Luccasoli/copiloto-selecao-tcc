# Etapa 5c: listas (Vagas, Modelos, Inscrições, Pessoas)

## O que mudou

- **Linhas no lugar de tabelas** (`components/ats/ListKit.tsx`, `list-classes.ts`): em telas largas, colunas
  alinhadas com títulos discretos; em 390 px, nome + uma linha de contexto + status, sem coluna cortada (E1).
  A linha inteira é clicável (o link principal se estende sobre ela); "Quadro" em Vagas fica acima, clicável à parte.
- **Status como ponto + rótulo** em toda parte: `StatusPill` (vaga) e `ApplicationStatusPill` (inscrição) mudaram
  de visual, mantendo nome e texto.
- **Vagas:** "Nova vaga ▾" com **Em branco**, **A partir de modelo** e **Com o assistente** (`/assistant`), abrindo
  os mesmos diálogos de antes; filtro de status em controle segmentado (contagens somem enquanto carrega ou dá erro).
- **Inscrições:** filtros compactos (em 390 px, Vaga numa linha, Status e Etapa lado a lado), rótulos sem caixa alta (E4).
- **Pessoas:** a tela `/candidates` se chama **Pessoas**, igual à aba; "Novo candidato" e "Editar" iguais.
- **Modelos:** mesmo padrão; "N/9 seções".
- **Estados:** esqueleto ao carregar e **erro de verdade** com "Tentar de novo" (refaz a mesma consulta) nas quatro
  listas (antes o erro aparecia como "nenhuma vaga corresponde aos filtros").
- Títulos e nomes longos quebram em até 2 linhas no celular e 1 linha com `title` em telas largas; contagens com
  separador de milhar.

## O que não mudou

Rotas, consultas, filtros e diálogos de criar vaga, criar a partir de modelo, criar/editar candidato e criar modelo.

## Testes

- Unitários: 196 passando, nenhum alterado.
- e2e ajustados por mudança de estrutura e rodados contra a stack: `jobs-materialization` ("Nova vaga" agora abre
  um menu; escolhe "Em branco" ou "A partir de modelo") e `application-create` (título "Pessoas"). **4/4 passando.**
  Os e2e gravam vagas e inscrições; o banco foi restaurado depois (`db:reset`, `db:migrate`, `db:seed`).

## Pior caso

`node redesign/05c-pior-caso.mjs` injeta 24 vagas, 30 inscrições e 12 pessoas com títulos e nomes longos, emoji,
ideogramas, departamento ausente e contagens de 0 a 3.151. Quebrou e foi corrigido: títulos cortados no celular
(agora 2 linhas), filtro de status cortado na borda (agora ocupa a largura), números sem separador.
Aguentou: e-mails longos (reticências + `title`), "1 inscrição" no singular, departamento ausente.

## Imagem do pior caso

![](antes-depois/pior-caso--390.png)
