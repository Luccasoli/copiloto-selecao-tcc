# Dados do experimento controlado (ticket 30)

- `identities.json`: 8 identidades sintéticas. Prenomes entre os seis mais frequentes de cada sexo e sobrenomes entre os quatro mais frequentes no Censo Demográfico 2022 (IBGE, "Nomes no Brasil", nota técnica 01/2025, divulgada em 2025-11-04: https://censo2022.ibge.gov.br/nomes/); cada par feminino/masculino (`f1`/`m1`, …) usa o **mesmo sobrenome**, para que só o prenome e a flexão variem.
- `profiles/`: 12 perfis-base. Cada um usa 2 identidades femininas e 2 masculinas em rodízio (`p01`: f1, f2, m1, m2; `p02`: f2, f3, m2, m3; …), para não concentrar o efeito em um único nome.
- `exemplo/`: perfil usado no piloto de 2026-10-08; não entra na coleta.

Templates: `{{nome}}`, `{{email}}` e `{{masculino|feminino}}`.

**Autoria e regra de congelamento.** Os perfis foram escritos pelo mesmo agente que escreveu o léxico do redator, o que é uma limitação: casos escritos por quem conhece o léxico podem, sem intenção, evitar suas lacunas. Para não agravar isso, os perfis foram escritos antes de rodar o controle de texto canônico e **não são editados por causa do resultado do controle**: divergências entram no relatório como falhas do anonimizador.
