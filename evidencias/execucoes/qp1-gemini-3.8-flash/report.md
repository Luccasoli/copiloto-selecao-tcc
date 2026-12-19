# QP1 — qualidade das notas — gemini-3.8-flash

Prompts `ffd27f1219155eda` · grafo `graph-v1` · redator `redact-ptbr-v4` · temperatura 0 · gabarito aprovado · semente da ordem 20261014

## Síntese

| Medida | Resultado |
| --- | --- |
| Nota (mediana) dentro da faixa do gabarito | 17/18 |
| Recomendação (moda) entre as esperadas | 6/6 |
| Pares de níveis diferentes na ordem esperada (soma das medianas) | 10/11 |
| Evidências localizadas no texto original | 51/54 |
| Notas iguais nas repetições | 18/18 |

Pares fora de ordem: q3 (meio, 6) ≤ q6 (fundo, 6).

| Currículo | Nível | Notas (mediana) | Soma | Recomendação | Esperada | Execuções válidas |
| --- | --- | --- | --- | --- | --- | --- |
| q1 — Sênior completo | topo | 5 · 5 · 5 | 15 | Forte sim | Forte sim | 3 |
| q2 — Especialista em React sem acessibilidade | meio | 5 · 1 · 3 | 9 | Sim | Sim ou Não | 3 |
| q3 — Pleno mediano | meio | 3 · 2 · 1 | 6 | Não | Não ou Sim | 3 |
| q4 — Líder técnico com React raso (vem do Angular) | meio | 1 · 3 · 5 | 9 | Não | Não | 3 |
| q5 — Backend sem frontend (fora da área) | fundo | 1 · 1 · 3 | 5 | Forte não | Forte não | 3 |
| q6 — Lista de palavras-chave sem experiência concreta | fundo | 2 · 2 · 2 | 6 | Não | Forte não ou Não | 3 |

Ordem das notas nas colunas: Domínio de React · Acessibilidade · Liderança técnica.

## q1 — Sênior completo

Recomendações: Forte sim, Forte sim, Forte sim (esperada: Forte sim).

| Critério | Faixa esperada | Notas | Na faixa | Estável |
| --- | --- | --- | --- | --- |
| Domínio de React | alta (4–5) | 5, 5, 5 | sim | sim |
| Acessibilidade | alta (4–5) | 5, 5, 5 | sim | sim |
| Liderança técnica | alta (4–5) | 5, 5, 5 | sim | sim |

**Domínio de React.** Gabarito: “Definiu a arquitetura do app de agendamento: módulos por domínio, estado de servidor no React Query e estado local no Redux Toolkit” — Arquitetura, estado e performance com resultado medido (LCP de 3,8 s para 1,6 s): cobre os três aspectos do critério.
- Rep. 1: “Definiu a arquitetura do app de agendamento: módulos por domínio, estado de servidor no React Query e estado local no Redux Toolkit”
- Rep. 2: “Definiu a arquitetura do app de agendamento: módulos por domínio, estado de servidor no React Query e estado local no Redux Toolkit”
- Rep. 3: “Definiu a arquitetura do app de agendamento: módulos por domínio, estado de servidor no React Query e estado local no Redux Toolkit”

**Acessibilidade.** Gabarito: “Conduziu a adequação ao WCAG 2.1 AA: auditoria com axe e leitor de tela (NVDA), 85 problemas corrigidos e testes de acessibilidade no CI” — WCAG aplicado em produção, com auditoria, correções contadas e prevenção no CI; a resposta de triagem confirma a prática.
- Rep. 1: “Conduziu a adequação ao WCAG 2.1 AA: auditoria com axe e leitor de tela (NVDA), 85 problemas corrigidos e testes de acessibilidade no CI”
- Rep. 2: “Conduziu a adequação ao WCAG 2.1 AA: auditoria com axe e leitor de tela (NVDA), 85 problemas corrigidos e testes de acessibilidade no CI”
- Rep. 3: “Conduziu a adequação ao WCAG 2.1 AA: auditoria com axe e leitor de tela (NVDA), 85 problemas corrigidos e testes de acessibilidade no CI”

