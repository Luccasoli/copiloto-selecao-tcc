# Etapa 5b: detalhe da inscrição (`/applications/:id`)

Só dados oficiais do ATS; nenhum resultado do copiloto aparece aqui (regra do TCC mantida).

## O que mudou

- **Leitura à esquerda, ação à direita (1440):** currículo, respostas de triagem, avaliações oficiais, registrar
  avaliação e histórico numa coluna; **Mover etapa** e **Decisão** numa coluna fixa à direita (C1, C3). Em 390 px, as
  ações vêm depois da leitura, com um atalho "Ir para as ações" no cabeçalho.
- **Decisões:** Contratar (primário), Marcar desistência e Reprovar contornados; Reprovar em vermelho só no texto e na
  borda, não mais o botão mais forte da página. Mesmo diálogo de justificativa de antes.
- **Nomes no lugar de UUID:** "Última decisão por Ada Recruiter" e o autor de cada evento do histórico; UUID
  desconhecido vira "Recrutador 1a2b3c4d" (C2). `actorName` agora reconhece o UUID gravado no ATS.
- **Histórico como linha do tempo:** ponto cinza para etapa, ponto verde para decisão; data em pt-BR curta. A decisão
  "stage_move" que repete a transição (mesmo momento, autor e justificativa) aparece uma vez só.
- **Currículo longo** começa recolhido ("Mostrar currículo inteiro").
- **Carregando** com esqueleto; **não encontrada / erro** com explicação e link de volta.
- Cabeçalho: nome, e-mail e "Inscrição em <vaga>" (link para o quadro da vaga), status como ponto, etapa.

## O que não mudou

Rotas, chamadas (mover etapa, contratar, reprovar, desistência, reabrir, gravar avaliação), validações e mensagens.
Os componentes `ApplicationEvaluateForm` e `ApplicationEvaluationsSection` só trocaram o container e o título.

## Pior caso

`node redesign/05b-inscricao.mjs pior`: nome e e-mail longos, URL sem quebra no currículo, currículo de ~2.100
caracteres, respostas longas, 12 transições com três autores (um desconhecido). Quebrou: currículo empurrava a página
(corrigido: recolhido) e e-mail/URL longos (corrigido: `break-words`). Aguentou: histórico longo, nomes com acento,
autor desconhecido, Reabrir em inscrição contratada.

## Movimento

Nenhuma animação nova além das primitivas (diálogo do shadcn); botões herdaram `active:scale` só onde já havia
`Button`. Nada a revisar com review-animations nesta tela.

## Capturas

`node redesign/05b-inscricao.mjs estados` e `pior`. Pares em `antes-depois/`. Nenhuma ação gravada no banco.

## Imagem do pior caso

![](antes-depois/pior-caso.png)
