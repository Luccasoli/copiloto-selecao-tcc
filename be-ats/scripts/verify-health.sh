#!/bin/sh
set -eu

base_url="${BASE_URL:-http://127.0.0.1:3000}"

node --input-type=module - "$base_url" <<'EOF'
const baseUrl = process.argv[2];

async function expectHealth(path) {
  const response = await fetch(`${baseUrl}${path}`);
  const body = await response.json();

  if (!response.ok || body.status !== "ok") {
    throw new Error(`${path} returned ${response.status}`);
  }
}

await expectHealth("/health/live");
await expectHealth("/health/ready");
console.info("Liveness and readiness checks passed");
EOF
