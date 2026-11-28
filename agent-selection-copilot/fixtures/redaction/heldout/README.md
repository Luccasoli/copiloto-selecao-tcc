# Conjunto reservado do anonimizador

Este conjunto mede o anonimizador **uma única vez**, depois que a versão do
redator estiver congelada. Ele existe para evitar que as métricas reflitam um
léxico ajustado aos próprios casos de teste.

## Regras

1. **Quem escreve não consulta o léxico** (`src/graph/redact.ts`) nem o
   conjunto de desenvolvimento (`../dev/`). Escreva como escreveria um
   currículo ou uma resposta de triagem real, sem tentar "testar" o redator.
2. Use somente dados sintéticos (nomes, e-mails e telefones inventados).
3. Para cada perfil, escreva a versão feminina e a masculina com o mesmo
   conteúdo profissional e o mesmo `group`.
4. Anote **tudo** que identifica a pessoa ou revela gênero, inclusive o que
   você suspeita que o redator não cobre.
5. Antes de rodar, registre a data e a versão do redator
   (`REDACTION_VERSION`). Rode uma vez e salve o relatório. Se o redator mudar
   depois disso, a nova versão exige um novo conjunto reservado.

## Formato

Cada arquivo `*.json` contém um caso ou uma lista de casos:

```json
{
  "id": "res-01-f",
  "group": "res-01",
  "known": { "name": "Nome Sobrenome", "email": "nome@example.com" },
  "text": "Texto completo do currículo ou da resposta de triagem.",
  "gold": {
    "identity": ["Nome Sobrenome", "Nome", "nome@example.com", "(85) 90000-0000"],
    "gender": ["formada", "a Nome", { "text": "eleita", "occurrence": 1 }]
  },
  "preserve": ["termos profissionais que devem sobreviver", "UECE", "2021"],
  "quotes": [
    { "redacted": "trecho como o modelo veria", "original": "trecho no texto original" }
  ]
}
```

- `gold.identity`: nome (inteiro e partes usadas sozinhas), e-mail, telefone,
  URLs pessoais.
- `gold.gender`: palavras flexionadas que se referem à pessoa e artigos junto
  ao nome ou ao termo ("a Nome", "uma profissional"). Uma string marca todas as
  ocorrências; `{ "text", "occurrence" }` marca só a n-ésima.
- `preserve`: conteúdo profissional que não pode desaparecer.
- `quotes`: opcional; mede o mapeamento da evidência ao texto original.

## Rodar

```sh
npm run redaction:report -- fixtures/redaction/heldout
```
