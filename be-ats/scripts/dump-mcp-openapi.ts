import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildMcpOpenApiDocument } from "../src/adapters/mcp/openapi.js";

const here = dirname(fileURLToPath(import.meta.url));
const outPath = join(here, "..", "openapi-mcp.json");
const document = buildMcpOpenApiDocument();
writeFileSync(outPath, `${JSON.stringify(document, null, 2)}\n`);
process.stdout.write(`${outPath}\n`);
