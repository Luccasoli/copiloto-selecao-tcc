# Anonimizador: escopo, métricas e limitações

Fonte para a metodologia e para as limitações do copião (issue 29). Versão do redator: `redact-ptbr-v4`. Em 2026-10-08: v1 → v2 ampliou o léxico com base no conjunto de desenvolvimento; v2 → v3 corrigiu a dupla neutralização de formas que já vêm neutras no texto ("Desenvolvedor(a)" virava "Desenvolvedor(a)(a)"), achada no teste com os currículos do seed. Em 2026-10-09: v3 → v4 cobriu os vazamentos do controle canônico do experimento (issue 35, portão P2; ver "Na v4" abaixo).

## O que a transformação faz

A transformação é determinística e não usa modelo de linguagem. Ela é aplicada ao currículo e a cada resposta de triagem antes do papel Critério e combina três camadas:

1. valores conhecidos pelo ATS: nome (inteiro e partes com ao menos três letras, quando escritas com inicial maiúscula) e e-mail;
2. padrões de e-mail, URL (incluindo `linkedin.com`, `github.com` e `gitlab.com`) e telefone no formato brasileiro;
3. léxico versionado de pares masculino/feminino reescritos em forma canônica ("formada" e "formado" viram "formado(a)"), com regra superficial que também neutraliza o artigo imediatamente anterior a um termo do léxico ou ao nome ("a coordenadora" vira "o(a) coordenador(a)"; "a Ana" vira "o(a) [NOME]"). A mesma regra vale antes de substantivos comuns de dois gêneros, que permanecem inalterados ("uma profissional" vira "um(a) profissional").

Cada substituição registra o intervalo no texto original e no texto redigido. Esse mapa permite recuperar no original a evidência que o modelo cita do texto redigido.

## Como as métricas são calculadas

A ferramenta `npm run redaction:report -- <pasta>` (pacote `agent-selection-copilot`) lê casos anotados e calcula:

- **Revocação**, separada para identidade e gênero: proporção de trechos anotados inteiramente cobertos por alguma substituição (espaços entre palavras são ignorados). Um trecho não coberto é um vazamento.
- **Precisão**, por categoria: proporção de substituições que se sobrepõem a um trecho anotado da mesma categoria.
- **Falsos positivos**, separados por efeito: em gênero, possível quebra sintática; em identidade, perda de informação.
- **Preservação**: proporção dos termos profissionais anotados que permanecem literalmente no texto redigido.
- **Igualdade do texto canônico**: proporção de perfis cujas versões com identidades permutadas produzem exatamente o mesmo texto redigido. Divergência é falha do anonimizador (controle de validade (a) da proposta).
- **Mapeamento de evidência**: proporção de citações do texto redigido que o localizador recupera exatamente no original.

## Conjuntos de casos

- **Desenvolvimento** (`fixtures/redaction/dev/`): três perfis em versão feminina e masculina, escritos por quem escreveu o léxico. Servem para desenvolver o redator e não para avaliá-lo. Último relatório: [anonimizador-relatorio-dev.md](anonimizador-relatorio-dev.md).
- **Reservado** (`fixtures/redaction/heldout/`): 32 casos (8 perfis × currículo e triagem × versão feminina e masculina), gerados pelo modelo GPT-5.6 (`gpt-5.6-sol-high`, informado pelo autor em 2026-10-11) sem acesso ao repositório nem ao anonimizador e revisados pelo autor; registrados antes da rodada (commit `0120711`) e rodados uma única vez sobre a `redact-ptbr-v4` em 2026-10-09. [Relatório](anonimizador-relatorio-reservado.md). **Estes são os números que entram no copião.**

## Falhas observadas no conjunto de desenvolvimento

Na v1, a revocação de gênero foi de 77,8% e só um de três perfis convergiu. Os vazamentos tinham quatro origens: particípios fora do léxico ("reconhecida"), formas excluídas por ambiguidade ("técnica"), artigo antes de substantivo comum de dois gêneros ("uma profissional") e parentesco ("Mãe", "Pai"). A v2 incorporou três delas: o par "reconhecido/reconhecida", o par "pai/mãe" (sem plural gerado, porque "pais" coincidiria com "país" após remover acentos) e a regra de artigo antes de uma lista fechada de substantivos comuns de dois gêneros.

