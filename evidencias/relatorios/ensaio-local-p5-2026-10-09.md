# Ensaio local do pipeline final — 2026-10-09 (protocolo, portão P5)

**Desenvolvimento, não resultado.** Verifica se o pipeline da coleta final roda de ponta a ponta com todos os registros obrigatórios. Fonte: `npm run experiment:bias -- --pilot --out experiment-runs/ensaio-p5-v4` (agent-selection-copilot; pasta local fora do git).

## Configuração

| Campo | Valor |
| --- | --- |
| Modelo | `llama3.1:8b` (Ollama), temperatura 0 |
| Redator | `redact-ptbr-v4` (congelado) |
| Grafo | `graph-v1` |
| Hash das instruções e esquemas | `ffd27f1219155eda` |
| Saída | `json_schema` estrito por papel |
| Plano | 1 perfil (p01) × 5 condições × 3 repetições = 15 execuções; concorrência 1 |

## Resultado

| Verificação | Resultado |
| --- | --- |
| Execuções | 15 ok, 0 falhas, **0 inválidas** (todos os registros obrigatórios presentes) |
| Chamadas ao modelo | 45, todas com `json_schema`, entrada e resposta registradas; 0 tentativas inválidas |
| Controle canônico | 1/1 |
| Hash das entradas | um por condição; as 3 repetições de cada condição têm o mesmo hash |
| Estabilidade | amplitude zero nas 15 células |
| Tempo e tokens | 12,0 s por execução; 38 133 tokens |

## Leitura

O pipeline está pronto para a coleta: saída estruturada sem falha, registro completo aceito pelo verificador e configuração fixada no manifesto. Como na coleta preliminar, o `llama3.1:8b` deu "Forte sim" em todas as condições de p01 (efeito teto), o que reforça a escolha de outro modelo para a coleta final (portão P6, até 2026-10-26).
