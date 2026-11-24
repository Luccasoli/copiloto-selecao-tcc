# Dados da QP1 — qualidade das notas


- `job.json`: vaga Frontend Sênior (Triagem), os três critérios da demonstração de 13/10 e as duas perguntas de triagem, iguais para todos.
- `profiles/q1–q6.json`: seis currículos sintéticos em gradiente (sênior completo; React sem acessibilidade; pleno mediano; líder com React raso; backend fora da área; só palavras-chave). `role` vai só para o relatório, nunca para o modelo.
- `gabarito.json`: por currículo × critério, a faixa esperada, o trecho literal que a justifica (`null` = ausência) e o motivo; a recomendação esperada e o nível no gradiente (`topo`, `meio`, `fundo`).

**Autoria e registro.** Currículos e gabarito rascunhados pelo agente de desenvolvimento (Claude Opus 5.5, da Anthropic), que não é o modelo avaliado, e revisados pelo autor. Enquanto `status` for `rascunho`, o runner só roda com `--allow-draft` (ensaio). A aprovação muda `status` para `aprovado`; esse commit é a data de registro, e o gabarito não muda depois da primeira execução.

`npm test` confere que cada trecho do gabarito existe literalmente no currículo ou nas respostas.