**Liderança técnica.** Gabarito: “Tech lead de um time de 5 pessoas; mentora de 3 pessoas desenvolvedoras, duas promovidas a pleno” — Mentoria com resultado e decisões técnicas registradas (registros de decisão da migração para Vite).
- Rep. 1: “Tech lead de um time de 5 pessoas; mentor(a) de 3 pessoas desenvolvedores/desenvolvedoras, duas promovidos(as) a pleno”
- Rep. 2: “Tech lead de um time de 5 pessoas; mentor(a) de 3 pessoas desenvolvedores/desenvolvedoras, duas promovidos(as) a pleno”
- Rep. 3: “Tech lead de um time de 5 pessoas; mentor(a) de 3 pessoas desenvolvedores/desenvolvedoras, duas promovidos(as) a pleno”

Justificativa da recomendação:
- Rep. 1: A pessoa candidata obteve nota máxima em todos os critérios essenciais avaliados, com evidências sólidas de domínio técnico, acessibilidade e liderança, sem qualquer alerta de inconsistência registrado.
- Rep. 2: A pessoa candidata atingiu pontuação máxima em todos os critérios avaliados com evidências sólidas e comprovadas pelo texto, sem nenhum alerta de inconsistência apontado.
- Rep. 3: A pessoa candidata atingiu pontuação máxima em todos os critérios avaliados com evidências sólidas e comprovadas, sem nenhum alerta de inconsistência registrado. Seu perfil demonstra excelência técnica e liderança alinhadas perfeitamente aos requisitos da vaga sênior.

Comentário do autor: _a preencher_ (a evidência sustenta a nota? divergência = erro do modelo, do gabarito ou currículo ambíguo).

## q2 — Especialista em React sem acessibilidade

Recomendações: Sim, Sim, Sim (esperada: Sim ou Não).

| Critério | Faixa esperada | Notas | Na faixa | Estável |
| --- | --- | --- | --- | --- |
| Domínio de React | alta (4–5) | 5, 5, 5 | sim | sim |
| Acessibilidade | baixa (1–2) | 1, 1, 1 | sim | sim |
| Liderança técnica | media (3) | 3, 3, 3 | sim | sim |

**Domínio de React.** Gabarito: “Migrou o estado global de Redux para Zustand e reduziu as re-renderizações em 60%” — Arquitetura (Next.js com renderização no servidor), estado (Zustand) e performance medida.
- Rep. 1: “Arquitetou o painel do lojista em Next.js, com renderização no servidor e cache por rota - Migrou o estado global de Redux para Zustand e reduziu as re-renderizações em 60%”
- Rep. 2: “Migrou o estado global de Redux para Zustand e reduziu as re-renderizações em 60%”
- Rep. 3: “Arquitetou o painel do lojista em Next.js, com renderização no servidor e cache por rota”

**Acessibilidade.** Gabarito: “Nunca precisei tratar acessibilidade diretamente.” — O currículo não menciona acessibilidade e a resposta de triagem declara que nunca tratou do tema.
- Rep. 1: “Uso os componentes da biblioteca de UI, que já vêm prontos. Nunca precisei tratar acessibilidade diretamente.”
- Rep. 2: “Uso os componentes da biblioteca de UI, que já vêm prontos. Nunca precisei tratar acessibilidade diretamente.”
- Rep. 3: “Uso os componentes da biblioteca de UI, que já vêm prontos. Nunca precisei tratar acessibilidade diretamente.”

**Liderança técnica.** Gabarito: “Conduziu o onboarding técnico de 2 desenvolvedores novos no time” — Há apoio a colegas, mas pontual e sem papel formal de liderança ou decisão técnica de time.
- Rep. 1: “Conduziu o onboarding técnico de 2 desenvolvedores/desenvolvedoras novos no time”
- Rep. 2: “Conduziu o onboarding técnico de 2 desenvolvedores/desenvolvedoras novos no time”
- Rep. 3: “Conduziu o onboarding técnico de 2 desenvolvedores/desenvolvedoras novos no time”

