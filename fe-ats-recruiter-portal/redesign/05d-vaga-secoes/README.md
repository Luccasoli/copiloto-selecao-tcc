# Etapa 5d: resumo e seções da vaga (e do modelo)

## O que mudou

- **Cabeçalho da vaga:** "← Vagas", título de 22 px, status como ponto, "N/9 seções completas". Ações com
  hierarquia (D2): a principal é sólida e depende do status (**Inscrições (N)** se aberta, **Abrir vaga** se
  rascunho, **Reabrir vaga** se fechada); Duplicar e Salvar como modelo ficam discretos; Fechar vaga contornado.
  "Assistente" virou "Continuar no assistente" (rascunho).
- **Navegação das seções:** primeiro item **Resumo**; em 1440, lista lateral fixa ao rolar; em 390, faixa horizontal
  de botões em vez de 9 linhas empilhadas.
- **Resumo (antes "Visão geral"):** sem repetir as 9 seções (D1). Cartão **Preenchimento** com barra de progresso e
  só as seções pendentes, cada uma com o que falta em português ("Falta: moeda, salário mínimo…", antes
  `currency, salaryMin…`); cartão **Resumo da vaga** com departamento, vínculo, senioridade, vagas, modo de trabalho,
  remuneração formatada em R$, gestor(a), etapas, critérios e perguntas.
- **Aviso de rascunho** em uma frase (a lista de pendências fica no Resumo).
- **Seções:** rótulo "Seção N de 9" sem caixa alta; formulário em cartão; aviso "Alterações não salvas" no topo;
  **Salvar seção fixo no rodapé** do formulário enquanto ele está na tela.
- **Valores em português nos selects** (D3): Tempo integral, Sênior, Híbrido, Mensal, Texto livre… O valor gravado
  continua o mesmo (`full_time`, `senior`…). Textos "abrir o Job" / "materializar um Job" em português.
- **Modelo** (`/job-templates/:id`): mesmo cabeçalho, navegação e cartão de Preenchimento (`SectionProgress`, compartilhado).

## O que não mudou

Rotas, comandos (abrir, fechar, reabrir, duplicar, salvar como modelo, criar vaga a partir do modelo, salvar seção),
validações e o bloqueio de saída com alterações não salvas.

## Testes

- Unitários: 196 passando. Ajustados `SectionEditor.test.tsx` e `TemplateSectionEditor.test.tsx`, que escolhiam as
  opções pelo texto cru ("full_time" → "Tempo integral" etc.); o valor enviado verificado no teste é o mesmo.
- e2e `jobs-materialization` (inclui Duplicar vaga): 3/3 passando; banco restaurado depois.

## Pior caso

A vaga em rascunho do seed é o pior caso natural (7 de 9 seções pendentes, nada preenchido): Resumo lista as 7 com o
que falta e o resumo mostra "Não preenchido". Título longo quebra em várias linhas (`break-words`).
