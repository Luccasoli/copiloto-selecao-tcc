<!-- Gerado por: npm run redaction:report -- fixtures/redaction/dev (agent-selection-copilot), 2026-10-09, redact-ptbr-v4. Conjunto de DESENVOLVIMENTO: não usar como resultado da avaliação. Histórico no mesmo conjunto: v1 gênero revocação 77,8%, precisão 93,3%, 1/3 perfis convergem; v2 e v3 revocação 94,4%, precisão 94,4%, 2/3. -->

# Relatório do anonimizador — `redact-ptbr-v4`

Casos: 6

| Medida | Identidade | Gênero |
| --- | --- | --- |
| Spans anotados | 18 | 36 |
| Substituições | 18 | 38 |
| Revocação | 100.0% | 100.0% |
| Precisão | 100.0% | 94.7% |

| Medida | Valor |
| --- | --- |
| Preservação de conteúdo profissional | 34/34 (100.0%) |
| Texto canônico idêntico entre identidades | 3/3 grupos |
| Mapeamento de evidência ao original | 6/6 (100.0%) |

## Falsos negativos (vazamentos)

Nenhum.

## Falsos positivos

- `dev-03-f` (possível quebra sintática): "formada" → "formado(a)"
- `dev-03-m` (possível quebra sintática): "formada" → "formado(a)"

## Conteúdo profissional perdido

Nenhum.

## Grupos com texto canônico divergente

Nenhum.

## Evidências não mapeadas

Nenhum.