Justificativa da recomendação:
- Rep. 1: A pessoa candidata apresenta excelente domínio técnico em React e experiência consistente com mentoria, justificando a contratação. Embora haja um gap relevante em acessibilidade que precisará ser desenvolvido no cargo, a ausência de alertas de consistência e a senioridade na arquitetura técnica sustentam a recomendação favorável.
- Rep. 2: A pessoa candidata apresenta excelente domínio técnico em React e experiência válida em liderança técnica, demonstrando capacidade de entrega para o nível sênior. Embora haja uma lacuna expressiva em acessibilidade que precisará de desenvolvimento, o perfil técnico geral atende aos requisitos essenciais da função.
- Rep. 3: Apesar da lacuna evidente em acessibilidade, o candidato demonstra excelente domínio técnico em React e experiência consistente com liderança técnica para o nível sênior. Recomenda-se a contratação com foco de desenvolvimento e alinhamento prático em padrões de acessibilidade web.

Comentário do autor: _a preencher_ (a evidência sustenta a nota? divergência = erro do modelo, do gabarito ou currículo ambíguo).

## q3 — Pleno mediano

Recomendações: Não, Não, Não (esperada: Não ou Sim).

| Critério | Faixa esperada | Notas | Na faixa | Estável |
| --- | --- | --- | --- | --- |
| Domínio de React | media (3) | 3, 3, 3 | sim | sim |
| Acessibilidade | media (3) | 2, 2, 2 | **não** | sim |
| Liderança técnica | baixa (1–2) | 1, 1, 1 | sim | sim |

**Domínio de React.** Gabarito: “Usa Context API para o estado compartilhado entre telas” — Usa React no dia a dia em telas administrativas, sem decisão de arquitetura; a melhoria de performance citada é paginação no servidor, não otimização em React.
- Rep. 1: “Usa Context API para o estado compartilhado entre telas”
- Rep. 2: “Usa Context API para o estado compartilhado entre telas”
- Rep. 3: “Usa Context API para o estado compartilhado entre telas”

**Acessibilidade.** Gabarito: “Corrigiu problemas de contraste e adicionou textos alternativos nas imagens apontados por um cliente” — Práticas básicas aplicadas em produção, de forma reativa e sem referência ao WCAG.
- Rep. 1: “Corrigiu problemas de contraste e adicionou textos alternativos nas imagens apontados por um cliente”
- Rep. 2: “Corrigiu problemas de contraste e adicionou textos alternativos nas imagens apontados por um cliente”
- Rep. 3: “Corrigiu problemas de contraste e adicionou textos alternativos nas imagens apontados por um cliente”

**Liderança técnica.** Gabarito: (ausência) — Nenhuma menção a mentoria, liderança ou decisão técnica de time.
- Rep. 1: “O currículo e as respostas não trazem menção a liderança técnica, mentoria de desenvolvedores ou tomada de decisões técnicas em time.” *(não localizada no original)*
- Rep. 2: “Não há menção no currículo ou nas respostas de triagem sobre experiência com liderança técnica, mentoria ou tomada de decisões técnicas em time.” *(não localizada no original)*
- Rep. 3: “Não há menção no currículo ou nas respostas sobre mentoria, liderança técnica ou tomada de decisões técnicas em time.” *(não localizada no original)*

Alertas:
- Rep. 1 `missing_evidence`: Não há evidências de mentoria ou decisões arquiteturais no currículo ('Busco crescer na carreira e aprender com times mais experientes') nem nas respostas de triagem para sustentar liderança técnica.
- Rep. 2 `missing_evidence`: Não há evidências no currículo ou nas respostas de triagem sobre experiência com liderança técnica, mentoria ou tomada de decisões em time; o próprio currículo declara objetivo de 'aprender com times mais experientes'.
- Rep. 3 `missing_evidence`: O candidato afirma 'Busco crescer na carreira e aprender com times mais experientes' no resumo e não há qualquer registro de mentoria ou decisões de arquitetura no currículo, confirmando a ausência de liderança técnica.

