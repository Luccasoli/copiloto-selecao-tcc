# Etapa 1: inventário

Capturas do portal do recrutador antes do redesign, com dados do seed do be-ats, em 1440 px e 390 px.
Scripts: [`../01-inventario.mjs`](../01-inventario.mjs) (telas e estados) e [`../01-fluxo.mjs`](../01-fluxo.mjs) (vídeo e cartões do chat).

```sh
node fe-ats-recruiter-portal/redesign/01-inventario.mjs          # todas as telas
node fe-ats-recruiter-portal/redesign/01-inventario.mjs 1        # só as que começam com "1"
node fe-ats-recruiter-portal/redesign/01-fluxo.mjs desktop       # vídeo, confirma no fim
node fe-ats-recruiter-portal/redesign/01-fluxo.mjs mobile --cards --no-confirm
```

Estados provocados com `page.route`: **carregando** segura a requisição para sempre; **erro** responde 500
(a captura espera 12 s porque o React Query tenta de novo antes de desistir).

## Telas (`src/routes`)

| Rota | Arquivo | O que é | Capturas |
| --- | --- | --- | --- |
| `/` | `index.tsx` | Redireciona para `/jobs` | — |
| `/jobs` | `jobs.index.tsx` | Lista de vagas com filtro por status e busca | 30, 31, 32 |
| `/jobs/:jobId` | `jobs.$jobId.tsx` + `jobs.$jobId.index.tsx` | Cabeçalho da vaga, ações, navegação das 9 seções e visão geral | 20, 23 |
| `/jobs/:jobId/:section` | `jobs.$jobId.$section.tsx` | Editor de uma seção da vaga (`SectionEditor`) | 21, 22 |
| `/jobs/:jobId/applications` | `jobs.$jobId.applications.tsx` | **Tela da vaga:** quadro por etapa + chat do copiloto de seleção | 10–14, 70–75, vídeo 80 |
| `/candidates` | `candidates.index.tsx` | Lista de candidatos, criar e editar em diálogo | 33 |
| `/applications` | `applications.index.tsx` | Lista clássica de inscrições (só dados oficiais) | 34, 35 |
| `/applications/:id` | `applications.$applicationId.tsx` | Detalhe da inscrição: decisões, mover etapa, currículo, triagem, avaliação oficial, histórico | 40, 41 |
| `/applications/new` | `applications.new.tsx` | Formulário de nova inscrição | 42 |
| `/job-templates` | `job-templates.index.tsx` | Lista de modelos de vaga | 50 |
| `/job-templates/:id` | `job-templates.$templateId.tsx` + `.index.tsx` | Visão geral do modelo | 51 |
| `/job-templates/:id/:section` | `job-templates.$templateId.$section.tsx` | Editor de seção do modelo | 52 |
| `/assistant` | `assistant.tsx` + `assistant.index.tsx` | Chat do copiloto de criar vaga (legado) | 60 |

`__root.tsx` monta o documento; `jobs.tsx`, `candidates.tsx`, `applications.tsx`, `job-templates.tsx` e `assistant.tsx` só envolvem as rotas filhas no `PortalShell`.

## Componentes de domínio (`src/components/ats`)

| Componente | Onde aparece | Papel |
| --- | --- | --- |
| `PortalShell` | todas as telas | Cabeçalho fixo com marca, navegação e seletor de recrutador |
| `StatusPill` | lista e cabeçalho da vaga | Selo do status da vaga (rascunho, aberta, fechada) |
| `ApplicationStatusPill` | quadro, lista e detalhe da inscrição | Selo do status da inscrição |
| `JobApplicationsBoard` | tela da vaga | Quadro com uma coluna por etapa e cartões de inscrição com "Usar no chat" |
| `SelectionChatPanel` | tela da vaga | Painel do copiloto: atalhos, mensagens, cartões, composer, modo expandido em diálogo |
| `EvaluationInsightCardView` | chat | **Cartão de avaliação do copiloto:** recomendação, notas, evidências, alertas, Confirmar e Descartar |
| `AuditCardView` | chat | **Cartão de auditoria de sensibilidade:** compara avaliação com identidade e às cegas |
| `ApplicationContextCardView` | chat | Cartão de contexto de uma inscrição (respostas de perguntas) |
| `ApplicationListCardView` | chat | Cartão da fila ("Inscritos desta vaga") |
| `AssistantComposer` | os dois chats | Campo de mensagem + Enviar |
| `assistantChromeUi` | os dois chats | Bolhas de mensagem e peças comuns |
| `assistantForms` | `/assistant` | Formulários embutidos do chat de criar vaga |
| `SectionEditor` / `TemplateSectionEditor` | seções de vaga e de modelo | Formulários das 9 seções |
| `section-form-shell` | editores de seção | Moldura comum (cartão + Salvar seção) |
| `ApplicationEvaluateForm` | detalhe da inscrição | Formulário "Registrar avaliação" (oficial, manual) |
| `ApplicationEvaluationsSection` | detalhe da inscrição | Lista de avaliações oficiais |
| `JobProcessAssistant` | **nenhum lugar** | Não é importado por nenhuma rota; parece código morto (fora do escopo, só registro) |

Primitivas em `src/components/ui`: o pacote completo do shadcn/ui (new-york). As telas usam poucas; vários
controles do domínio (atalhos do chat, botões do cartão) são `<button>` com classes soltas em vez de `Button`.

## Primeiras observações (detalhadas na etapa 2)

- **Erro vira vazio.** Com a API respondendo 500, a tela da vaga mostra "Nenhuma inscrição ainda." (13) e a lista
  de vagas mostra "Nenhuma vaga corresponde aos filtros." (32). Não há estado de erro.
- **Carregando** é só o texto "Carregando inscrições…" centralizado (12); a lista de vagas não tem estado próprio (31).
- **Tela da vaga:** título e selo "ABERTA" repetidos em dois níveis (10); a terceira coluna do quadro ("Oferta")
  é cortada pelo painel do chat; o fundo em gradiente termina na altura da janela e deixa uma faixa lisa embaixo.
- **390 px:** a navegação some (não há menu); na lista de vagas a coluna com "Abrir" e "Board" desaparece (30);
  o campo de busca fica desalinhado à direita.
- **Cartão de avaliação:** o rótulo "Insight" e "Ainda não é avaliação oficial" são texto de 10–11 px; o botão
  Confirmar é preto, fora da paleta verde do resto do portal.

## Sobre as capturas

As capturas brutas desta etapa não são versionadas (peso). Os pares de antes e depois das etapas 4 e 5 trazem o
"antes" de cada tela; para refazer tudo, rode `01-inventario.mjs` e `01-fluxo.mjs` com o banco no estado do seed.
