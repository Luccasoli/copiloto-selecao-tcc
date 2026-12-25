# Deploy no Heroku

O ATS, o copiloto, os dois portais e o Caddy rodam num contêiner só, num dyno Eco (512 MB). O banco é o Postgres do Heroku. Cabe no crédito do Heroku for GitHub Students: dyno Eco (US$ 5) e Postgres Essential-0 (US$ 5), US$ 10 dos US$ 13 por mês.

> Só dados sintéticos. O nível gratuito do Gemini usa os dados para melhorar os produtos do Google.

## Por que um contêiner só

O Heroku não tem rede privada entre apps. Em apps separados, o endpoint de chat do copiloto (que não tem login) ficaria aberto na internet e qualquer pessoa gastaria a cota do Gemini. Aqui, só o Caddy escuta em `$PORT`; o ATS (3000), o copiloto (3002) e os portais (5173 e 5174) ficam em `127.0.0.1` dentro do dyno.

O Caddy separa os portais pelo endereço (`RECRUITER_HOST` e `CANDIDATE_HOST`) e pede senha. A API manda `Authorization: Bearer`, que tomaria o lugar da senha do navegador; por isso a senha vale para as páginas, que entregam um cookie, e `/api` e `/selection-copilot` só respondem a quem tem esse cookie.

## Arquivos

| Arquivo | Papel |
| --- | --- |
| `heroku.yml` | Build com o `Dockerfile.heroku` e migrações no release |
| `Dockerfile.heroku` | Monta os quatro serviços e copia o Caddy. Fica na raiz porque o Heroku usa a pasta do Dockerfile como contexto |
| `.dockerignore` | Deixa `node_modules`, `dist`, `.env` e `evidencias` fora do build |
| `deploy/heroku/start.sh` | Sobe os serviços; se um cair, o dyno reinicia |
| `deploy/heroku/Caddyfile` | Rotas por endereço, senha e cookie |

Os portais rodam com o srvx a partir do build do TanStack Start (`dist/server/server.js` e `dist/client`), em vez do `vite preview`. Medido localmente com limite de 512 MB e usuário sem privilégios: uns 225 MB no total.

## Passo a passo

1. Gere uma chave do Gemini no Google AI Studio, num projeto sem faturamento.
2. No painel do Heroku, em Billing, assine o plano Eco.
3. Na raiz deste repositório:

```bash
heroku login
heroku create NOME-DO-APP --stack container
heroku addons:create heroku-postgresql:essential-0
heroku config:set GEMINI_API_KEY=sua-chave \
  RECRUITER_HOST=ats.mesquita.app CANDIDATE_HOST=candidato.mesquita.app \
  BASIC_AUTH_USER=banca GATE_SECRET=$(openssl rand -hex 24) \
  BASIC_AUTH_HASH="$(docker run --rm caddy:2.10-alpine caddy hash-password --plaintext 'SUA-SENHA')"
git push heroku main          # o release roda as migrações
heroku ps:type web=eco
heroku run "cd /app/be-ats && PGSSLMODE=no-verify ./node_modules/.bin/tsx src/adapters/postgres/seed.ts"
```

4. Domínio:

```bash
heroku domains:add ats.mesquita.app
heroku domains:add candidato.mesquita.app
heroku certs:auto:enable
heroku domains               # mostra o destino de cada domínio
```

No registrador do domínio, crie dois registros CNAME (`ats` e `candidato`) apontando para os destinos que `heroku domains` mostrar.

5. Abra `https://ats.mesquita.app`, entre com o usuário `banca` e a senha, abra uma vaga e use o chat.

## Cuidados

- O que passar de US$ 13 no mês é cobrado no cartão: não crie outro app nem add-on pago.
- O dyno Eco dorme depois de 30 minutos sem acesso; a primeira visita leva alguns segundos. O Basic (US$ 7) não dorme, e o total vai a US$ 12.
- O Postgres Essential-0 aceita 20 conexões. O ATS e o copiloto abrem até 10 cada, o que basta para a demo.
- A chave do Gemini e a senha ficam só nas config vars do Heroku. Para mostrar só o ATS, sem modelo, use `heroku config:set COPILOT_LLM_ENABLED=false`.
- O código do candidato aparece em `heroku logs --tail`, porque o backend não manda email.