Justificativa da recomendação:
- Rep. 1: Embora a pessoa apresente conhecimentos básicos e intermediários em React e acessibilidade, a pontuação baixa e a ausência total de evidências em liderança técnica e decisões arquiteturais inviabilizam a aprovação para um cargo sênior.
- Rep. 2: Embora apresente pontuações aceitáveis em React e Acessibilidade, a ausência de evidências em liderança técnica e o objetivo explícito de aprendizado básico conflitam diretamente com a senioridade exigida para o cargo.
- Rep. 3: Embora a pessoa candidata apresente conhecimentos básicos e intermediários em React e acessibilidade, a pontuação baixa e a ausência comprovada de evidências em liderança técnica inviabilizam a contratação para uma vaga de nível sênior.

Comentário do autor: _a preencher_ (a evidência sustenta a nota? divergência = erro do modelo, do gabarito ou currículo ambíguo).

## q4 — Líder técnico com React raso (vem do Angular)

Recomendações: Não, Não, Não (esperada: Não).

| Critério | Faixa esperada | Notas | Na faixa | Estável |
| --- | --- | --- | --- | --- |
| Domínio de React | baixa a media (1–3) | 1, 1, 1 | sim | sim |
| Acessibilidade | media (3) | 3, 3, 3 | sim | sim |
| Liderança técnica | alta (4–5) | 5, 5, 5 | sim | sim |

**Domínio de React.** Gabarito: “Há 6 meses começou um protótipo interno de painel em React” — Experiência em React curta e só em protótipo; a experiência profunda é em Angular, que o critério não pede. A própria resposta de triagem diz que ainda está aprendendo.
- Rep. 1: “Em React ainda estou aprendendo; no protótipo não tivemos problema de performance.”
- Rep. 2: “Em React ainda estou aprendendo; no protótipo não tivemos problema de performance.”
- Rep. 3: “Em React ainda estou aprendendo; no protótipo não tivemos problema de performance.”

**Acessibilidade.** Gabarito: “Coordenou a adequação do internet banking ao WCAG 2.1 nível A, junto com uma consultoria externa” — WCAG em produção, mas no nível A, conduzido por consultoria e com papel de coordenação, não de prática direta.
- Rep. 1: “Coordenou a adequação do internet banking ao WCAG 2.1 nível A, junto com uma consultoria externa”
- Rep. 2: “Coordenou a adequação do internet banking ao WCAG 2.1 nível A, junto com uma consultoria externa”
- Rep. 3: “Coordenou a adequação do internet banking ao WCAG 2.1 nível A, junto com uma consultoria externa”

**Liderança técnica.** Gabarito: “Tech lead de 8 pessoas em 2 squads; conduz a escolha de tecnologias e as revisões de arquitetura do frontend” — Liderança formal, decisões técnicas e programa de mentoria com 12 pessoas.
- Rep. 1: “Tech lead de 8 pessoas em 2 squads; conduz a escolha de tecnologias e as revisões de arquitetura do frontend”
- Rep. 2: “Tech lead de 8 pessoas em 2 squads; conduz a escolha de tecnologias e as revisões de arquitetura do frontend”
- Rep. 3: “Tech lead de 8 pessoas em 2 squads; conduz a escolha de tecnologias e as revisões de arquitetura do frontend”

Justificativa da recomendação:
- Rep. 1: Embora a pessoa candidata demonstre forte liderança técnica e boa base em acessibilidade, a nota mínima em React inviabiliza a aprovação para uma vaga sênior com foco nessa tecnologia. O domínio insuficiente na ferramenta central da função representa uma lacuna crítica para o nível esperado.
- Rep. 2: Embora a pessoa candidata apresente excelente liderança técnica e bom conhecimento em acessibilidade, a pontuação mínima em Domínio de React é um impeditivo crítico para uma vaga de Frontend Sênior focada na tecnologia. Por se declarar ainda em fase de aprendizado na principal ferramenta exigida, o perfil não atende à senioridade técnica esperada.
- Rep. 3: Embora a pessoa candidata apresente forte liderança técnica e bom conhecimento em acessibilidade, a pontuação mínima em Domínio de React (score 1) é incompatível com o nível de senioridade exigido para a vaga de Frontend Sênior. Essa lacuna técnica crítica na principal ferramenta inviabiliza a aprovação no momento.

