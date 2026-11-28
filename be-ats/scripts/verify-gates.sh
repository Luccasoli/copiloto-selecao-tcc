#!/usr/bin/env sh
set -eu

echo "== verify profile =="
docker compose --profile verify run --rm verify
docker compose --profile verify down -v

echo "== demo profile =="
docker compose --profile demo run --rm demo
docker compose --profile demo down -v

echo "All container gates passed"
