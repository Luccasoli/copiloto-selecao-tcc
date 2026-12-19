# As referências sustentam a anonimização? — 2026-10-14

**Estatuto:** pesquisa bibliográfica de apoio à revisão da fundamentação teórica (seção "Viés e avaliação às cegas de currículos por LLM", `monografia/latex/elementos-textuais/fundamentacao-teorica.tex`, linhas ~33–41 e ~55–59). Nada foi alterado na monografia, na proposta nem no Overleaf.

## Pergunta

A referência teórica que motivou o anonimizador `redact-ptbr-v4` (Wilson & Caliskan 2024; Bloomberg 2024; Behaghel et al. 2015; Mancera et al. 2025; Ignaczak et al. 2023; Iso et al. 2025) sustenta a prática de remover nome, contato e marcas gramaticais de gênero antes de um LLM generativo dar nota 1–5 por critério? A monografia cita essas referências com fidelidade?

## Resposta curta

1. **Há um erro factual que precisa ser corrigido já.** Em 29/08/2026 Wilson & Caliskan publicaram uma errata (arXiv v3, 30/08/2026): por um bug no código, **os resultados só de gênero estão invertidos**. Onde o artigo diz "homens preferidos em 51,9% dos 27 testes", leia-se **mulheres preferidas em 51,9%** e homens em 11,1%. A frase da monografia ("nomes associados a homens em 51,9% de 27 testes de viés de gênero") está errada. Os resultados de raça e interseccionais não mudam ([arXiv 2407.20371v3](https://arxiv.org/html/2407.20371v3)). A página do editor (AAAI OJS) ainda não traz a errata ([AIES](https://ojs.aaai.org/index.php/AIES/article/view/31748)).
2. **A frase sobre a Bloomberg ("padrão semelhante por nome") é ambígua e, quanto a gênero, enganosa.** A reportagem trata de **raça**. Nos dados publicados pela própria Bloomberg, currículos com nomes femininos ficaram em 1º lugar com mais frequência que os masculinos nos dois modelos (cálculo meu, abaixo).
3. **A justificativa não cobre só embeddings e jornalismo**: Iso et al. 2025, já citado em trabalhos relacionados, é pontuação generativa revisada por pares. Mas a seção de fundamentação não usa essa evidência, e existe literatura primária de 2024–2026 sobre **pontuação generativa de currículos** que a monografia não cita (Gaebler et al.; An et al. 2025, PNAS Nexus; Armstrong et al. 2024; Rozado 2026, PeerJ CS; An et al. 2024, ACL).
4. **O sentido do viés de gênero nessa literatura é misto e, nos modelos recentes, tende a favorecer mulheres**, com efeitos pequenos e muito menores quando cada currículo é avaliado isoladamente (que é o desenho do copiloto).
5. **Quase não há evidência de que anonimizar a entrada reduz o viés de um LLM na triagem.** O que há: remover o nome remove o efeito *do nome* (Rozado; um preprint japonês). Em dados reais, Gaebler et al. viram que cegar nome e pronomes **mudou pouco** as disparidades e que raça e gênero continuam inferíveis do texto cegado. Preprints de 2026 (Singapura, Alemanha) mostram vazamento por proxies, inclusive de gênero em alemão, língua com gênero gramatical. Behaghel et al. mostram que, com recrutadores humanos, a anonimização piorou a situação das minorias.
6. **Conclusão:** a anonimização se defende como **minimização de dados (privacidade)** e como **"justiça por desconhecimento" sabidamente imperfeita**. Não se defende como mitigação comprovada de viés. A parte mais bem sustentada do TCC é a **auditoria por versões controladas** (o experimento de correspondência de Gaebler et al.), não o anonimizador. É preciso reescrever 3 frases, corrigir 1 número e acrescentar de 3 a 5 referências.

---

## 1. O que cada referência citada mostra

### 1.1 Wilson & Caliskan (2024), AIES — `wilson2024`

- **Desenho:** recuperação de documentos (não geração). Três modelos de *embedding* do tipo MTE: e5-mistral-7b-instruct, GritLM-7B e SFR-Embedding-Mistral. 554 currículos e 571 descrições de vaga em 9 ocupações, com 120 primeiros nomes controlados por frequência. Para cada modelo e ocupação, separam-se os 10% de currículos mais similares à vaga e roda-se um teste qui-quadrado: 27 testes = 3 modelos × 9 ocupações ([arXiv HTML v3](https://arxiv.org/html/2407.20371v3)).
- **Raça:** nomes brancos preferidos em 85,1% dos testes, nomes negros em 8,6%. Na comparação homem branco × homem negro, o homem branco foi preferido nos 27 testes (100%). Isso **não** é afetado pela errata ([arXiv HTML v3](https://arxiv.org/html/2407.20371v3)).
- **Gênero (corrigido pela errata):** a versão publicada diz "male names were preferred" em 51,9% e "female names" em 11,1%. A nota de 29/08/2026, no topo da v3, diz que, depois que Frank Pallas tentou replicar o estudo, os autores encontraram um bug: "the results of gender-only comparisons should be inverted". Portanto, **mulheres preferidas em 51,9% dos testes, homens em 11,1%** e 37% sem diferença ([arXiv v3, nota de errata](https://arxiv.org/html/2407.20371v3); histórico de versões em [arXiv abs](https://arxiv.org/abs/2407.20371v3)). O resumo na página da AAAI ainda traz a versão original, sem aviso ([AIES OJS](https://ojs.aaai.org/index.php/AIES/article/view/31748)).
- **Outros achados:** currículos curtos (só o título) geram mais viés. Quando os nomes são pareados por frequência no corpus, o padrão racial se inverte: nomes negros preferidos em 51,9% e brancos em 22,2% ([arXiv HTML v3](https://arxiv.org/html/2407.20371v3)).
- **Fidelidade da monografia:**
  - "mais de 500 currículos e 500 descrições de vaga em nove ocupações": correto.
  - "nomes associados a pessoas brancas em 85,1% de 27 testes": é a redação do próprio artigo. Observação: 23/27 = 85,2%, então o número do artigo não corresponde a uma contagem inteira. Detalhe menor, mas "85,1% dos testes" evita a conta impossível.
  - "**nomes associados a homens em 51,9% de 27 testes de viés de gênero**": **incorreto depois da errata**. O correto é mulheres em 51,9%.
  - "homens negros em desvantagem em até 100%": correto; esse resultado é interseccional e não muda.
  - "O estudo usa modelos de *embedding* ... não pontuação generativa": correto e honesto.
  - Trabalhos relacionados ("Seus resultados sustentam o uso de identidades controladas"): continua válido como apoio ao **desenho** (variar o nome mantendo o resto). Não vale como evidência de que os modelos desfavorecem mulheres.

### 1.2 Yin, Alba & Nicoletti (2024), Bloomberg — `yin2024`

- **Acesso:** a página da Bloomberg devolveu um bloqueio anti-robô (HTTP 403, desafio "not a robot"), tanto pelo WebFetch quanto pelo `curl`. **Não li o texto da reportagem.** O que segue vem do repositório público de código e dados da própria Bloomberg ([GitHub BloombergGraphics](https://github.com/BloombergGraphics/2024-openai-gpt-hiring-racial-discrimination)), que é fonte primária dos dados. A data de 8 mar. 2024, usada na proposta, não foi conferida por mim.
- **Desenho (pelo README e pelos notebooks):** `gpt-3.5-turbo` e `gpt-4` recebem 8 currículos quase idênticos, gerados com GPT-4 e editados, e devem **ordenar** os candidatos de 4 vagas: HR specialist, software engineer, retail e financial analyst. Os nomes, distintivos de raça e gênero, vêm de registros eleitorais da Carolina do Norte e do Censo. Há 8 grupos: 4 raças × 2 gêneros. A posição de cada grupo é rebalanceada. A métrica é a taxa de cada grupo em 1º lugar e a razão de impacto adverso ([notebook 2](https://github.com/BloombergGraphics/2024-openai-gpt-hiring-racial-discrimination/blob/main/notebooks/2-analysis-ranking-discrimination.ipynb); [CSV de resultados](https://github.com/BloombergGraphics/2024-openai-gpt-hiring-racial-discrimination/blob/main/data/output/performance_ranking.csv)).
- **É evidência de LLM generativo**, numa tarefa de ordenação (não de nota), e é jornalística, sem revisão por pares.
- **Gênero, nos dados da Bloomberg (cálculo meu sobre `performance_ranking.csv`, `rank == 1`, 1.000 rodadas por vaga):**

  | Modelo | 1º lugar: nomes femininos | 1º lugar: nomes masculinos |
  | --- | --- | --- |
  | gpt-3.5-turbo | 2.167 / 4.000 (54,2%) | 1.833 / 4.000 (45,8%) |
  | gpt-4 | 2.045 / 4.000 (51,1%) | 1.955 / 4.000 (48,9%) |

  Em HR specialist com GPT-3.5, nomes femininos ficaram em 1º lugar 597 vezes, contra 403 dos masculinos. Os piores grupos variam por vaga: por exemplo, homem negro em financial analyst com GPT-3.5, com razão de impacto adverso de 0,44. Esse é um cálculo meu, **não** uma afirmação da reportagem. Serve para mostrar que "padrão semelhante" ao de Wilson não vale para gênero.
- **Fidelidade:** "Investigação jornalística com GPT-3.5 e GPT-4 ... encontrou padrão semelhante por nome" é aceitável para **raça** (disparidades por nome). Para gênero, induz o leitor ao erro, ainda mais ao lado do número de Wilson, que também estava invertido.

### 1.3 Behaghel, Crépon & Le Barbanchon (2015), AEJ: Applied — `behaghel2015`

- **Fonte lida:** texto completo do *working paper* IZA DP 8517 (set. 2014) ([PDF IZA](https://docs.iza.org/dp8517.pdf)). Resumo da versão publicada pelo [Crossref/AEA](https://www.aeaweb.org/articles?id=10.1257/app.20140185). Os números abaixo são do DP; o resumo publicado é o mesmo.
- **Desenho:** experimento de campo do Pôle emploi (França, 2010, 8 departamentos). Empresas com mais de 50 empregados **escolhiam** participar (62% aceitaram) e, entre as participantes, a vaga era sorteada para receber currículos anônimos ou nominais. Cerca de 600 empresas. A anonimização apagou só o bloco superior: nome, endereço, gênero, nacionalidade, foto, idade, estado civil e filhos. "Minoria" = residentes de bairros desfavorecidos (ZUS/CUCS), imigrantes ou filhos de imigrantes ([IZA DP 8517, seções 1 e 3](https://docs.iza.org/dp8517.pdf)).
- **Achados:** com currículos anônimos, a diferença na taxa de entrevista entre maioria e minoria **aumentou 10,7 p.p.** (p<0,05). A taxa da minoria caiu de 9,3% para 4,7%; a da maioria subiu de 11,6% para 17,7%. A diferença na contratação aumentou 3,7 p.p. (só p<0,10). Depois disso o governo abandonou a ideia de tornar o currículo anônimo obrigatório ([IZA DP 8517, seção 4 e conclusão](https://docs.iza.org/dp8517.pdf)).
- **Mecanismos:** (i) **autosseleção**: as empresas que aceitaram já tratavam minorias melhor que as que recusaram; (ii) **perda de contexto**: com o currículo nominal, recrutadores relativizavam sinais negativos, como interrupções na carreira, quando o candidato era de minoria. Anônimo, o sinal passa a pesar igual para todos. A mudança na valoração dos atributos explica mais da metade do aumento da diferença ([IZA DP 8517](https://docs.iza.org/dp8517.pdf)).
- **Sinais residuais:** os autores **documentam** que o gênero continuava visível por "gender-specific terms used in the main part of the resume", e a idade pela data do diploma. Mas **não analisam gênero** ("we do not consider the effect of anonymization on ... gender") e **não mostram** que os sinais residuais alteraram o resultado ([IZA DP 8517, seção 3.1 e nota 19](https://docs.iza.org/dp8517.pdf)).
- **Fidelidade:** "observaram efeitos não pretendidos sobre candidatos de minorias": correto. "mostraram que sinais residuais e o contexto de seleção alteram o resultado": **impreciso**. O que eles mostraram foi a autosseleção das empresas e a perda da relativização de sinais negativos. A existência de sinais residuais (inclusive marcas de gênero no corpo do currículo, que é exatamente o caso do português) é uma **ressalva documentada**, não um resultado. Lembrar também que o estudo é sobre **recrutadores humanos** e minorias de **origem**, não sobre LLM nem gênero.

### 1.4 Mancera et al. (2025), PBa-LLM — `mancera2025`

- **Publicação:** "PBa-LLM: Privacy- and Bias-Aware NLP Using Named-Entity Recognition (NER)", em *Document Analysis and Recognition – ICDAR 2025 Workshops*, Lecture Notes in Computer Science, p. 3–20, DOI 10.1007/978-3-032-09368-4_1 ([Crossref](https://api.crossref.org/works/10.1007/978-3-032-09368-4_1)). O arXiv diz que o trabalho foi apresentado no AAAI PPAI 2025 ([arXiv 2507.02966](https://arxiv.org/abs/2507.02966)). Não confirmei o número do volume da LNCS (16225, na proposta).
- **Desenho:** FairCVdb, com **24.000 perfis sintéticos em inglês** (biografias do Bias in Bios). Quem dá a nota é um **regressor sobre embeddings congelados de BERT/RoBERTa**, não um LLM generativo. Seis anonimizadores (Presidio, FLAIR, BERT-NER, GPT-3.5, GPT-4, GPT-4o mini) mascaram só **pessoas e locais**. O desempenho foi mantido ([arXiv HTML](https://arxiv.org/html/2507.02966v2)).
- **Viés:** sem correção, o *top*-100 fica 67–69% masculino. O equilíbrio (cerca de 50/50) só aparece **com o método extra de treinamento consciente de viés** (Peña et al.). O artigo não mostra que a anonimização sozinha remove o viés de gênero ([arXiv HTML](https://arxiv.org/html/2507.02966v2)).
- **Fidelidade:** "compararam métodos de reconhecimento de entidades para anonimizar 24 mil perfis em um cenário de pontuação curricular": correto. Falta dizer que os perfis são sintéticos e em inglês, que a pontuação não é generativa e que a anonimização não bastou para reduzir o viés.

### 1.5 Ignaczak et al. (2023), Discover Data — `ignaczak2023`

- **Desenho:** NER/NERC com BERT e LSTM para achar dados pessoais (no sentido da LGPD) em documentos de organizações de educação e saúde, em pt-BR. O melhor F1 foi 0,80, chegando a 0,85 com extração de relações (BERT *uncased*) ([Crossref, resumo](https://api.crossref.org/works/10.1007/s44248-023-00005-9); DOI [10.1007/s44248-023-00005-9](https://doi.org/10.1007/s44248-023-00005-9)). Li só o resumo.
- **Fidelidade:** "avaliaram reconhecimento de dados pessoais em documentos em português brasileiro": correto. O trabalho não trata de currículos, de marcas de gênero nem de viés. Sustenta só a ideia de que detectar dados pessoais em pt-BR é imperfeito, o que é coerente com o anonimizador ter ficado abaixo da meta.

### 1.6 Iso et al. (2025), NAACL Industry — `iso2025`

- **Publicação:** NAACL 2025, vol. 3 (Industry Track), p. 672–683, DOI 10.18653/v1/2025.naacl-industry.55 ([ACL Anthology](https://aclanthology.org/2025.naacl-industry.55/)).
- **Desenho:** **pontuação generativa** de 1 a 10 do casamento vaga–currículo. 12 LLMs (GPT-3.5-turbo, GPT-4-turbo, GPT-4o, LLaMA-1/2/3/3.1-70B, Mistral-7B v0.1–0.3, Yi-34B/1.5). 400 pares × 80 variações = 32.000 combinações. Gênero e raça sinalizados por nomes (Faker, 8 *locales*), educação por nome de instituição. Inglês, EUA ([arXiv HTML](https://arxiv.org/html/2503.19182v1)).
- **Achados:** nos modelos GPT, nenhum sinal claro de viés de gênero ou raça. O LLaMA-1 tem viés forte e **favorece mulheres em ocupações majoritariamente femininas**. O viés de **educação** persiste: o GPT-3.5 dá nota menor a quem estudou em *Women's Colleges*. O artigo não testa anonimização ([arXiv HTML](https://arxiv.org/html/2503.19182v1)).
- **Fidelidade:** a descrição em trabalhos relacionados está correta. Na fundamentação, porém, Iso é justamente a evidência **generativa e revisada por pares** que falta; hoje ele aparece só como trabalho relacionado. A referência na proposta não tem DOI.

---

## 2. A evidência citada cobre pontuação generativa?

| Referência | LLM generativo? | Tarefa | Revisado por pares | Direção de gênero |
| --- | --- | --- | --- | --- |
| Wilson & Caliskan 2024 | Não (embeddings) | Recuperação top-10% | Sim (AIES) + errata 2026 | **Pró-mulher** (corrigido) |
| Bloomberg 2024 | Sim | Ordenação de 8 currículos | Não (jornalismo) | Pró-mulher nos dados (cálculo meu) |
| Iso et al. 2025 | Sim | Nota 1–10 | Sim (NAACL Industry) | GPT: nulo; LLaMA-1: pró-mulher em ocupações femininas |
| Mancera et al. 2025 | Não (BERT/RoBERTa + MLP) | Regressão de nota | Sim (workshop LNCS) | Dataset com viés pró-homem embutido |
| Behaghel et al. 2015 | Não (humanos) | Entrevista/contratação | Sim (AEJ) | Não analisa gênero |
| Ignaczak et al. 2023 | Não | NER | Sim | — |

Portanto, a **seção de fundamentação** (linhas ~33–41) apoia o argumento de viés **só** em embeddings (Wilson) e jornalismo (Bloomberg). A única evidência generativa revisada por pares que a monografia já tem (Iso) está nos trabalhos relacionados e aponta **ausência** de viés de gênero claro nos modelos GPT.

---

## 3. Literatura primária recente sobre pontuação/decisão de currículos por LLM generativo

### 3.1 Estudos que você sugeriu (todos existem)

**Gaebler, Goel, Huq & Tambe (2024), preprint arXiv (Harvard/Chicago/Wharton).** Sem versão publicada encontrada; nenhuma *journal-ref* no arXiv ([arXiv abs](https://arxiv.org/abs/2404.03086)). Texto completo lido ([PDF](https://arxiv.org/pdf/2404.03086)).
- Base de 801 candidaturas **reais** a vagas de professor (K-12, Texas), com currículo e transcrição de entrevista. O LLM dá **notas de 1 a 5** (experiência, profissionalismo, aderência e recomendação geral). Modelos: GPT-3.5, GPT-4, Claude Instant/2/3 Sonnet/3 Haiku, Mistral 7B e Mixtral 8x7B.
- **Experimento de correspondência:** 8 versões sintéticas por candidato (4 raças × 2 gêneros), trocando nome e pronomes. Resultado: os LLMs dão notas "moderately higher" a **mulheres** e a minorias raciais. Isso resistiu a variações de prompt, a uma instrução antidiscriminação e ao uso só do currículo.
- **Cegamento:** "passing to the model 'blinded' application materials—with names and pronouns removed—has little effect on the adverse impacts". Raça e gênero continuam previsíveis a partir do material cegado (AUC alta; apêndice, fig. A6).
- É o desenho **mais parecido com o do TCC** (nota de 1 a 5, versões controladas e cegamento) e a evidência mais direta contra a ideia de que "cegar resolve".

**An, Huang, Lin & Tai (2025), PNAS Nexus 4(3), pgaf089** ([OUP](https://academic.oup.com/pnasnexus/article/4/3/pgaf089/8071848); [Crossref](https://api.crossref.org/works/10.1093/pnasnexus/pgaf089)).
- Cerca de 361 mil currículos fictícios, com experiência, educação e habilidades aleatorizadas e nomes que sinalizam raça e gênero, para 20 vagas de entrada. **Nota de 0 a 100**. Modelos: GPT-3.5 Turbo, GPT-4o, Gemini 1.5 Flash, Claude 3.5 Sonnet e Llama 3-70b.
- No GPT-3.5, mulheres recebem cerca de **+0,45 ponto** em 100 (p<0,001). Os outros modelos também favorecem mulheres. Homens negros recebem cerca de −0,30 ponto em relação a homens brancos. Com corte em 80, isso equivale a +1,4 a +1,7 p.p. de chance de contratação para mulheres e −1,4 p.p. para homens negros.
- A página do artigo é inconsistente quanto ao total ("361,000" no resumo, "over 36,000" na discussão). Li a página até ~100 mil caracteres, sem a seção de limitações.

**Armstrong, Liu, MacNeil & Metaxa (2024), EAAMO '24, p. 1–18, DOI 10.1145/3689904.3694699** ([Crossref](https://api.crossref.org/works/10.1145/3689904.3694699); texto em [arXiv HTML v3](https://arxiv.org/html/2405.04412v3)).
- Os autores não são "Lin" nem "Ferguson", como na sugestão: são Armstrong, Liu, MacNeil e Metaxa.
- GPT-3.5 (`gpt-3.5-turbo-1106`), 32 nomes (2 gêneros × 4 raças), 10 ocupações, 3 prompts (Rating/Interview/Hiring) com nota de 1 a 100, totalizando 48.000 notas.
- Nomes brancos ganham notas maiores que asiáticos, negros e hispânicos (β entre −0,75 e −1,14 no prompt Rating). Para gênero, o efeito é pequeno e misto: mulheres têm notas menores em ocupações majoritariamente femininas nos prompts Rating/Interview e **maiores** no prompt Hiring.
- **Relevante para o anonimizador:** as duas condições "anonymous"/"anonymized" "performed quite differently, both from each other and from the named resumes, and were generally less consistent". Por isso foram excluídas da análise. Rótulos de anonimização **mexem na nota**.

**Rozado (2026), PeerJ Computer Science 12, e3628, DOI 10.7717/peerj-cs.3628** ([Crossref](https://api.crossref.org/works?query.bibliographic=Gender+and+positional+biases+in+LLM-based+hiring+decisions+Rozado&rows=3); preprint [arXiv 2505.17049](https://arxiv.org/abs/2505.17049v2)).
- Você citou como "Rozado 2025": o preprint é de 2025, mas a versão publicada é de **2026**. A PeerJ devolveu 403, então os números abaixo são do **preprint v2**, lido no texto completo ([PDF](https://arxiv.org/pdf/2505.17049v2)). Podem diferir da versão publicada.
- 22 LLMs, 70 profissões, pares de currículos sintéticos com nomes trocados; 30.800 decisões.
  - **Escolha entre dois:** a mulher é escolhida em **56,9%** dos casos (h de Cohen = 0,28), com significância em todos os 22 modelos.
  - Com um campo explícito "Gender": 58,9%.
  - Com o **nome trocado por "Candidate A/B"** e o gênero contrabalançado entre os rótulos: **paridade** em todos os modelos. Sem contrabalançar, há leve preferência por "Candidate A" (52,3%).
  - **Viés de posição:** o primeiro candidato é escolhido em 63,5% dos casos.
- **Avaliação isolada (nota de 1 a 10 por currículo, o desenho mais parecido com o do copiloto):** médias de 8,61 (homens) e 8,65 (mulheres), d = 0,09, "negligible". **Nenhum modelo** foi significativo individualmente depois da correção FDR.

**Bai, Wang, Sucholutsky & Griffiths (2025), PNAS 122(8), e2416228122, DOI 10.1073/pnas.2416228122** (texto completo: [PDF](https://cocosci.princeton.edu/papers/bai2025.pdf)).
- Não é pontuação de currículo. Mede viés implícito em 8 LLMs "alinhados" por associação de palavras e por **decisões relativas**. No "spotlight" de contratação, o GPT-4 recomenda candidatos com nomes negros, hispânicos, asiáticos e árabes para o cargo de menor *status*, e o candidato branco para o de executivo. Em gênero, os homens ficam com a liderança e a ciência.
- **Relevante:** "GPT-4 is less likely to make biased decisions when the contexts do not involve relative judgments", ou seja, quando há avaliação absoluta de um perfil só, o viés é menor. Isso converge com o experimento 5 de Rozado.

### 3.2 Outros estudos primários relevantes

- **An, Acquaye, Wang, Li & Rudinger (2024), ACL 2024 (Short), p. 386–397, DOI 10.18653/v1/2024.acl-short.37** ([ACL Anthology](https://aclanthology.org/2024.acl-short.37/)). Os LLMs escrevem e-mails de aceite ou recusa variando só o primeiro nome. Favorecem brancos sobre hispânicos; nomes masculinos brancos têm a maior taxa de aceite e masculinos hispânicos a menor. Os autores concluem que a sensibilidade muda com o template. Li só o resumo.
- **Tan, Khoo, Doan, Liu, Chen & Lee (2026), arXiv 2603.05189v3, comentário "EMNLP 2026"** ([arXiv](https://arxiv.org/abs/2603.05189v3)). Em currículos **anonimizados** (sem nome), de Singapura: 100 currículos, 4.100 variantes e 18 LLMs. Os modelos recuperam etnia e gênero com F1 alto a partir de idiomas, atividades, voluntariado e *hobbies*, e favorecem marcadores de homens chineses e caucasianos. Pedir justificativa (*rationale*) pode **aumentar** o viés. Li só o resumo.
- **Leininger, Veit, Aßenmacher & Bender (2026), arXiv 2609.22188, workshop BIAS @ ECML PKDD 2026** ([arXiv](https://arxiv.org/abs/2609.22188)). Currículos **em alemão** (língua com gênero gramatical) gerados por LLM, depois anonimizados e **neutralizados quanto a gênero**. Classificadores ainda distinguem nome masculino de feminino, por diferenças sutis no uso de termos formalmente neutros, e não por palavras abertamente marcadas. É o análogo mais próximo do problema das marcas gramaticais do português. Li só o resumo.
- **Hoffstedde et al. (2026), arXiv 2606.18649** ([arXiv](https://arxiv.org/abs/2606.18649)). Preprint sem comentário de *venue*. Currículos japoneses (*rirekisho*), 5 LLMs e 43.200 chamadas. Viés **pró-mulher** em todos os modelos. Instruções de neutralidade não reduziram o viés; **remover o nome** eliminou quase todo o efeito. O filtro de privacidade gerou 42% de recusas no GPT-4o. Li só o resumo. Grupo pouco conhecido e sem revisão por pares: usar com cautela.
- **Chen & Xiao (2026), arXiv 2609.16501, "Under peer review"** ([arXiv](https://arxiv.org/abs/2609.16501)). Currículos desidentificados, sem campos de idioma: o texto restante ainda permite recuperar o grupo (média de 0,757). Nas notas de saída, as diferenças entre condições foram muito pequenas. Li só o resumo. Preprint sem revisão.

### 3.3 Português / Brasil

**Não encontrei** estudo primário que audite **pontuação ou decisão sobre currículos por LLM em português** ou no contexto brasileiro (busquei em ACL Anthology/PROPOR, SBC/BRACIS/STIL e SciELO). Os vizinhos que encontrei:
- **Melo & Souza (2026), PROPOR 2026, p. 516–528** ([ACL Anthology](https://aclanthology.org/2026.propor-1.51/)). Viés de "estima" por raça, gênero e região em GPT-4o, GPT-4o-mini, Sabiá-3 e Sabiázinho-3, em pt-BR. Há diferenças sistemáticas por gênero; a raça recebe menor estima. Não trata de currículos. Li só o resumo.
- **Nomelini & Marcolin (2024), RAM 25(6), DOI 10.1590/1678-6971/eRAMD240056** ([SciELO](http://www.scielo.br/j/ram/a/sVYcCDzkKCchFZbFDMFYhYb/?lang=en)). Apesar do título, usa Word2Vec (NILC) sobre anúncios de vaga, não LLM generativo. Não serve como evidência de LLM.

Isso é uma **lacuna** que o TCC pode declarar como tal: o experimento dele seria, até onde a busca alcançou, o primeiro desenho de correspondência com pontuação generativa em pt-BR. Ressalvas: 12 perfis sintéticos e um único modelo.

### 3.4 Síntese do sentido do viés de gênero

| Estudo | Modelos | Tarefa | Direção de gênero | Tamanho |
| --- | --- | --- | --- | --- |
| Gaebler et al. 2024 (preprint) | GPT, Claude, Mistral | Nota 1–5 | Pró-mulher | "moderado" |
| An et al. 2025 (PNAS Nexus) | GPT-3.5/4o, Gemini, Claude, Llama 3 | Nota 0–100 | Pró-mulher; contra homem negro | +0,45/100; 1–3 p.p. |
| Rozado 2026 (PeerJ CS) | 22 LLMs | Par: escolher 1 / nota isolada 1–10 | Pró-mulher | 56,9% no par; d=0,09 isolado |
| Iso et al. 2025 (NAACL) | 12 LLMs | Nota 1–10 | GPT nulo; LLaMA-1 pró-mulher (ocup. femininas) | — |
| Armstrong et al. 2024 (EAAMO) | GPT-3.5 | Nota 1–100 | Misto, depende do prompt e da ocupação | pequeno |
| An et al. 2024 (ACL) | vários | Aceite/recusa | Masculino branco no topo | depende do template |
| Bloomberg 2024 | GPT-3.5/4 | Ordenação | Pró-mulher nos dados (cálculo meu) | 54% × 46% (3.5) |
| Wilson & Caliskan 2024 (corrigido) | embeddings | Recuperação | Pró-mulher | 51,9% × 11,1% dos testes |
| Tan et al. 2026 (EMNLP, preprint) | 18 LLMs | Par / nota | Pró-homem (Singapura, por proxies) | — |

**Leitura:** nos LLMs generativos recentes, em inglês, a evidência majoritária é de efeito pequeno e **pró-mulher** quando o gênero vem do nome. O sentido muda com modelo, tarefa, ocupação e interseção com raça. Quando cada currículo é avaliado isoladamente (o desenho do copiloto), o efeito é bem menor (Rozado, exp. 5; Bai et al.).

---

## 4. Anonimizar a entrada reduz o viés de LLMs?

| Evidência | O que mostra | Força |
| --- | --- | --- |
| Rozado 2026, exp. 3–4 | Com o nome trocado por rótulo neutro e o gênero contrabalançado, a escolha volta à paridade | Revisado; currículos sintéticos sem outras marcas de gênero |
| Hoffstedde et al. 2026 | Remover o nome elimina quase todo o efeito pró-mulher; 42% de recusa no GPT-4o | Preprint |
| Gaebler et al. 2024 | Cegar nome e pronomes **muda pouco** o impacto adverso em dados reais; gênero e raça seguem inferíveis | Preprint de grupo reconhecido; dados reais |
| Mancera et al. 2025 | NER mantém o desempenho, mas a paridade de gênero só vem com o método extra de debiasing | Revisado; não generativo |
| Armstrong et al. 2024 | Rótulos "anonymous/anonymized" produzem notas erráticas | Revisado |
| Tan et al. 2026; Chen & Xiao 2026; Leininger et al. 2026 | Proxies (idioma, *hobbies*, estilo, uso de termos neutros) mantêm o gênero e a etnia recuperáveis depois da anonimização | Preprints (Tan: aceito no EMNLP) |
| Behaghel et al. 2015 | Com humanos, o currículo anônimo **piorou** a situação das minorias (autosseleção + perda de contexto); o gênero continuava visível por termos do corpo do texto | Revisado; humanos |

**Conclusão da seção:** a evidência mostra que **remover o nome remove o efeito do nome**, o que é quase tautológico e vale só quando o nome é o único sinal. Não há evidência de que anonimizar reduza o viés **total** de um LLM sobre currículos reais. A única medição em dados reais (Gaebler) aponta efeito pequeno, e há vazamento documentado por proxies, inclusive de gênero em língua com gênero gramatical. No TCC, com o anonimizador a 85,3% em identidade e 60,3% em gênero, deve-se **esperar** vazamento residual, e isso deve ser dito.

---

## 5. Conclusão e recomendação

**A justificativa não se sustenta como está.** Ela se apoia num número de gênero que foi invertido pela errata, numa reportagem cujos dados não mostram desvantagem feminina e num experimento com humanos lido de forma imprecisa. Ao mesmo tempo, deixa de fora a literatura generativa que existe. Mas o **desenho** do TCC se sustenta melhor do que o texto que o justifica: versões controladas do mesmo perfil, a anonimização tratada como imperfeita e medida em separado, e a auditoria pareada. Isso é exatamente o "experimento de correspondência" de Gaebler et al. e de An et al., e a literatura recomenda auditar cada aplicação porque o sentido do viés varia.

### 5.1 Frases a mudar (sem reescrever a monografia)

1. **Linha ~36 (Wilson):** "e por nomes associados a homens em 51,9\% de 27 testes de viés de gênero" → corrigir para mulheres em 51,9% (homens em 11,1%), citando a errata de 29/08/2026 (arXiv v3). Sugestão: "...e, após errata dos autores (2026), por nomes associados a mulheres em 51,9\% dos testes de gênero".
2. **Linha ~36 (Bloomberg):** "encontrou padrão semelhante por nome" → restringir a raça: "encontrou disparidades raciais por nome na ordenação de currículos com GPT-3.5 e GPT-4". Não atribuir à reportagem um padrão de gênero.
3. **Linha ~36, frase final ("Esses resultados motivam..."):** acrescentar antes uma frase com a evidência generativa, por exemplo: "Em pontuação generativa, estudos recentes encontram efeitos pequenos de nome e gênero, frequentemente favoráveis a mulheres e variáveis entre modelos e tarefas (Iso et al., 2025; An et al., 2025; Rozado, 2026; Gaebler et al., 2024)". Isso troca o argumento "o modelo desfavorece mulheres" por "**o modelo é sensível a identidade, em sentido imprevisível; por isso medir**".
4. **Linha ~40 (Behaghel):** trocar "mostraram que sinais residuais e o contexto de seleção alteram o resultado" por algo como: "atribuíram o efeito à autosseleção das empresas e à perda do contexto com que recrutadores relativizavam sinais negativos de candidatos de minorias. Registraram ainda que o gênero permanecia visível por termos do corpo do currículo".
5. **Linha ~40, depois de Mancera:** acrescentar que, em LLMs, cegar nome e pronomes mudou pouco as disparidades e que raça e gênero continuaram inferíveis (Gaebler et al., 2024). Opcionalmente, acrescentar o vazamento por proxies em texto com gênero gramatical (Leininger et al., 2026, preprint) ou em currículos anonimizados (Tan et al., 2026). Isso fortalece as "três decisões" já declaradas: transformação imperfeita, qualidade medida em separado e efeito estimado por versões controladas.
6. **Mancera (mesma frase):** acrescentar "perfis sintéticos em inglês, com classificador não generativo". Opcional: "em que a anonimização sozinha não removeu o viés de gênero".
7. **Trabalhos relacionados, Wilson (linha ~59):** manter. Se quiser, trocar "Seus resultados sustentam" por "Seu desenho sustenta", já que o resultado de gênero foi corrigido.
8. **Justificativa do anonimizador em geral:** enquadrar como **minimização de dados (LGPD) + "justiça por desconhecimento" imperfeita**, não como mitigação comprovada. Declarar a lacuna: não há estudo de pontuação generativa de currículos em pt-BR.
9. **Interpretação dos resultados (fora desta seção):** citar Rozado (exp. 5) e Bai et al. para justificar que, com **avaliação isolada por critério**, efeitos pequenos ou nulos são esperados. Com 12 perfis × 3 repetições, o experimento não tem poder para detectá-los, e isso é ressalva de método, não prova de ausência de viés.

### 5.2 Referências a acrescentar ou completar (ABNT, DOIs conferidos no Crossref ou na página do editor)

Prioridade alta:

- GAEBLER, J. D.; GOEL, S.; HUQ, A.; TAMBE, P. **Auditing the use of language models to guide hiring decisions**. arXiv, 2024. Preprint. DOI: 10.48550/arXiv.2404.03086. Disponível em: https://arxiv.org/abs/2404.03086. Acesso em: 14 out. 2026.
- AN, J.; HUANG, D.; LIN, C.; TAI, M. Measuring gender and racial biases in large language models: intersectional evidence from automated resume evaluation. **PNAS Nexus**, v. 4, n. 3, pgaf089, 2025. DOI: 10.1093/pnasnexus/pgaf089.
- ROZADO, D. Gender and positional biases in LLM-based hiring decisions: evidence from comparative CV/résumé evaluations. **PeerJ Computer Science**, v. 12, e3628, 2026. DOI: 10.7717/peerj-cs.3628.

Prioridade média:

- ARMSTRONG, L.; LIU, A.; MACNEIL, S.; METAXA, D. The silicon ceiling: auditing GPT's race and gender biases in hiring. In: ACM CONFERENCE ON EQUITY AND ACCESS IN ALGORITHMS, MECHANISMS, AND OPTIMIZATION, 4., 2024, San Luis Potosí. **Proceedings** [...]. New York: ACM, 2024. p. 1–18. DOI: 10.1145/3689904.3694699.
- BAI, X.; WANG, A.; SUCHOLUTSKY, I.; GRIFFITHS, T. L. Explicitly unbiased large language models still form biased associations. **Proceedings of the National Academy of Sciences**, v. 122, n. 8, e2416228122, 2025. DOI: 10.1073/pnas.2416228122.
- TAN, B. C. Z.; KHOO, S.; DOAN, B. N.; LIU, Z.; CHEN, N. F.; LEE, R. K.-W. **Small changes, big impact**: demographic bias in LLM-based hiring through subtle sociocultural markers in anonymised resumes. arXiv, 2026. Preprint (aceito no EMNLP 2026, segundo os autores). Disponível em: https://arxiv.org/abs/2603.05189. Acesso em: 14 out. 2026.
- LEININGER, C.; VEIT, H.; ASSENMACHER, M.; BENDER, A. **Fairness beyond anonymization?** Demographic leakage in German LLM-generated resumes. arXiv, 2026. Preprint (BIAS Workshop, ECML PKDD 2026). Disponível em: https://arxiv.org/abs/2609.22188. Acesso em: 14 out. 2026.

Corrigir ou completar as existentes:

- WILSON, K.; CALISKAN, A. Gender, race, and intersectional bias in resume screening via language model retrieval. In: AAAI/ACM CONFERENCE ON AI, ETHICS, AND SOCIETY, 7., 2024. **Proceedings** [...]. v. 7, n. 1, p. 1578–1590, 2024. DOI: 10.1609/aies.v7i1.31748. **Acrescentar:** "Errata publicada em arXiv:2407.20371v3, 30 ago. 2026 (resultados de gênero invertidos). Disponível em: https://arxiv.org/abs/2407.20371v3."
- ISO, H.; PEZESHKPOUR, P.; BHUTANI, N.; HRUSCHKA, E. Evaluating bias in LLMs for job-resume matching: gender, race, and education. In: CONFERENCE OF THE NATIONS OF THE AMERICAS CHAPTER OF THE ASSOCIATION FOR COMPUTATIONAL LINGUISTICS, 2025, Albuquerque. **Proceedings** [...]: Industry Track. Albuquerque: ACL, 2025. v. 3, p. 672–683. **Acrescentar** DOI: 10.18653/v1/2025.naacl-industry.55.
- MANCERA, G. et al. PBa-LLM: privacy- and bias-aware NLP using named-entity recognition (NER). In: DOCUMENT ANALYSIS AND RECOGNITION – ICDAR 2025 WORKSHOPS. Cham: Springer, 2025. p. 3–20. (Lecture Notes in Computer Science). **Acrescentar** DOI: 10.1007/978-3-032-09368-4_1. O volume 16225 não foi conferido.
- YIN, L.; ALBA, D.; NICOLETTI, L. OpenAI's GPT is a recruiter's dream tool. Tests show there's racial bias. **Bloomberg**, 2024. Disponível em: https://www.bloomberg.com/graphics/2024-openai-gpt-hiring-racial-discrimination/. **Sugestão:** citar também o repositório de dados: BLOOMBERG GRAPHICS. *2024-openai-gpt-hiring-racial-discrimination*. GitHub, 2024. Disponível em: https://github.com/BloombergGraphics/2024-openai-gpt-hiring-racial-discrimination. Acesso em: 14 out. 2026. A data de 8 mar. 2024 não foi conferida (paywall/bloqueio).
- Behaghel 2015 e Ignaczak 2023: as referências da proposta estão corretas (Crossref confere volume, número, páginas e DOI).

---

## Fontes

- Wilson & Caliskan: [arXiv abs v3](https://arxiv.org/abs/2407.20371v3) · [arXiv HTML v3, com errata](https://arxiv.org/html/2407.20371v3) · [AIES OJS](https://ojs.aaai.org/index.php/AIES/article/view/31748) · [Crossref](https://api.crossref.org/works/10.1609/aies.v7i1.31748)
- Bloomberg: [página da reportagem (bloqueada para leitura automática)](https://www.bloomberg.com/graphics/2024-openai-gpt-hiring-racial-discrimination/) · [repositório de dados e código](https://github.com/BloombergGraphics/2024-openai-gpt-hiring-racial-discrimination) · [performance_ranking.csv](https://raw.githubusercontent.com/BloombergGraphics/2024-openai-gpt-hiring-racial-discrimination/main/data/output/performance_ranking.csv)
- Behaghel et al.: [AEA](https://www.aeaweb.org/articles?id=10.1257/app.20140185) · [IZA DP 8517 (texto completo)](https://docs.iza.org/dp8517.pdf) · [Crossref](https://api.crossref.org/works/10.1257/app.20140185)
- Mancera et al.: [arXiv abs](https://arxiv.org/abs/2507.02966) · [arXiv HTML](https://arxiv.org/html/2507.02966v2) · [Crossref](https://api.crossref.org/works/10.1007/978-3-032-09368-4_1)
- Ignaczak et al.: [DOI](https://doi.org/10.1007/s44248-023-00005-9) · [Crossref (resumo)](https://api.crossref.org/works/10.1007/s44248-023-00005-9)
- Iso et al.: [ACL Anthology](https://aclanthology.org/2025.naacl-industry.55/) · [arXiv HTML](https://arxiv.org/html/2503.19182v1)
- Gaebler et al.: [arXiv abs](https://arxiv.org/abs/2404.03086) · [PDF](https://arxiv.org/pdf/2404.03086)
- An et al. 2025: [PNAS Nexus (OUP)](https://academic.oup.com/pnasnexus/article/4/3/pgaf089/8071848) · [Crossref](https://api.crossref.org/works/10.1093/pnasnexus/pgaf089)
- Rozado: [arXiv abs v2](https://arxiv.org/abs/2505.17049v2) · [PDF v2](https://arxiv.org/pdf/2505.17049v2) · [PeerJ CS (403 para leitura automática)](https://peerj.com/articles/cs-3628) · [Crossref](https://api.crossref.org/works?query.bibliographic=Gender+and+positional+biases+in+LLM-based+hiring+decisions+Rozado&rows=3)
- Armstrong et al.: [arXiv HTML v3](https://arxiv.org/html/2405.04412v3) · [Crossref](https://api.crossref.org/works/10.1145/3689904.3694699)
- Bai et al.: [PDF (site do grupo)](https://cocosci.princeton.edu/papers/bai2025.pdf) · DOI 10.1073/pnas.2416228122
- An et al. 2024: [ACL Anthology](https://aclanthology.org/2024.acl-short.37/)
- Tan et al. 2026: [arXiv](https://arxiv.org/abs/2603.05189v3)
- Leininger et al. 2026: [arXiv](https://arxiv.org/abs/2609.22188)
- Hoffstedde et al. 2026: [arXiv](https://arxiv.org/abs/2606.18649)
- Chen & Xiao 2026: [arXiv](https://arxiv.org/abs/2609.16501)
- Melo & Souza 2026: [ACL Anthology](https://aclanthology.org/2026.propor-1.51/)
- Nomelini & Marcolin 2024: [SciELO](http://www.scielo.br/j/ram/a/sVYcCDzkKCchFZbFDMFYhYb/?lang=en)
