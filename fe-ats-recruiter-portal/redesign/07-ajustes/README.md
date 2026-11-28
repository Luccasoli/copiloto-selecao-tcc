# Ajustes pós-merge do redesign

Pedidos depois do merge do #47, mais o que eu deveria ter notado antes.

| # | O quê | Como ficou |
| --- | --- | --- |
| 1 | Chat da tela da vaga passava da janela (campo de mensagem em y=956 em 1440×900 e y=824 em 1366×768) | Em ≥1280 px a tela da vaga ocupa exatamente a janela: quadro rola por dentro, chat vai até o rodapé. Campo agora em y=829 e y=697 |
| 2 | Topo do chat sem vida | Ícone do copiloto em bloco verde-petróleo, selo "IA", fundo tingido; com pessoa selecionada, avatar com selo do copiloto |
| 3 | Filtro de status sem cursor de mão | Geral, não só ali: o Tailwind v4 não põe `cursor: pointer` em botões. Regra na base do CSS para tudo que é clicável |
| 4 | Faltavam transições | Pílula do filtro, menu principal e abas deslizam até o item ativo (200 ms, `ease-out` forte); conteúdo das listas entra com fade de 150 ms ao trocar de lista ou aba. Listas não animam ao filtrar (uso frequente). `prefers-reduced-motion` zera tudo |
| 5 | "ATS" sem vida | Símbolo de funil de seleção (`BrandMark`) + "ATS" + "Recrutador"; o mesmo símbolo é o favicon (`public/favicon.svg`) |
| 6 | (meu) Sem anel de foco no teclado nos botões escritos à mão | `:focus-visible` com contorno na cor do anel |
| 7 | (meu) Toast cobria o menu do recrutador | Toast embaixo, no centro (pedido do usuário) |
| 8 | (meu) Navegação sem retorno enquanto a vaga carrega | Eu tinha dito "tela em branco"; na verdade a tela anterior fica parada sem sinal. Barra de progresso fina no topo, que só aparece se a espera passar de 200 ms |
| 9 | (meu) Botões só de ícone sem dica | `title` em expandir, recolher e limpar seleção |
| 10 | (meu) Chat vazio com um bloco branco | Duas perguntas de exemplo clicáveis; clicar só preenche o campo, não envia |

Sem mudança de rota, chamada de API ou fluxo. 170 testes, typecheck e 4 e2e passando.

![](antes-depois-vaga--1366.png)
![](antes-depois-vaga-selecionada--1440.png)
![](antes-depois-vagas--1366.png)
![](antes-depois-vaga--390.png)
![](toast--1366.png)

## Segunda rodada

| # | O quê | Como ficou |
| --- | --- | --- |
| 11 | Toast simplório (padrão do sonner com fundo inteiro colorido) | `AppToaster`: cartão branco com sombra, ícone num círculo colorido, faixa da cor do tipo à esquerda, "×" discreto (só some em dispositivo com mouse) |
| 12 | "Quadro" na lista de vagas era só texto, e sumia no celular | Botão contornado com ícone de colunas e a contagem ("Quadro 5"), também no celular |
| 13 | Na tela de inscrições, "Voltar para a vaga" levava ao resumo mesmo vindo da lista | As duas telas da vaga têm o mesmo "← Vagas"; o resumo fica num link "Resumo e seções" ao lado de "Nova inscrição" |

![](antes-depois-toast.png)
![](antes-depois-quadro--1366.png)
![](antes-depois-quadro--390.png)
![](antes-depois-voltar--1366.png)

Vídeo das transições: [`transicoes--1366.webm`](transicoes--1366.webm). Capturas: `node redesign/07-ajustes.mjs antes|depois` e `node redesign/07b-ajustes.mjs antes|depois` (este cria uma pessoa para provocar o toast de sucesso: restaure o banco depois).
