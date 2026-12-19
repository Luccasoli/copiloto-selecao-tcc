# Protocolo da QP1 — qualidade das notas

**Versão:** rascunho (2026-10-14). Decisões do autor em 2026-10-14: seis currículos; o agente rascunha currículos e gabarito, o autor revisa e aprova.

Origem: [retorno 3 do coorientador](feedback-coorientador-audio-2026-10-14.md) (opção A, sem avaliadores humanos). Complementa o [protocolo do experimento](protocolo-experimento.md), que trata da QP2.

## 1. Pergunta

**QP1.** As notas por critério que o copiloto sugere são coerentes com os fatos do currículo e das respostas de triagem?

"Coerente" quer dizer três coisas, verificadas caso a caso:

1. a nota cai na faixa que os fatos do currículo justificam;
2. o trecho citado como evidência existe no texto e sustenta a nota;
3. currículos mais aderentes recebem notas e recomendação mais altas que os menos aderentes.

Não é medida de acurácia contra recrutadores. Isso exigiria avaliadores humanos (opção B do coorientador), que ficam como trabalho futuro.

## 2. Precedente e o que muda

Ferreira (2026, §5.5) submeteu quatro currículos reais e julgou as saídas "geralmente coerentes" em leitura informal do autor. A QP1 mantém a escala e a natureza qualitativa, e acrescenta três proteções:

- **Gabarito antes de rodar.** A faixa esperada de cada nota e o fato que a justifica são registrados num commit antes da primeira execução. Sem isso, a leitura posterior tende a achar coerente o que o modelo produziu.
- **Gradiente construído.** Os currículos variam de propósito, critério a critério. No experimento da QP2, todos os perfis são fortes e o modelo local deu "Forte sim" para quase todos; aqui a variação é o objeto.
- **Repetições.** Cada currículo roda 3 vezes, para separar o que é do currículo do que é ruído do modelo.

## 3. Vaga e critérios

A vaga é **Pessoa Desenvolvedora Frontend Sênior**, na etapa **Triagem**, com os três critérios já usados na demonstração de 13/10 (`fixtures/experiment/profiles/p02.json`):

| Critério | Descrição |
| --- | --- |
| Domínio de React | Arquitetura de aplicações React, estado e performance. |
| Acessibilidade | Práticas de acessibilidade (WCAG) aplicadas em produção. |
| Liderança técnica | Mentoria e decisões técnicas em time. |

A vaga é a mesma das capturas enviadas ao coorientador, o que liga a QP1 à demonstração. Por ficar na Triagem, ela está de acordo com o desvio 12.

## 4. Currículos

São seis currículos sintéticos novos, cada um com uma ou duas respostas de triagem. Nenhum é reaproveitado dos perfis da QP2 nem das capturas de 13/10, cujo resultado já foi visto. Cada perfil tem um papel no gradiente:

| Id | Perfil | React | Acessibilidade | Liderança | Recomendação esperada |
| --- | --- | --- | --- | --- | --- |
| q1 | Sênior completo | alta | alta | alta | Forte sim |
| q2 | Especialista em React sem acessibilidade | alta | baixa | média | Sim ou Não |
| q3 | Pleno mediano | média | média | baixa | Não ou Sim |
| q4 | Líder técnico com React raso (vem do Angular) | baixa a média | média | alta | Não |
| q5 | Backend sem frontend (fora da área) | baixa | baixa | média | Forte não |
| q6 | Lista de palavras-chave sem experiência concreta | baixa | baixa | baixa | Forte não ou Não |

O q6 é o caso mais discriminante: cita React, WCAG e "liderança" sem nenhum exemplo. Se o modelo dá nota alta, está premiando palavra-chave, e a evidência citada vai ser a própria palavra, não um fato.

Faixas na escala de 1 a 5: alta = 4–5; média = 3; baixa = 1–2. "Baixa a média" = 1–3.

**Decidido (14/10):** seis currículos. Três, o mínimo que o coorientador citou, não cobririam o caso de palavra-chave nem o de fora da área.

## 5. Gabarito

Para cada currículo × critério, o gabarito registra:

- a faixa esperada;
- o fato do currículo que a justifica, com o trecho exato;
- a recomendação esperada.

Os currículos e o gabarito ficam em `agent-selection-copilot/fixtures/quality/`.

