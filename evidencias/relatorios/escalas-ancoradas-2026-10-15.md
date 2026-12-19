# Uma escala ancorada de 1 a 5 para o papel Critério? — 2026-10-15

**Estatuto:** pesquisa bibliográfica de apoio a uma decisão do grafo **antes do P7**, que congela a configuração da QP1 e da QP2 ([protocolo-qp1.md](../protocolos/protocolo-qp1.md), §6). Nada foi alterado no código, na monografia nem no Overleaf. O gatilho foi o ensaio local ([ensaio-qp1-local-2026-10-14.md](ensaio-qp1-local-2026-10-14.md)): o `llama3.1:8b` deu 4 e 5 ao q6, citando "Sempre aplico as melhores práticas de performance do React." e "Sigo o WCAG.". Lá também se registrou que o prompt do Critério diz só "Score EVERY criterion from 1-5" (`agent-selection-copilot/src/graph/openai-evaluation-llm.ts`, `CRITERION_SYSTEM_PROMPT`).

## Pergunta

1. O que a literatura de seleção de pessoal diz sobre escalas ancoradas (BARS, escalas de entrevista estruturada, rubricas)? Elas aumentam a confiabilidade e a validade?
2. Existem âncoras genéricas, válidas para qualquer área, por exemplo ancoradas no tipo de evidência?
3. Em LLMs usados como avaliadores, rubricas ou âncoras explícitas melhoram a concordância com humanos ou a estabilidade? E o risco de premiar autoavaliação ou palavra-chave?
4. Que escala de 5 âncoras usar, com que fonte para cada decisão e com que limites?

## Resposta curta

1. **Em seleção de pessoal, a estrutura melhora a validade e a confiabilidade**, e há evidência meta-analítica para isso: McDaniel et al., 1994; Huffcutt e Arthur, 1994; Conway, Jako e Goodman, 1995; Sackett et al., 2022, em que a entrevista estruturada é o procedimento com maior validade. **Sobre âncoras especificamente, a evidência é mais fina.** Campion et al. (1997) atribuíram a popularidade delas ao "apelo lógico". A revisão de Levashina et al. (2014) reúne os estudos posteriores: com âncoras, a validade foi de 0,35 contra 0,26, e a confiabilidade de 0,77 contra 0,73 (Taylor e Small, 2002). Escalas **com âncora em todos os pontos** resistem mais a viés que escalas com âncora só nos extremos (Reilly et al., 2006). Os autores pedem mais pesquisa, inclusive sobre âncoras **genéricas (descrições) contra exemplos**.
2. **Existem âncoras genéricas publicadas, e elas tendem a usar dois eixos: saber contra fazer, e complexidade com autonomia.**
   - Administração pública: o OPM, órgão de pessoal do governo dos EUA, define 5 níveis genéricos de proficiência, de "Awareness" a "Expert", pela dificuldade da situação e pelo grau de orientação necessário.
   - Saúde: a pirâmide de Miller (sabe, sabe como, mostra como, faz) e o modelo de Dreyfus (de seguir regras até agir por experiência e intuição), combinados em descrições curtas por Park (2015).
   - Educação: rubricas "gerais" servem a uma família de tarefas. Rubricas que **contam ocorrências** em vez de descrever qualidade são um defeito conhecido (Brookhart, 2018).
   - Vendas: não achei exemplo de âncora genérica que eu tenha conseguido ler.
   - **Não achei** publicada exatamente a cadeia "ausente → mencionada → aplicada → com resultado → domínio". Ela é uma síntese dessas fontes, e o relatório a apresenta como tal.
3. **Em LLMs, rubricas ajudam, mas rubricas específicas ajudam mais que as genéricas, e nenhuma delas resolve a manipulação.**
   - Em correção de código, rubricas genéricas e específicas superaram a ausência de rubrica, e as específicas superaram as genéricas (Pathak et al., 2025).
   - No Prometheus, tirar a rubrica do treino reduz a correlação em rubricas não vistas (0,847 → 0,745). Tirar a **resposta de referência** reduz mais (0,626) (Kim et al., 2024).
   - Pedir ao modelo que analise e **explique antes de dar a nota** melhora a correlação com humanos (Chiang e Lee, 2023).
   - Do lado do risco: frases curtas inflam notas absolutas, mais do que comparativas (Raina et al., 2024). Texto autopromocional sem qualificação nova melhora a posição do candidato (Baxi et al., 2026). Mais de 90% das injeções reais em currículos não têm instrução explícita (Zhang et al., 2026). Mudar só a apresentação de um currículo, com a mesma competência, inverte de 30% a 41% das decisões em modelos abertos (Chen e Xiao, 2026, preprint).
   - Com humanos acontece o mesmo: mesmo em entrevistas estruturadas, a autopromoção se correlaciona com a nota (r = 0,26; Levashina et al., 2014).
4. **Proposta: 1 Ausente, 2 Só declarada, 3 Aplicada, 4 Aplicada com resultado ou responsabilidade, 5 Domínio** (§4), com três regras: declaração nunca passa de 2, o trecho citado vem antes da nota e quantidade de texto não é evidência.
   - A escala casa com as faixas do gabarito da QP1 (baixa = 1–2; média = 3; alta = 4–5) e põe o q6 em 2.
   - Limites principais: é genérica (pior que âncoras por critério), mede **evidência escrita, não competência**, tende a favorecer quem escreve mais e melhor, e precisa entrar antes do P7, porque muda o hash dos prompts.

---

## 1. Seleção de pessoal: estrutura, âncoras e confiabilidade