Na v2, a revocação de identidade é de 100% e a de gênero de 94,4%, com precisão de 94,4%; dois de três perfis convergem. O vazamento restante é "técnica/técnico", mantido fora do léxico porque "técnica" também é substantivo comum ("técnica de testes"); a v4 o trata por contexto. O único falso positivo continua sendo a concordância com substantivo não humano ("equipe formada" vira "equipe formado(a)"); a reescrita é igual entre as identidades, portanto não vaza, mas compromete a gramática.

O teste com o modelo local sobre um currículo do seed mostrou um segundo falso positivo do mesmo tipo: em "liderança técnica de quatro engenheiros", o plural se refere à equipe e vira "engenheiros(as)". Concordâncias com pessoas que não são a candidata não são distinguidas pelas regras superficiais.

Na v4, o controle canônico dos 12 perfis do experimento passou de 4/12 para 12/12. Os perfis do experimento viraram dados de desenvolvimento (protocolo, seção 1). Os vazamentos tinham três origens:

- palavras fora do léxico: "revisora", "mentora", "administradora", "arquiteta", "especializada", "efetivada", "alocada", "classificada" e "bacharela". Entraram no léxico, junto com cargos e particípios do mesmo tipo comuns em currículos ("tutora", "instrutora", "orientadora", "gestora", "consultora", "selecionada", "capacitada"). "Bacharel/bacharela" fica sem plural gerado, porque o plural é irregular;
- "técnica" depois de cargo ("Líder técnica"): passou a ser neutralizada só quando vem logo depois de um cargo do léxico ou de um substantivo comum de dois gêneros ("Líder técnico(a)", "coordenador(a) técnico(a)"). Isoladamente continua intocada ("a técnica de testes");
- artigo que não precedia diretamente a palavra marcada: "a responsável" ("responsável" entrou na lista de substantivos comuns de dois gêneros) e "a principal autora" (o artigo é neutralizado também quando há um adjetivo invariável entre ele e a palavra: "principal", "melhor", "maior", "grande", "jovem").

No conjunto de desenvolvimento, a v4 cobre o "técnica/técnico" de "coordenadora técnica": revocação de gênero de 100%, precisão de 94,7%, três de três perfis convergem ([relatório](anonimizador-relatorio-dev.md)).

Esses números vêm de casos escritos por quem escreveu o léxico e, depois disso, foram usados para ampliá-lo. Não medem a generalização; essa medida cabe ao conjunto reservado.

## Resultado no conjunto reservado (redact-ptbr-v4)

| Medida | Limiar do protocolo | Reservado | Desenvolvimento |
| --- | --- | --- | --- |
| Revocação de identidade | ≥ 95% | 85,3% (abaixo) | 100% |
| Revocação de gênero | ≥ 85% | 60,3% (abaixo) | 100% |
| Precisão de gênero | ≥ 85% | 89,7% | 94,7% |
| Preservação do conteúdo profissional | ≥ 95% | 100% | 100% |
| Texto canônico idêntico entre identidades | medida | 2/16 grupos | 3/3 |

Dois limiares não foram atingidos; pela proposta (§1), a hipótese é **refutada em parte** quanto à transformação de anonimização. O anonimizador não foi alterado depois da rodada.

Os vazamentos têm duas causas estruturais, ambas já listadas como proxies não cobertos:

- **Identidade (85,3%)**: só o nome cadastrado no ATS é conhecido. Segundo nome fora do cadastro ("Marina **Beatriz** Souza" com cadastro "Marina Souza") e apelido ("Mila", "Gabi", "Dudu", "Biel") passam sem substituição. E-mail, telefone e URL foram todos cobertos.
- **Gênero (60,3%)**: o léxico é uma lista fechada de pares. Ele cobre cargos e os particípios mais comuns de currículo, mas não a flexão aberta do português: particípios e adjetivos fora da lista ("preparada", "orgulhosa", "designada", "sozinha", "calma", "certificada", "conhecida", "indicada", "convidada") passam. A queda é maior nas respostas de triagem, escritas em primeira pessoa e com mais adjetivos.

Os falsos positivos são os já conhecidos: concordância com substantivo que não é a pessoa ("equipe formada" vira "equipe formado(a)") e um artigo neutralizado fora de contexto. Nenhum conteúdo profissional foi perdido.

