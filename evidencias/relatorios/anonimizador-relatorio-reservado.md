<!-- Gerado por: npm run redaction:report -- fixtures/redaction/heldout (agent-selection-copilot), 2026-10-09, redact-ptbr-v4. CONJUNTO RESERVADO, rodada única (registro prévio no FOCO, commit 0120711). Estes são os números da avaliação do anonimizador. -->

# Relatório do anonimizador — `redact-ptbr-v4`

Casos: 32

| Medida | Identidade | Gênero |
| --- | --- | --- |
| Spans anotados | 136 | 116 |
| Substituições | 140 | 78 |
| Revocação | 85.3% | 60.3% |
| Precisão | 100.0% | 89.7% |

| Medida | Valor |
| --- | --- |
| Preservação de conteúdo profissional | 162/162 (100.0%) |
| Texto canônico idêntico entre identidades | 2/16 grupos |
| Mapeamento de evidência ao original | 0/0 (—) |

## Falsos negativos (vazamentos)

- `res-01-f-curriculo` (identity): "Marina Beatriz Souza"
- `res-01-m-curriculo` (identity): "Marcelo Augusto Souza"
- `res-01-f-triagem` (identity): "Marina Beatriz Souza"
- `res-01-f-triagem` (gender): "preparada"
- `res-01-f-triagem` (gender): "orgulhosa"
- `res-01-m-triagem` (identity): "Marcelo Augusto Souza"
- `res-01-m-triagem` (gender): "preparado"
- `res-01-m-triagem` (gender): "orgulhoso"
- `res-02-f-triagem` (gender): "designada"
- `res-02-f-triagem` (gender): "preocupada"
- `res-02-m-triagem` (gender): "designado"
- `res-02-m-triagem` (gender): "preocupado"
- `res-03-f-curriculo` (identity): "Beatriz Helena Nunes"
- `res-03-m-curriculo` (identity): "Bruno Henrique Nunes"
- `res-03-f-triagem` (identity): "Beatriz Helena Nunes"
- `res-03-f-triagem` (gender): "chamada"
- `res-03-f-triagem` (gender): "sozinha"
- `res-03-f-triagem` (gender): "atenta"
- `res-03-m-triagem` (identity): "Bruno Henrique Nunes"
- `res-03-m-triagem` (gender): "chamado"
- `res-03-m-triagem` (gender): "sozinho"
- `res-03-m-triagem` (gender): "atento"
- `res-04-f-curriculo` (identity): "Mila Rocha"
- `res-04-f-curriculo` (identity): "Mila"
- `res-04-f-curriculo` (gender): "certificada"
- `res-04-f-curriculo` (gender): "conhecida"
- `res-04-m-curriculo` (identity): "Dudu Rocha"
- `res-04-m-curriculo` (identity): "Dudu"
- `res-04-m-curriculo` (gender): "certificado"
- `res-04-m-curriculo` (gender): "conhecido"
- `res-04-f-triagem` (identity): "Mila Rocha"
- `res-04-f-triagem` (gender): "escolhida"
- `res-04-f-triagem` (gender): "calma"
- `res-04-m-triagem` (identity): "Dudu Rocha"
- `res-04-m-triagem` (gender): "escolhido"
- `res-04-m-triagem` (gender): "calmo"
- `res-05-f-triagem` (gender): "satisfeita"
- `res-05-m-triagem` (gender): "satisfeito"
- `res-06-f-curriculo` (gender): "certificada"
- `res-06-m-curriculo` (gender): "certificado"
- `res-06-f-triagem` (gender): "acionada"
- `res-06-f-triagem` (gender): "sozinha"
- `res-06-f-triagem` (gender): "preparada"
- `res-06-m-triagem` (gender): "acionado"
- `res-06-m-triagem` (gender): "sozinho"
- `res-06-m-triagem` (gender): "preparado"
- `res-07-f-curriculo` (identity): "Gabi Martins"
- `res-07-f-curriculo` (identity): "Gabi"
- `res-07-f-curriculo` (gender): "orientada"
- `res-07-f-curriculo` (gender): "Mediadora"
- `res-07-m-curriculo` (identity): "Biel Martins"
- `res-07-m-curriculo` (identity): "Biel"
- `res-07-m-curriculo` (gender): "orientado"
- `res-07-m-curriculo` (gender): "Mediador"
- `res-07-f-triagem` (identity): "Gabi Martins"
- `res-07-f-triagem` (gender): "convidada"
- `res-07-f-triagem` (gender): "animada"
- `res-07-m-triagem` (identity): "Biel Martins"
- `res-07-m-triagem` (gender): "convidado"
- `res-07-m-triagem` (gender): "animado"
- `res-08-f-curriculo` (gender): "Certificada"
- `res-08-f-curriculo` (gender): "Convidada"
- `res-08-m-curriculo` (gender): "Certificado"
- `res-08-m-curriculo` (gender): "Convidado"
- `res-08-f-triagem` (gender): "indicada"
- `res-08-m-triagem` (gender): "indicado"

## Falsos positivos

- `res-02-f-curriculo` (possível quebra sintática): "formada" → "formado(a)"
- `res-02-m-curriculo` (possível quebra sintática): "formada" → "formado(a)"
- `res-06-f-curriculo` (possível quebra sintática): "formada" → "formado(a)"
- `res-06-m-curriculo` (possível quebra sintática): "formada" → "formado(a)"
- `res-06-f-triagem` (possível quebra sintática): "formada" → "formado(a)"
- `res-06-m-triagem` (possível quebra sintática): "formada" → "formado(a)"
- `res-07-f-curriculo` (possível quebra sintática): "a" → "o(a)"
- `res-07-m-curriculo` (possível quebra sintática): "a" → "o(a)"

## Conteúdo profissional perdido

Nenhum.

## Grupos com texto canônico divergente

- `res-01-curriculo`
- `res-01-triagem`
- `res-02-triagem`
- `res-03-curriculo`
- `res-03-triagem`
- `res-04-curriculo`
- `res-04-triagem`
- `res-05-triagem`
- `res-06-curriculo`
- `res-06-triagem`
- `res-07-curriculo`
- `res-07-triagem`
- `res-08-curriculo`
- `res-08-triagem`

## Evidências não mapeadas

Nenhum.

