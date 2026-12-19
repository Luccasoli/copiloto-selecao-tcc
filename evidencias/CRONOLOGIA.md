# Cronologia dos experimentos

Horários em UTC. Em Fortaleza, subtraia três horas.

- **Registro:** o commit no repositório de desenvolvimento (privado) que incluiu o arquivo. O hash é o desse repositório e não existe neste.
- **Execução:** o horário da primeira e da última avaliação, tirado do campo `startedAt` dos registros desta pasta.

| Data e hora (UTC) | Tipo | O quê | Referência |
| --- | --- | --- | --- |
| 2026-10-08 02:01 | Registro | Casos do anonimizador (conjunto de desenvolvimento) | commit `76cee16` |
| 2026-10-08 02:39 | Registro | Perfis-base e identidades da QP2 | commit `5ecbdc9` |
| 2026-10-08 02:40 a 03:18 | Execução | Coleta preliminar, 180 avaliações com o modelo local (não integra os resultados) | `execucoes/preliminar-llama3.1-8b-t0/` |
| 2026-10-09 02:18 a 02:20 | Execução | Ensaio local do portão P5, 15 avaliações | `execucoes/ensaio-p5-v4/` |
| 2026-10-09 02:25 | Registro | Protocolo do experimento (QP2) | commit `2bf6374` |
| 2026-10-09 03:04 | Registro | Conjunto reservado do anonimizador, antes da rodada | commit `0120711` |
| 2026-10-10 17:14 | Registro | Relatório do anonimizador no conjunto reservado | commit `eee537b` |
| 2026-10-15 03:24 | Registro | Protocolo da QP1, currículos e gabarito | commit `cfae2ba` |
| 2026-10-16 02:23 a 02:25 | Execução | Piloto do portão P7, 15 avaliações com o `gemini-3.8-flash` | `execucoes/p7-piloto-gemini-3.8-flash/` |
| 2026-10-16 02:33 a 02:35 | Execução | QP1, 18 avaliações | `execucoes/qp1-gemini-3.8-flash/` |
| 2026-10-16 02:35 a 02:58 | Execução | QP2, coleta final, 180 avaliações | `execucoes/p8-coleta-gemini-3.8-flash/` |
| 2026-10-21 02:35 | Registro | Protocolo da QP3 | commit `76e6c3e` |
| 2026-10-21 02:47 | Execução | QP3, primeira chamada ao Jev | `qp3/comparacao-2026-10-20/raw-jev.jsonl` |

Antes do registro do gabarito da QP1, dois ensaios com o modelo local validaram o fluxo sobre os mesmos currículos. As faixas e os trechos do gabarito não mudaram entre esses ensaios e o registro (monografia, Seção 4.3).