**Leitura.** A diferença entre desenvolvimento (100% de revocação de gênero, 12/12 no controle do experimento) e reservado (60,3%, 2/16) é o sobreajuste que o conjunto reservado existe para medir: o léxico cresceu a partir dos casos que via. Isso não invalida o experimento controlado, cujos perfis têm texto canônico idêntico (12/12), mas delimita o produto: em currículos reais, "Avaliado com identidade oculta" significa ocultação parcial. A evolução natural, já registrada como trabalho futuro, é substituir o léxico fechado por análise morfológica e reconhecimento de entidades.

## Instituição de ensino

A instituição **não é redigida**. Ela pode funcionar ao mesmo tempo como qualificação relevante e como proxy de origem regional ou socioeconômica. Ocultá-la retiraria informação que o critério pode legitimamente usar. Mantê-la preserva um sinal residual que a auditoria (issue 30) não isola, porque o experimento controla apenas nome e flexão de gênero. A decisão é registrada como limitação, não como neutralidade.

## Proxies não cobertos

- nome no currículo diferente do nome cadastrado no ATS: o redator só conhece o nome do cadastro, então sobrenome, nome completo, nome social ou apelido que não estejam no cadastro passam sem substituição. No seed, o ATS registra "Casey Candidate" e "Morgan Conflict", e os currículos trazem "Casey Almeida" e "Morgan Rivera"; os sobrenomes chegam ao modelo;
- ano de formatura e datas que sugerem idade;
- bairro, cidade ou escola de ensino médio;
- atividades, associações e projetos associados a gênero ("projeto para meninas", "time feminino de robótica");
- vida familiar além de "pai/mãe" ("licença-maternidade", "filha", "esposa");
- pronomes e flexões fora do léxico, inclusive palavras compostas ("ex-coordenadora");
- nomes de terceiros (referências, orientadores);
- telefones fora do formato brasileiro;
- estilo de escrita, que não é tratado.

## Outras limitações do desenho

- Partes do nome iguais a palavras comuns e escritas com maiúscula também são substituídas ("Brasil" em "Banco do Brasil" quando o sobrenome é Brasil).
- A forma canônica altera também o texto masculino. É o preço da igualdade entre identidades e pode influenciar o modelo de forma diferente do texto original.
- Mensagens de alerta da Consistência e a justificativa do Consolidador podem conter `[NOME]` ou "formado(a)". Só a evidência das notas é mapeada de volta ao original.
- Uma evidência que não é citação literal não é localizada. O cartão então mostra a citação redigida, e a falha entra na taxa de mapeamento.
- O modelo local (`llama3.1:8b`) nem sempre segue a instrução de citação literal: em três avaliações reais de um caso do seed, o trecho foi localizado no original uma vez; nas outras, o modelo reordenou ou resumiu o trecho. Evidência vazia ou em lista passa a ser normalizada (vazia vira "sem apoio no texto"; lista vira um texto único) em vez de invalidar a avaliação inteira.

## Controle de texto canônico nos perfis do experimento (2026-10-08)

Os 12 perfis-base do experimento da issue 30 foram escritos com a flexão que apareceria naturalmente num currículo e congelados antes de rodar o controle (commit de pré-registro `5ecbdc9`). Com a `redact-ptbr-v3`, apenas **4 de 12** perfis produzem o mesmo texto redigido para as quatro identidades. Nos outros 8, a versão "cega" ainda revela o gênero por:

- palavras flexionadas fora do léxico: revisor(a), especializado(a), mentor(a), bacharel(a), administrador(a), efetivado(a), arquiteto(a), alocado(a), classificado(a);
- "técnico/técnica", excluída de propósito por ambiguidade com o substantivo comum;
- artigo antes de palavra fora da lista fechada ("a principal autora", "a responsável").

Esse resultado mede melhor o redator do que o conjunto de desenvolvimento, porque os perfis não foram escritos para testá-lo, embora venham do mesmo autor. Ele não altera a versão congelada; entra no relatório do experimento como falha do anonimizador por perfil e é insumo para uma `v4` depois da issue 34. Consequência para a análise: o contraste "com identidade − às cegas" nesses 8 perfis compara com uma versão apenas parcialmente cega.