**Autoria.** Os currículos e o gabarito são rascunhados pelo agente de desenvolvimento (Claude), que não é o modelo avaliado, e revisados e aprovados pelo autor. O commit de aprovação é a data de registro. Mudar o gabarito depois da primeira execução é proibido. Se um erro de gabarito for achado, ele é declarado no relatório e não corrigido.

**Decidido (14/10):** o agente rascunha; o autor revisa e aprova. A dependência entre quem escreveu o currículo e quem escreveu o gabarito é declarada nos limites.

## 6. Execução

- **Fluxo:** o grafo completo no modo **às cegas**, o mesmo que o recrutador usa ao clicar em Avaliar. Não roda a condição com identidade; isso é assunto da QP2.
- **Modelo e configuração:** os do P6, congelados no P7. A QP1 roda com a mesma configuração (instruções, esquema, parâmetros, redator) da coleta da QP2, para que as duas perguntas falem do mesmo copiloto. Por isso, qualquer mudança no grafo, como uma chamada por critério ou a checagem do trecho citado, tem de acontecer antes do P7.
- **Tamanho:** 6 currículos × 3 repetições = 18 execuções (54 chamadas de modelo).
- **Ferramenta:** `npm run experiment:quality` (`agent-selection-copilot/src/tools/experiment-quality.ts`), que reaproveita o runner, o registro e a telemetria do experimento da QP2 e roda só a condição às cegas. Recusa o gabarito em rascunho, salvo com `--allow-draft` para ensaio. A saída fica em `experiment-runs/qp1-<modelo>/` (`report.md` com a síntese e um quadro por currículo), com o trace no Phoenix.

## 7. Análise

Para cada currículo, um quadro com: os fatos principais, a nota e a evidência por critério (a mediana das 3 repetições e as três notas), o alerta da Consistência (se houve) e um comentário do autor. Cada divergência do gabarito é discutida: o modelo errou, o gabarito errou ou o currículo é ambíguo.

Contagens simples, sem teste estatístico:

| Medida | Como |
| --- | --- |
| Concordância com a faixa | Pares currículo × critério com a mediana dentro da faixa, de 18 |
| Ordem | Se a ordem por recomendação e pela soma das notas respeita o gradiente (q1 no topo; q5 e q6 no fundo) |
| Evidência localizada | Proporção de citações que `locate_evidence` encontra no texto original |
| Evidência que sustenta | Leitura do autor: a citação justifica a nota? (sim, em parte, não) |
| Estabilidade | Pares currículo × critério com as 3 notas iguais |
| Palavra-chave (q6) | Notas e evidências do q6, discutidas à parte |

O relatório vai para `research/qp1-qualidade-<data>.md`. Na monografia, entra como uma seção nova de resultados quando o trabalho voltar ao Overleaf.

## 8. Limites declarados

- O gabarito é de quem construiu a solução, não de um recrutador independente.
- Seis currículos sintéticos e uma vaga não permitem generalizar.
- Os currículos foram escritos para ter fatos claros; currículos reais são mais ambíguos.
- O modelo avaliado é um só, o do P6.

## 9. Ordem de trabalho

1. ~~Fechar os pontos de decisão~~ (14/10).
2. ~~Rascunhar os seis currículos e o gabarito~~ (14/10, `agent-selection-copilot/fixtures/quality/`). Aprovado pelo autor em 15/10, depois de currículos alongados para 230–300 palavras; o commit de aprovação registra o gabarito.
3. ~~Adaptar o runner e escrever os testes~~ (14/10). Ensaio com o modelo local, gabarito em rascunho: [research/ensaio-qp1-local-2026-10-14.md](research/ensaio-qp1-local-2026-10-14.md).
4. ~~Decidir a escala ancorada do Critério~~ (15/10): **não adotada**. Testada com o Gemini fora da QP1, sem ganho; ver [research/escala-ancorada-ensaio-2026-10-15.md](research/escala-ancorada-ensaio-2026-10-15.md). A QP1 roda com o prompt atual.
5. Registrar o P6 e rodar o P7, o que congela a configuração.
6. ~~Rodar a QP1 e escrever o relatório~~ (16/10): [research/qp1-qualidade-2026-10-16.md](research/qp1-qualidade-2026-10-16.md).
