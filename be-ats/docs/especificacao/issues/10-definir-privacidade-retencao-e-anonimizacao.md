# Definir privacidade, retenção e anonimização

Type: `grilling`
Status: `resolved`
Blocked by: 04, 06, 07

## Question

Quais dados pessoais e textos sensíveis o ATS preserva, quem pode consultá-los, por quanto tempo permanecem identificáveis e como anonimização ou restrição de acesso convivem com identidades, referências e históricos imutáveis?

## Answer

### Limite de uso

- O backend-base destina-se exclusivamente a desenvolvimento, demonstração e experimentos acadêmicos com dados sintéticos. Ele não é adequado ao tratamento de dados pessoais reais nem pretende implementar conformidade regulatória.
- Essa restrição é operacional e documental. O sistema não tenta inferir se nomes, e-mails ou textos correspondem a pessoas reais, pois não existe validação confiável para isso.
- A documentação e os dados de demonstração devem declarar explicitamente esse limite e usar somente identidades e conteúdos fictícios.

### Preservação e limpeza

- Candidates, Resume Snapshots, Applications, Evaluations, evidências, comentários, Interview Records, participantes, Application Notes, Application Decisions e seus históricos permanecem identificáveis e são preservados sem prazo automático enquanto o ambiente existir.
- Não há comando, rota ou store para anonimização, exclusão seletiva ou expiração desses registros. As identidades, referências e tabelas imutáveis definidas nos tickets anteriores permanecem inalteradas.
- A única limpeza suportada é o reset integral do ambiente descartável, que remove todo o banco e permite recriá-lo a partir das migrações e do seed sintético. Atendimento a titulares, retenção regulatória e anonimização de dados reais ficam fora do escopo.

### Acesso e minimização de cópias

- Recruiters ativos conservam o acesso integral já definido. Não são introduzidos papéis adicionais nem restrições por campo.
- Automações só consultam dados por operações presentes em sua allowlist; delegação não amplia esse acesso. Tokens, hashes e demais credenciais nunca são expostos.
- Auditoria e logs operacionais não copiam nome, e-mail, Resume Snapshot, notas, evidências, comentários, resumos, justificativas nem outros textos livres. Registram apenas IDs, nomes estáveis de operações, resultados e metadados técnicos necessários.
- Os registros de domínio continuam sendo a fonte única dos conteúdos sensíveis, acessíveis somente pelas consultas autenticadas e autorizadas já especificadas.

### Dados temporários

- Resultados idempotentes podem conter uma cópia temporária da resposta original para permitir replay fiel durante a garantia de 24 horas.
- Uma rotina automática remove os registros de idempotência após essa janela. Sua remoção não altera os registros permanentes do domínio nem a trilha de auditoria.