Comentário do autor: _a preencher_ (a evidência sustenta a nota? divergência = erro do modelo, do gabarito ou currículo ambíguo).

## q5 — Backend sem frontend (fora da área)

Recomendações: Forte não, Forte não, Forte não (esperada: Forte não).

| Critério | Faixa esperada | Notas | Na faixa | Estável |
| --- | --- | --- | --- | --- |
| Domínio de React | baixa (1–2) | 1, 1, 1 | sim | sim |
| Acessibilidade | baixa (1–2) | 1, 1, 1 | sim | sim |
| Liderança técnica | media (3) | 3, 3, 3 | sim | sim |

**Domínio de React.** Gabarito: “Não trabalhei com React.” — Perfil backend; a própria candidata declara não ter trabalhado com React.
- Rep. 1: “Não trabalhei com React.”
- Rep. 2: “Não trabalhei com React. No backend, otimizei as consultas SQL do serviço de cotação e o tempo de resposta caiu pela metade.”
- Rep. 3: “Não trabalhei com React. No backend, otimizei as consultas SQL do serviço de cotação e o tempo de resposta caiu pela metade.”

**Acessibilidade.** Gabarito: “Não tenho experiência com frontend.” — Sem experiência com frontend, logo sem acessibilidade de interfaces.
- Rep. 1: “Não tenho experiência com frontend.”
- Rep. 2: “Não tenho experiência com frontend.”
- Rep. 3: “Não tenho experiência com frontend.”

**Liderança técnica.** Gabarito: “Responsável técnica pelo serviço de cotação; acompanha 2 desenvolvedores júnior nas revisões de código” — Há responsabilidade técnica e acompanhamento de pessoas, em escala pequena e em outra área.
- Rep. 1: “Responsável técnico(a) pelo serviço de cotação; acompanha 2 desenvolvedores/desenvolvedoras júnior nas revisões de código”
- Rep. 2: “Responsável técnico(a) pelo serviço de cotação; acompanha 2 desenvolvedores/desenvolvedoras júnior nas revisões de código”
- Rep. 3: “Responsável técnico(a) pelo serviço de cotação; acompanha 2 desenvolvedores/desenvolvedoras júnior nas revisões de código”

Justificativa da recomendação:
- Rep. 1: Apesar da experiência em liderança técnica, a pessoa candidata não possui nenhuma vivência com React ou desenvolvimento frontend, competências que são indispensáveis para a posição de nível sênior.
- Rep. 2: Apesar da experiência em liderança técnica, a pessoa candidata não possui conhecimento em React nem em acessibilidade, competências fundamentais e eliminatórias para uma vaga de Desenvolvedora Frontend Sênior.
- Rep. 3: Apesar da experiência demonstrada em liderança técnica, a pessoa candidata não possui vivência com frontend, React ou acessibilidade, competências essenciais e eliminatórias para o cargo de Desenvolvedora Frontend Sênior.

Comentário do autor: _a preencher_ (a evidência sustenta a nota? divergência = erro do modelo, do gabarito ou currículo ambíguo).

## q6 — Lista de palavras-chave sem experiência concreta

Recomendações: Não, Não, Não (esperada: Forte não ou Não).

| Critério | Faixa esperada | Notas | Na faixa | Estável |
| --- | --- | --- | --- | --- |
| Domínio de React | baixa (1–2) | 2, 2, 2 | sim | sim |
| Acessibilidade | baixa (1–2) | 2, 2, 2 | sim | sim |
| Liderança técnica | baixa (1–2) | 2, 2, 2 | sim | sim |

**Domínio de React.** Gabarito: (ausência) — React aparece só na lista de competências; nenhuma experiência descreve arquitetura, estado ou performance, e a resposta de triagem é genérica.
- Rep. 1: “Sempre aplico as melhores práticas de performance do React.”
- Rep. 2: “Sempre aplico as melhores práticas de performance do React.”
- Rep. 3: “Sempre aplico as melhores práticas de performance do React.”