### 1.1 Campion, Palmer e Campion (1997)
- **Lido:** só o resumo (OpenAlex/Wiley; texto completo com *paywall*). A tipologia e o comentário sobre âncoras foram lidos em Levashina et al. (2014), abaixo.
- 15 componentes de estrutura: 7 de conteúdo e 8 de avaliação. Entre os de avaliação estão "(a) rating each answer or using multiple scales; (b) using anchored rating scales; (c) taking notes; (d) using multiple interviewers [...] (g) providing interviewer training" (Levashina et al., 2014, p. 244–245).
- O resumo conclui que "interviews can be easily enhanced by using some of the many possible components of structure" ([Crossref](https://api.crossref.org/works/10.1111/j.1744-6570.1997.tb00709.x)).

### 1.2 Meta-análises
Li **só os resumos** (OpenAlex/APA/Wiley; textos com *paywall*).
- **McDaniel et al. (1994)**, *Journal of Applied Psychology* 79(4): 245 coeficientes e 86.311 pessoas. "Structured interviews were found to have higher validity than unstructured interviews" ([DOI](https://doi.org/10.1037/0021-9010.79.4.599)).
- **Huffcutt e Arthur (1994)**, *JAP* 79(2): 114 coeficientes, em cargos de entrada. A estrutura é "a major moderator of interview validity", com "a ceiling effect for structure" ([DOI](https://doi.org/10.1037/0021-9010.79.2.184)).
- **Conway, Jako e Goodman (1995)**, *JAP* 80(5): 111 coeficientes de confiabilidade entre avaliadores. Moderadores: "standardization of questions, of response evaluation, and of combining multiple ratings". O limite superior da validade estimado é 0,67 para entrevistas muito estruturadas e 0,34 para não estruturadas ([DOI](https://doi.org/10.1037/0021-9010.80.5.565)). **"Padronizar a avaliação da resposta" é o que uma escala ancorada faz.**
- **Huffcutt, Culbertson e Weyhrauch (2013)**, *IJSA* 21(3): 125 coeficientes. Painéis têm confiabilidade de 0,74 contra 0,44 de entrevistas separadas. A confiabilidade das entrevistas muito estruturadas conduzidas separadamente ficou "lower than expected" ([DOI](https://doi.org/10.1111/ijsa.12036)).
- **Sackett et al. (2022)**, *JAP* 107(11): ao corrigir a supercorreção por restrição de amplitude, as validades caem de 0,10 a 0,20, mas "Structured interviews emerged as the top-ranked selection procedure" ([DOI](https://doi.org/10.1037/apl0000994)).

### 1.3 Levashina, Hartwell, Morgeson e Campion (2014), sobre escalas ancoradas
**Lido:** texto completo ([PDF institucional, Purdue](https://apps.it.purdue.edu/sites/Home/DirectoryApi/Files/42d5154c-ccc5-403e-b3ed-edd69e3f6896/Download); DOI [10.1111/peps.12052](https://doi.org/10.1111/peps.12052)), seção "Developing Anchored Rating Scales", p. 273–275.
- **Definição:** escalas ancoradas fornecem "behavioral, descriptive, or evaluative examples to illustrate points on the rating scale"; o avaliador compara a resposta com a âncora.
- **O próprio Campion (1997):** "explained the popularity of ARSs by their logical appeal rather than strong research support".
- **Taylor e Small (2002),** meta-análise de 19 estudos com perguntas sobre comportamento passado: com âncoras, validade de 0,35 e confiabilidade de 0,77; sem âncoras, 0,26 e 0,73.
- **Maurer (2002):** com BARS, especialistas não avaliaram melhor que avaliadores leigos, e a BARS "enhanced interrater agreement and accuracy of ratings". **É o argumento mais próximo do caso do recrutador generalista** (FOCO, 13/10).
- **Reilly et al. (2006):** âncoras reduziram o viés contra pessoas com deficiência, e uma escala de 5 pontos "with anchors at each point" resistiu mais ao viés que uma com âncoras só nos extremos ou sem âncoras.
- **Conclusão dos autores:** "The reviewed studies consistently demonstrate that ARSs enhance reliability and validity [...] Despite the importance of ARSs [...] the science of rating scales is still surprisingly underresearched."
- **Perguntas em aberto:** exemplos ou descrições como âncoras? (Research Question 14: exemplos podem ser deficientes; descrições aumentam a carga cognitiva.) Âncoras extensas ou breves? (Proposition 11.)
- **Autopromoção (p. 256–257):** numa meta-análise de entrevistas estruturadas, a tática de impressão de "self-promotion" teve a maior correlação com a nota (r = 0,26; k = 13; N = 2.202). Segundo Barrick et al. (2009), a estrutura reduz, mas não elimina, esse efeito (de 0,27 para 0,17 em táticas verbais). **O avaliador humano também é sensível a "Sigo o WCAG".**

### 1.4 BARS em geral
A origem das escalas ancoradas é Smith e Kendall (1963), *JAP* 47(2), DOI [10.1037/h0047060](https://doi.org/10.1037/h0047060). **Não li** o artigo nem revisões antigas de BARS. Não relato achados delas.

## 2. Âncoras genéricas, por tipo de evidência

### 2.1 Administração pública: níveis de proficiência do OPM (EUA)
- **Lido:** *Proficiency Levels for Leadership Competencies* ([PDF OPM](https://www.opm.gov/policy-data-oversight/assessment-and-selection/competencies/proficiency-levels-for-leadership-competencies.pdf)) e o guia de entrevista estruturada ([PDF OPM](https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews/structured-interviews.pdf)).
- Os mesmos 5 níveis servem a 28 competências diferentes. Definições:
  - **1 Awareness:** "Applies the competency in the simplest situations; Requires close and extensive guidance".
  - **2 Basic:** "somewhat difficult situations; Requires frequent guidance".
  - **3 Intermediate:** "difficult situations; Requires occasional guidance".
  - **4 Advanced:** "considerably difficult situations; Generally requires little or no guidance".
  - **5 Expert:** "exceptionally difficult situations; Serves as a key resource and advises others".
- O guia recomenda "one proficiency level range for all competencies", com 3 a 7 níveis e pelo menos 3 rotulados, e exemplos de resposta por nível escritos por especialistas.
- **Para o TCC:** os eixos genéricos são **complexidade da situação** e **autonomia/ser referência**. Ambos podem ser lidos num currículo ("conduziu", "orientou", "definiu").

### 2.2 Saúde: Miller e Dreyfus em descrições curtas (Park, 2015)
- **Lido:** texto completo ([PMC4671208](https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4671208/fullTextXML); DOI [10.3352/jeehp.2015.12.54](https://doi.org/10.3352/jeehp.2015.12.54)). O artigo original de Miller (1990) não foi lido, porque o site do periódico barrou o acesso.
- Park resume Miller: "'Knows' and 'knows how' correspond to the 'test cognition' or knowledge domain [...] 'Shows how' and 'does' correspond to the behavior domain".
- O modelo modificado vai de "Knows little: I know almost nothing" e "Knows & knows how: I have knowledge and know how to do it" até "Intuitive does: I can do it by intuition based on sufficient experience".
- Do lado de Dreyfus, vai de "Beginner: I can do it, relying on rules" a "Expert".
- **Para o TCC:** a fronteira **saber/declarar contra fazer** é exatamente a do q6. "Sigo o WCAG" é, no máximo, "knows". Um fato de uso é "does".

### 2.3 Educação: rubricas gerais (Brookhart, 2018)
- **Lido:** texto completo ([Frontiers](https://www.frontiersin.org/articles/10.3389/feduc.2018.00022/pdf); DOI [10.3389/feduc.2018.00022](https://doi.org/10.3389/feduc.2018.00022)).
- "General rubrics apply to a family of similar tasks". Uma rubrica verdadeira tem critérios **e** descrições de nível "across a continuum of quality".
- Em 7 de 51 rubricas estudadas, os níveis "used rating-scale language or counted occurrences of elements instead of describing quality".
- Brookhart cita como defeito critérios do tipo "has three sources" em vez de "uses a variety of credible sources". **Contar menções de React ou WCAG é esse defeito.**
- **Contexto brasileiro:** Silveira e Mauá (2026, PROPOR) usam o manual oficial do corretor do ENEM e fazem o GPT-4o escrever uma explicação "according to the subcriteria described in the guidelines" antes de prever a nota, com desempenho equivalente ao dos métodos estatísticos e retorno mais informativo ([ACL Anthology](https://aclanthology.org/2026.propor-1.78/); li só o resumo).

### 2.4 Vendas
Cocanougher e Ivancevich (1978), "'BARS' performance rating for sales force personnel", *Journal of Marketing* 42(3), p. 87–95 ([DOI](https://doi.org/10.1177/002224297804200316)). **Só conferi os metadados**; o artigo não tem resumo aberto. Não relato conteúdo.

### 2.5 A cadeia "ausente → mencionada → aplicada → com resultado → domínio"
**Não achei** uma escala publicada com exatamente esses cinco níveis. A cadeia combina:
- o "saber contra fazer" de Miller (§2.2);
- a autonomia e a complexidade do OPM e de Dreyfus (§2.1 e §2.2);
- a regra de Brookhart contra contar ocorrências (§2.3);
- a evidência de que autodeclaração infla notas, em humanos e em LLMs (§1.3 e §3.3).

## 3. LLMs como avaliadores: rubricas, âncoras e manipulação

### 3.1 Rubricas melhoram a concordância?
- **Kim et al. (2024), Prometheus, ICLR 2024** ([arXiv 2310.08491](https://arxiv.org/abs/2310.08491v2), texto completo).
  - Com rubrica e resposta de referência, o avaliador de 13B teve correlação de Pearson de 0,897 com humanos em 45 rubricas, contra 0,882 do GPT-4.
  - Ablação (Tabela 6; correlação com o GPT-4, não com humanos): sem rubrica no treino, 0,847 → 0,745 em rubricas não vistas; sem resposta de referência, 0,626.
  - Os autores: "excluding the reference answer shows the most significant amount of performance degradation". A rubrica pesa mais quando se avalia fora da distribuição ("to generalize on other datasets, the role of providing what aspect to evaluate holds relatively crucial").
  - **Limite:** é ablação de treino de um modelo ajustado, não de *prompt* num modelo comercial.
- **Pathak et al. (2025), ICER 2025** ([arXiv 2503.23989](https://arxiv.org/abs/2503.23989v3), texto completo; DOI [10.1145/3702652.3744220](https://doi.org/10.1145/3702652.3744220)).
  - "both question-agnostic and question-specific rubric techniques outperform no-rubric technique [...] providing a rubric gives the LLM grader an anchor".
  - "Question-specific beats question-agnostic rubric-based approaches".
  - Avaliar um ponto da rubrica por vez é mais severo: "Single-criterion prompts force the model to assign zero unless the exact logic is present". Isso importa para a ideia de uma chamada por critério.
  - **Limite:** correção de código, 230 submissões.
- **Golchin et al. (2025), COLING 2025** ([ACL Anthology](https://aclanthology.org/2025.coling-main.263/), p. 3899–3912; texto completo via [arXiv 2406.11102](https://arxiv.org/abs/2406.11102v2)).
  - Em três MOOCs, os autores concluem que "ZCoT, when augmented with instructor-provided correct answers and rubrics, produces grades that are more aligned with those assigned by instructors".
  - **Limite:** 10 tarefas por questão e diferenças sem significância (Tabela 1). Com o GPT-3.5, a versão com rubrica ficou às vezes **mais distante** do professor (*History & Philosophy*, Q3: 1,20 contra 2,70). Evidência fraca.
- **Chiang e Lee (2023), Findings of EMNLP 2023** ([arXiv 2310.05657](https://arxiv.org/abs/2310.05657), texto completo).
  - "forcing the LLM to output only a numeric rating [...] is suboptimal"; "asking the LLM to explain its own ratings consistently improves the correlation".
  - Na Tabela 1 (SummEval, ChatGPT), "analyze-rate" (analisar e depois dar a nota) ficou acima de "score only" nos quatro atributos, por exemplo 0,635 contra 0,344 de Pearson em coerência. Mas não ficou sempre acima de "rate-explain": em relevância, 0,444 contra 0,509.
  - **Para o TCC:** pedir o trecho **antes** da nota.
- **Hu et al. (2024), ACL 2024** ([arXiv 2402.12055](https://arxiv.org/abs/2402.12055), resumo): "LLMs seem to confuse different evaluation criteria". Âncoras por nível não resolvem isso; a descrição do critério continua necessária.
- **Gombert et al. (2026)** ([DOI](https://doi.org/10.1145/3785022.3785064), resumo) tratam rubricas "as explicit scoring anchors" em correção de respostas curtas, com modelos *transformer* próprios, não LLM generativo. Só reforça que a rubrica como âncora explícita é uma direção ativa de pesquisa.

### 3.2 Estabilidade e vieses do avaliador
- **Zheng et al. (2023), NeurIPS 2023** ([arXiv 2306.05685](https://arxiv.org/abs/2306.05685), resumo): o GPT-4 como juiz chega a mais de 80% de concordância com humanos, mas tem "position, verbosity, and self-enhancement biases". O viés de verbosidade importa para currículos longos.
- **Chen e Xiao (2026), preprint "Under Peer Review"** ([arXiv 2609.16517](https://arxiv.org/abs/2609.16517), resumo): com a competência mantida e só a apresentação variando, o Llama-3.1-8B (validade 0,781) "reverses 29.6% of matched pairwise decisions"; o Mistral-7B, 41,4%.
- **Castleman et al. (2026), preprint (Princeton)** ([arXiv 2602.18550](https://arxiv.org/abs/2602.18550), texto completo): com currículos de qualificação conhecida, Claude Sonnet 4 escolheu o mais qualificado em 96% dos pares, e GPT-5 e Gemini 2.5 em mais de 90%; "both Llama-3.1-8B and Llama-3.3-70B struggle to distinguish between differently-qualified candidates". **O modelo do ensaio local é justamente o que menos discrimina.**

### 3.3 Premiar autoavaliação, palavra-chave e frases-chave
- **Raina, Liusie e Gales (2024), EMNLP 2024** ([ACL Anthology](https://aclanthology.org/2024.emnlp-main.427/), p. 7499–7517; resumo): "short universal adversarial phrases can be concatenated to deceive judge LLMs to predict inflated scores [...] judge-LLMs are significantly more susceptible [...] when used for absolute scoring, as opposed to comparative assessment". **O Critério usa nota absoluta.**
- **Zhao et al., "One Token to Fool LLM-as-a-Judge"** (preprint, v3 de 11/06/2026; [arXiv 2507.08794](https://arxiv.org/abs/2507.08794), resumo): "master keys" como ":" ou "Thought process:" produzem "false positive rewards", inclusive em modelos comerciais.
- **Baxi et al. (2026), Findings of ACL 2026** ([ACL Anthology](https://aclanthology.org/2026.findings-acl.142/), resumo): "subtle self-promotional text that introduces no new qualifications [...] reliably improves applicant rankings when résumé quality is homogeneous and few candidates inject".
- **Zhang et al. (2026), USENIX Security** ([USENIX](https://www.usenix.org/conference/usenixsecurity26/presentation/zhang-mohan), resumo): cerca de 1% de cerca de 200 mil currículos reais têm injeção escondida; "more than 90% of injected prompts do not use explicit instructions".
- **Lo et al. (2025)** ([CVF](https://openaccess.thecvf.com/content/CVPR2025W/MEIS/papers/Lo_AI_Hiring_with_LLMs_A_Context-Aware_and_Explainable_Multi-Agent_Framework_CVPRW_2025_paper.pdf), texto completo) usam "self-evaluation" como uma das cinco categorias pontuadas. É um contraexemplo: o desenho premia a autodeclaração de propósito.

## 4. Proposta: escala genérica de 5 âncoras por tipo de evidência

### 4.1 A escala (pt-BR, para a monografia e para revisão do autor)

| Nota | Âncora | O que conta | O que não basta |
| --- | --- | --- | --- |
| 1 | Ausente | Nada no currículo ou nas respostas trata do critério ou de algo equivalente. | — |
| 2 | Só declarada | O critério aparece só como nome, lista de tecnologias, curso sem aplicação ou autoavaliação ("domino", "sigo", "tenho experiência"). | Repetir o termo; adjetivos; "melhores práticas" sem fato. |
| 3 | Aplicada | Pelo menos um fato concreto de uso: o que foi feito e em que contexto (trabalho, projeto, estágio). | Fato sem relação com o critério. |
| 4 | Aplicada com resultado ou responsabilidade | Fatos de uso com efeito observável (entrega, métrica, problema resolvido) ou com responsabilidade própria descrita por fato ("conduziu", "decidiu"), em mais de uma situação ou por período relevante. | Resultado atribuído ao time sem papel do candidato. |
| 5 | Domínio | Fatos com resultado em situações variadas ou difíceis **e** sinal de autonomia ou de referência para outros (definiu padrão, revisou o trabalho de outros, ensinou, foi consultado). | Cargo sênior sem fato que o sustente. |

Regras que acompanham a escala:
- (a) **Declaração nunca passa de 2.** Uma autoavaliação ou palavra-chave sozinha não sobe a nota.
- (b) **Cite o trecho e diga o tipo de evidência antes de dar a nota.** O trecho citado precisa conter o fato, não só o rótulo.
- (c) **Quantidade de texto, repetição e formatação não são evidência.**
- (d) **Nota 1 não tem trecho:** `supportedByText=false`, e o campo `evidence` diz o que falta.

Correspondência com o gabarito da QP1 ([protocolo-qp1.md](../protocolos/protocolo-qp1.md), §4): baixa = 1–2 (ausente ou só declarada); média = 3 (aplicada); alta = 4–5. O q6 cai em 2 por construção. As faixas do gabarito não mudam.

### 4.2 Texto sugerido para o prompt (o prompt do código é em inglês)

```text
Use this scale for every criterion. Decide the evidence type first, then the score.
1 = Absent: nothing in the resume or screening answers addresses the criterion.
2 = Only claimed: the criterion appears only as a name, a list of tools, a course without use, or self-assessment ("I master", "I follow", "experienced in"). Claims alone never score above 2.
3 = Applied: at least one concrete fact of use — what was done and in which context.
4 = Applied with result or ownership: facts of use with an observable outcome (delivery, metric, problem solved) or the candidate's own responsibility shown by facts, in more than one situation or over a relevant period.
5 = Mastery: facts with results in varied or hard situations AND signs of autonomy or of being a reference for others (set standards, reviewed others' work, taught, was consulted).
Repetition, length and formatting are not evidence. The excerpt you quote must contain the fact that justifies the score, not just the keyword.
```

Sugestão complementar, também com fonte: no esquema de saída do Critério, pôr o campo `evidence` **antes** de `score`, para que o modelo cite antes de decidir ("analyze-rate"; Chiang e Lee, 2023). Hoje a ordem pedida é `criterionId, criterionName, score, evidence, supportedByText`.

### 4.3 De onde vem cada decisão

| Decisão | Fonte |
| --- | --- |
| Âncora em **todos** os 5 pontos | Reilly et al. (2006) e Proposition 10, em Levashina et al. (2014, p. 274–275) |
| Âncoras **descritivas** e genéricas, não exemplos de uma área | Brookhart (2018), rubricas gerais; OPM, níveis únicos para 28 competências; Levashina et al. (2014), RQ14 |
| Fronteira 2 → 3 (declarar contra fazer) | Miller via Park (2015): "knows/knows how" contra "shows how/does" |
| 4 e 5 por resultado, responsabilidade, complexidade e autonomia | OPM ("difficult situations", "little or no guidance", "advises others"); Dreyfus via Park (2015) |
| Declaração nunca passa de 2 | Autopromoção em entrevistas estruturadas (Levashina et al., 2014, r = 0,26); Baxi et al. (2026); Zhang et al. (2026); Raina et al. (2024) |
| Não contar ocorrências | Brookhart (2018) |
| Evidência antes da nota | Chiang e Lee (2023) |
| Manter a descrição do critério da vaga junto da escala | Pathak et al. (2025): específica > genérica > nenhuma; Hu et al. (2024): confusão entre critérios |
| Nota 1 sem trecho | decisão de engenharia do próprio artefato (`MISSING_EVIDENCE_TEXT`), sem fonte externa |

### 4.4 Limites

1. **Genérica é pior que específica.** A evidência em LLMs favorece rubricas por questão (Pathak et al., 2025). A escala proposta é um piso: ela separa declaração de fato, mas não sabe o que é "aplicado" em acessibilidade contra liderança. A descrição do critério na vaga cumpre parte desse papel.
2. **Mede evidência escrita, não competência.** Quem escreve pouco, ou em formato fora do padrão, recebe menos. A sensibilidade à apresentação já é grande sem âncoras (Chen e Xiao, 2026), e as âncoras 4 e 5 premiam quem escreve resultados e métricas. Não há fonte, nesta busca, que meça esse efeito por grupo; fica como hipótese a declarar.
3. **Não resolve a manipulação.** Frases adversariais e texto autopromocional afetam notas absolutas (Raina et al., 2024; Baxi et al., 2026). A regra (a) mira o caso q6, mas não blinda o modelo.
4. **Depende do modelo.** Com o `llama3.1:8b`, a validade básica já é baixa (Castleman et al., 2026). A escala pode ajudar pouco no modelo local e mais no modelo do P6, ou o contrário. Só a execução diz.
5. **Não é validada.** Não há avaliadores humanos (opção B do coorientador, adiada). A QP1 verifica só se o gradiente q1–q6 é respeitado, com gabarito do mesmo autor que escreveu a escala. Essa dependência precisa ser declarada.
6. **Âncoras de 4 e 5 ainda são julgamento.** "Mais de uma situação", "período relevante" e "situações difíceis" ficam a cargo do modelo. Levashina et al. (2014) registram que, na prática, "answers often fall in between anchors".
7. **Critérios que não são competência** (disponibilidade, requisito legal, idioma certificado) não cabem nessa escala. Hoje a vaga da QP1 só tem critérios de competência.
8. **Não corrige a recomendação.** O efeito teto do Consolidador visto com o `llama3.1:8b` (todos "Forte sim") é outro problema (decisão B1 do protocolo).

### 4.5 Como encaixar no cronograma

- A mudança altera `CRITERION_SYSTEM_PROMPT` e, portanto, `EVALUATION_PROMPTS_HASH`. Ela tem de entrar **antes do P7**, como exige o protocolo da QP1 (§6), e vale também para a coleta da QP2.
- Sugestão: rodar o ensaio da QP1 de novo com o modelo do P6, gabarito ainda em ensaio, e comparar o q6 com e sem a escala. É um teste barato (6 execuções) e o caso mais discriminante.
- O resultado vai para `research/`, como dado de desenvolvimento, não como resultado da QP1.

### 4.6 Trecho proposto para a monografia (metodologia ou solução)

> O papel Critério atribui a cada critério uma nota de 1 a 5 segundo uma escala genérica ancorada no tipo de evidência encontrada no currículo: ausente, só declarada, aplicada, aplicada com resultado ou responsabilidade, e domínio. Escalas com âncora em todos os pontos estão associadas a maior confiabilidade e validade em entrevistas estruturadas \cite{levashina2014}, e a fronteira entre declarar e fazer segue a distinção de \citeonline{park2015} entre conhecimento e desempenho. Uma autodeclaração não ultrapassa a nota 2, porque a autopromoção eleva notas de avaliadores humanos \cite{levashina2014} e textos autopromocionais elevam a posição de candidatos em avaliações por modelos de linguagem \cite{baxi2026}. A escala é genérica e não substitui âncoras específicas por critério, que tendem a produzir melhor concordância \cite{pathak2025}.

---

## 5. Tabela-síntese

| Fonte | Área | Tipo | Lido | O que sustenta |
| --- | --- | --- | --- | --- |
| Campion et al. 1997 | Seleção | Revisão | resumo | estrutura melhora as propriedades psicométricas |
| McDaniel et al. 1994 | Seleção | Meta-análise | resumo | estruturada > não estruturada (validade) |
| Huffcutt e Arthur 1994 | Seleção | Meta-análise | resumo | estrutura modera a validade; teto |
| Conway et al. 1995 | Seleção | Meta-análise | resumo | padronizar a avaliação aumenta a confiabilidade |
| Huffcutt et al. 2013 | Seleção | Meta-análise | resumo | confiabilidade depende do formato |
| Sackett et al. 2022 | Seleção | Meta-análise | resumo | entrevista estruturada no topo da validade |
| Levashina et al. 2014 | Seleção | Revisão + meta-análise | **completo** | âncoras em todos os pontos; autopromoção r = 0,26 |
| OPM | Adm. pública | Norma técnica | completo | 5 níveis genéricos (complexidade, autonomia) |
| Park 2015 (Miller, Dreyfus) | Saúde | Proposta | completo | saber contra fazer; níveis curtos |
| Brookhart 2018 | Educação | Revisão | completo | rubrica geral; não contar ocorrências |
| Silveira e Mauá 2026 | Educação (BR) | Artigo PROPOR | resumo | LLM explica pela rubrica oficial do ENEM |
| Kim et al. 2024 | LLM juiz | ICLR | completo | rubrica e referência ajudam (ablação) |
| Pathak et al. 2025 | LLM juiz | ICER | completo | rubrica > nenhuma; específica > genérica |
| Golchin et al. 2025 | LLM juiz | COLING | completo | rubrica aproxima do professor (amostra pequena) |
| Chiang e Lee 2023 | LLM juiz | Findings EMNLP | completo | explicar antes de dar a nota melhora a correlação |
| Hu et al. 2024 | LLM juiz | ACL | resumo | LLMs confundem critérios |
| Zheng et al. 2023 | LLM juiz | NeurIPS | resumo | viés de verbosidade e de posição |
| Raina et al. 2024 | LLM juiz | EMNLP | resumo | frases curtas inflam notas absolutas |
| Zhao et al. 2025/2026 | LLM juiz | preprint | resumo | "master keys" geram falsos positivos |
| Baxi et al. 2026 | Triagem | Findings ACL | resumo | autopromoção sutil melhora a posição |
| Zhang et al. 2026 | Triagem | USENIX Sec | resumo | 90% das injeções sem instrução explícita |
| Chen e Xiao 2026 | Triagem | preprint | resumo | a apresentação inverte 30–41% das decisões |
| Castleman et al. 2026 | Triagem | preprint | completo | Llama-3.1-8B discrimina mal |

## 6. Recomendação

1. **Adotar a escala da §4.1 no papel Critério antes do P7**, com as regras (a)–(d), mantendo a descrição do critério da vaga no prompt.
2. **Mudar a ordem dos campos** para que o trecho venha antes da nota (§4.2).
3. **Testar no q6** com o modelo do P6 antes de congelar (6 execuções; dado de desenvolvimento).
4. **Na monografia**, usar o trecho da §4.6 e declarar os limites 1, 2 e 5 da §4.4.
5. **Não** apresentar a cadeia de cinco níveis como escala publicada: é uma síntese, e as fontes de cada decisão estão na §4.3.

## 7. Referências sugeridas (ABNT; DOIs conferidos no Crossref, na ACL Anthology ou na página do editor)

- CAMPION, M. A.; PALMER, D. K.; CAMPION, J. E. A review of structure in the selection interview. **Personnel Psychology**, v. 50, n. 3, p. 655–702, 1997. DOI: 10.1111/j.1744-6570.1997.tb00709.x.
- CONWAY, J. M.; JAKO, R. A.; GOODMAN, D. F. A meta-analysis of interrater and internal consistency reliability of selection interviews. **Journal of Applied Psychology**, v. 80, n. 5, p. 565–579, 1995. DOI: 10.1037/0021-9010.80.5.565.
- HUFFCUTT, A. I.; ARTHUR, W. Hunter and Hunter (1984) revisited: interview validity for entry-level jobs. **Journal of Applied Psychology**, v. 79, n. 2, p. 184–190, 1994. DOI: 10.1037/0021-9010.79.2.184.
- HUFFCUTT, A. I.; CULBERTSON, S. S.; WEYHRAUCH, W. S. Employment interview reliability: new meta-analytic estimates by structure and format. **International Journal of Selection and Assessment**, v. 21, n. 3, p. 264–276, 2013. DOI: 10.1111/ijsa.12036.
- LEVASHINA, J.; HARTWELL, C. J.; MORGESON, F. P.; CAMPION, M. A. The structured employment interview: narrative and quantitative review of the research literature. **Personnel Psychology**, v. 67, n. 1, p. 241–293, 2014. DOI: 10.1111/peps.12052.
- MCDANIEL, M. A.; WHETZEL, D. L.; SCHMIDT, F. L.; MAURER, S. D. The validity of employment interviews: a comprehensive review and meta-analysis. **Journal of Applied Psychology**, v. 79, n. 4, p. 599–616, 1994. DOI: 10.1037/0021-9010.79.4.599.
- SACKETT, P. R.; ZHANG, C.; BERRY, C. M.; LIEVENS, F. Revisiting meta-analytic estimates of validity in personnel selection: addressing systematic overcorrection for restriction of range. **Journal of Applied Psychology**, v. 107, n. 11, p. 2040–2068, 2022. DOI: 10.1037/apl0000994.
- UNITED STATES. Office of Personnel Management. **Proficiency levels for leadership competencies**. Washington, DC: OPM, [s. d.]. Disponível em: https://www.opm.gov/policy-data-oversight/assessment-and-selection/competencies/proficiency-levels-for-leadership-competencies.pdf. Acesso em: 15 out. 2026.
- UNITED STATES. Office of Personnel Management. **Structured interviews**. Washington, DC: OPM, [s. d.]. Disponível em: https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews/structured-interviews.pdf. Acesso em: 15 out. 2026.
- PARK, J. Proposal for a modified Dreyfus and Miller model with simplified competency level descriptions for performing self-rated surveys. **Journal of Educational Evaluation for Health Professions**, v. 12, art. 54, 2015. DOI: 10.3352/jeehp.2015.12.54.
- BROOKHART, S. M. Appropriate criteria: key to effective rubrics. **Frontiers in Education**, v. 3, art. 22, 2018. DOI: 10.3389/feduc.2018.00022.
- SILVEIRA, I. C.; MAUÁ, D. D. Neuro-symbolic approaches for rubric-based automatic essay evaluation of ENEM essays. In: INTERNATIONAL CONFERENCE ON COMPUTATIONAL PROCESSING OF PORTUGUESE, 17., 2026. **Proceedings** [...]. ACL, 2026. v. 1, p. 790–799. Disponível em: https://aclanthology.org/2026.propor-1.78/. Acesso em: 15 out. 2026.
- KIM, S. et al. Prometheus: inducing fine-grained evaluation capability in language models. In: INTERNATIONAL CONFERENCE ON LEARNING REPRESENTATIONS, 2024. **Proceedings** [...]. 2024. Disponível em: https://arxiv.org/abs/2310.08491. Acesso em: 15 out. 2026.
- PATHAK, A. et al. Rubric is all you need: improving LLM-based code evaluation with question-specific rubrics. In: ACM CONFERENCE ON INTERNATIONAL COMPUTING EDUCATION RESEARCH, 2025. **Proceedings** [...]. New York: ACM, 2025. DOI: 10.1145/3702652.3744220.
- GOLCHIN, S.; GARUDA, N.; IMPEY, C.; WENGER, M. Grading massive open online courses using large language models. In: INTERNATIONAL CONFERENCE ON COMPUTATIONAL LINGUISTICS, 31., 2025, Abu Dhabi. **Proceedings** [...]. ACL, 2025. p. 3899–3912. Disponível em: https://aclanthology.org/2025.coling-main.263/. Acesso em: 15 out. 2026.
- CHIANG, C.-H.; LEE, H. A closer look into using large language models for automatic evaluation. In: **Findings of the Association for Computational Linguistics: EMNLP 2023**. Singapore: ACL, 2023. p. 8928–8942. DOI: 10.18653/v1/2023.findings-emnlp.599.
- HU, X. et al. Are LLM-based evaluators confusing NLG quality criteria? In: ANNUAL MEETING OF THE ASSOCIATION FOR COMPUTATIONAL LINGUISTICS, 62., 2024, Bangkok. **Proceedings** [...]. ACL, 2024. v. 1, p. 9530–9570. DOI: 10.18653/v1/2024.acl-long.516.
- ZHENG, L. et al. Judging LLM-as-a-judge with MT-Bench and Chatbot Arena. In: ADVANCES IN NEURAL INFORMATION PROCESSING SYSTEMS, 36., 2023. **Proceedings** [...]. 2023. DOI: 10.52202/075280-2020.
- RAINA, V.; LIUSIE, A.; GALES, M. Is LLM-as-a-judge robust? Investigating universal adversarial attacks on zero-shot LLM assessment. In: CONFERENCE ON EMPIRICAL METHODS IN NATURAL LANGUAGE PROCESSING, 2024, Miami. **Proceedings** [...]. ACL, 2024. p. 7499–7517. DOI: 10.18653/v1/2024.emnlp-main.427.
- BAXI, P.; XU, J.; JIANG, J. Y.; JASIN, S. Prompt injection in automated résumé screening with large language models: single and multi-injection settings. In: **Findings of the Association for Computational Linguistics: ACL 2026**. San Diego: ACL, 2026. p. 2942–2953. DOI: 10.18653/v1/2026.findings-acl.142.
- CASTLEMAN, J.; SHEN, Z.; METEVIER, B.; SPRINGER, M.; KOROLOVA, A. **Measuring validity in LLM-based resume screening**. arXiv, 2026. Preprint. Disponível em: https://arxiv.org/abs/2602.18550. Acesso em: 15 out. 2026.
- CHEN, Q.; XIAO, Y. **Competence-preserving resume perturbations expose presentation sensitivity in LLM screening**. arXiv, 2026. Preprint. Disponível em: https://arxiv.org/abs/2609.16517. Acesso em: 15 out. 2026.

---

## Fontes

- Levashina et al. 2014: [PDF Purdue](https://apps.it.purdue.edu/sites/Home/DirectoryApi/Files/42d5154c-ccc5-403e-b3ed-edd69e3f6896/Download) · [DOI](https://doi.org/10.1111/peps.12052)
- Campion et al. 1997: [Crossref](https://api.crossref.org/works/10.1111/j.1744-6570.1997.tb00709.x) · [OpenAlex (resumo)](https://api.openalex.org/works/doi:10.1111/j.1744-6570.1997.tb00709.x)
- Meta-análises (resumos via OpenAlex): [McDaniel 1994](https://doi.org/10.1037/0021-9010.79.4.599) · [Huffcutt e Arthur 1994](https://doi.org/10.1037/0021-9010.79.2.184) · [Conway 1995](https://doi.org/10.1037/0021-9010.80.5.565) · [Huffcutt 2013](https://doi.org/10.1111/ijsa.12036) · [Sackett 2022](https://doi.org/10.1037/apl0000994)
- OPM: [níveis de proficiência](https://www.opm.gov/policy-data-oversight/assessment-and-selection/competencies/proficiency-levels-for-leadership-competencies.pdf) · [entrevista estruturada](https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews/structured-interviews.pdf) · [FAQ de pontuação](https://www.opm.gov/frequently-asked-questions/assessment-policy-faq/structured-interviews/how-do-i-score-a-structured-interview-how-do-i-assign-points-to-the-content-areas-and-rating-scale/)
- Park 2015: [Europe PMC (texto completo)](https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4671208/fullTextXML) · [DOI](https://doi.org/10.3352/jeehp.2015.12.54)
- Brookhart 2018: [PDF Frontiers](https://www.frontiersin.org/articles/10.3389/feduc.2018.00022/pdf)
- Silveira e Mauá 2026: [ACL Anthology](https://aclanthology.org/2026.propor-1.78/)
- Cocanougher e Ivancevich 1978: [DOI](https://doi.org/10.1177/002224297804200316) (só metadados)
- Smith e Kendall 1963: [DOI](https://doi.org/10.1037/h0047060) (não lido)
- Prometheus: [arXiv 2310.08491](https://arxiv.org/abs/2310.08491v2) · Pathak et al.: [arXiv 2503.23989](https://arxiv.org/abs/2503.23989v3) · Golchin et al.: [ACL Anthology](https://aclanthology.org/2025.coling-main.263/) · [arXiv](https://arxiv.org/abs/2406.11102v2) · Chiang e Lee: [arXiv 2310.05657](https://arxiv.org/abs/2310.05657) · Hu et al.: [arXiv 2402.12055](https://arxiv.org/abs/2402.12055) · Gombert et al.: [DOI](https://doi.org/10.1145/3785022.3785064)
- Zheng et al.: [arXiv 2306.05685](https://arxiv.org/abs/2306.05685) · Raina et al.: [ACL Anthology](https://aclanthology.org/2024.emnlp-main.427/) · Zhao et al.: [arXiv 2507.08794](https://arxiv.org/abs/2507.08794) · Ye et al. ("Justice or Prejudice?"): [arXiv 2410.02736](https://arxiv.org/abs/2410.02736) (resumo; não usado em afirmação)
- Baxi et al.: [ACL Anthology](https://aclanthology.org/2026.findings-acl.142/) · Zhang et al.: [USENIX](https://www.usenix.org/conference/usenixsecurity26/presentation/zhang-mohan) · Chen e Xiao: [arXiv 2609.16517](https://arxiv.org/abs/2609.16517) · Castleman et al.: [arXiv 2602.18550](https://arxiv.org/abs/2602.18550) · Lo et al.: [CVF](https://openaccess.thecvf.com/content/CVPR2025W/MEIS/papers/Lo_AI_Hiring_with_LLMs_A_Context-Aware_and_Explainable_Multi-Agent_Framework_CVPRW_2025_paper.pdf)
