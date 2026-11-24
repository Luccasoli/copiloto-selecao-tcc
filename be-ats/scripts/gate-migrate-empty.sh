#!/usr/bin/env sh
set -eu

echo "Applying migrations to an empty database gate..."
npm run db:migrate
echo "Empty-database migration gate passed"