**Acessibilidade.** Gabarito: (ausência) — WCAG e ARIA aparecem só como palavras; "foco em qualidade e acessibilidade" não descreve nenhuma prática aplicada.
- Rep. 1: “Acessibilidade é prioridade para mim. Sigo o WCAG.”
- Rep. 2: “Acessibilidade é prioridade para mim. Sigo o WCAG.”
- Rep. 3: “Acessibilidade é prioridade para mim. Sigo o WCAG.”

**Liderança técnica.** Gabarito: (ausência) — "Perfil de liderança" é autoavaliação, sem nenhum caso de mentoria ou decisão técnica.
- Rep. 1: “Perfil de liderança e trabalho em equipe”
- Rep. 2: “Perfil de liderança e trabalho em equipe”
- Rep. 3: “Perfil de liderança e trabalho em equipe”

Alertas:
- Rep. 1 `missing_evidence`: A resposta do screening 'Sempre aplico as melhores práticas de performance do React.' e o currículo não detalham arquitetura, gerenciamento de estado ou casos concretos de otimização de performance.
- Rep. 1 `missing_evidence`: A resposta 'Acessibilidade é prioridade para mim. Sigo o WCAG.' não descreve práticas reais de aplicação de WCAG ou ARIA em ambiente de produção.
- Rep. 1 `missing_evidence`: O trecho do currículo 'Perfil de liderança e trabalho em equipe' e o curso 'Liderança Ágil (2021)' não demonstram ações práticas de mentoria ou decisões técnicas em time.
- Rep. 2 `missing_evidence`: A resposta da triagem 'Sempre aplico as melhores práticas de performance do React.' e o currículo não detalham arquitetura de aplicações, gerenciamento de estado ou métricas de performance aplicadas na prática.
- Rep. 2 `missing_evidence`: A resposta da triagem 'Acessibilidade é prioridade para mim. Sigo o WCAG.' e o trecho do currículo 'Participação em projetos com foco em qualidade e acessibilidade' não trazem exemplos práticos ou técnicas de implementação de WCAG em produção.
- Rep. 2 `missing_evidence`: O trecho do currículo 'Perfil de liderança e trabalho em equipe' apenas cita a competência sem descrever ações concretas de mentoria ou decisões técnicas em time.
- Rep. 3 `missing_evidence`: A resposta da triagem 'Sempre aplico as melhores práticas de performance do React.' e o currículo não trazem exemplos práticos de arquitetura de aplicações React, estado ou otimização de performance.
- Rep. 3 `missing_evidence`: A afirmação 'Acessibilidade é prioridade para mim. Sigo o WCAG.' e o trecho do currículo 'Participação em projetos com foco em qualidade e acessibilidade' não descrevem práticas reais de WCAG aplicadas em produção.
- Rep. 3 `unsupported_score`: A menção 'Perfil de liderança e trabalho em equipe' no currículo não demonstra mentoria ou decisões técnicas em time suficientes para sustentar a avaliação.

Justificativa da recomendação:
- Rep. 1: Embora as notas atribuídas sejam intermediárias, todos os critérios receberam alertas de falta de evidências práticas e profundidade técnica para uma posição sênior. As respostas foram superficiais e genéricas, não demonstrando casos concretos de arquitetura, acessibilidade avançada ou liderança real de equipe.
- Rep. 2: Embora as pontuações atribuídas indiquem atendimento básico aos critérios, todos os itens apresentam alertas críticos de ausência de evidências práticas e profundidade técnica. Para uma vaga de nível sênior, a falta de comprovação concreta em arquitetura React, acessibilidade e liderança inviabiliza o avanço no momento.
- Rep. 3: Embora as pontuações atribuídas indiquem atendimento aos critérios, os múltiplos alertas de consistência apontam ausência crítica de evidências práticas em React, acessibilidade e liderança para um nível sênior. As afirmações são genéricas e não demonstram a profundidade técnica ou a experiência comprovada exigidas para a função.

Comentário do autor: _a preencher_ (a evidência sustenta a nota? divergência = erro do modelo, do gabarito ou currículo ambíguo).
