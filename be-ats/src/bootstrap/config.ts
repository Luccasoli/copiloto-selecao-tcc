import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";

const environmentSchema = Type.Object(
  {
    DATABASE_URL: Type.String({ minLength: 1 }),
    HOST: Type.Optional(Type.String({ minLength: 1 })),
    PORT: Type.Optional(Type.String({ pattern: "^[0-9]+$" })),
    SHUTDOWN_GRACE_MS: Type.Optional(Type.String({ pattern: "^[0-9]+$" })),
  },
  { additionalProperties: true },
);

export interface RuntimeConfig {
  databaseUrl: string;
  host: string;
  port: number;
  shutdownGraceMs: number;
}

export class ConfigurationError extends Error {
  public override readonly name = "ConfigurationError";
}

export function loadRuntimeConfig(
  environment: NodeJS.ProcessEnv,
): RuntimeConfig {
  if (!Value.Check(environmentSchema, environment)) {
    const variables = [...Value.Errors(environmentSchema, environment)]
      .map((error) => error.path.slice(1))
      .filter(Boolean)
      .join(", ");
    throw new ConfigurationError(
      `Invalid runtime configuration: ${variables || "environment"}`,
    );
  }

  assertPostgresUrl(environment.DATABASE_URL);

  const port = parseBoundedInteger(environment.PORT ?? "3000", "PORT", 65_535);
  const shutdownGraceMs = parseBoundedInteger(
    environment.SHUTDOWN_GRACE_MS ?? "10000",
    "SHUTDOWN_GRACE_MS",
    120_000,
  );

  return {
    databaseUrl: environment.DATABASE_URL,
    host: environment.HOST ?? "0.0.0.0",
    port,
    shutdownGraceMs,
  };
}

function assertPostgresUrl(value: string): void {
  try {
    const url = new URL(value);
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
      throw new Error("Unsupported protocol");
    }
  } catch {
    throw new ConfigurationError(
      "Invalid runtime configuration: DATABASE_URL",
    );
  }
}

function parseBoundedInteger(
  value: string,
  variable: string,
  maximum: number,
): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new ConfigurationError(`Invalid runtime configuration: ${variable}`);
  }
  return parsed;
}
