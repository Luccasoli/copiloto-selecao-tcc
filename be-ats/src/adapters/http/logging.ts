import type { FastifyServerOptions } from "fastify";

const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['set-cookie']",
  "req.headers['idempotency-key']",
  "res.headers['set-cookie']",
  "req.body",
  "res.body",
  "*.password",
  "*.token",
  "*.email",
  "*.name",
  "*.resumeSnapshot",
  "*.justification",
  "*.evidence",
  "*.summary",
  "*.text",
  "*.comment",
  "*.displayName",
] as const;

export interface AtsLoggerOptions {
  level: string;
  redact: {
    paths: string[];
    censor: string;
  };
  serializers: {
    req: (request: {
      method: string;
      url: string;
      headers: Record<string, unknown>;
    }) => {
      method: string;
      url: string;
      correlationId: string | undefined;
    };
    res: (reply: {
      statusCode: number;
      getHeader: (name: string) => unknown;
    }) => {
      statusCode: number;
      correlationId: string | undefined;
      operationId: string | undefined;
    };
  };
}

export function buildPinoLoggerOptions(
  options: { level?: string } = {},
): AtsLoggerOptions {
  return {
    level: options.level ?? process.env.LOG_LEVEL ?? "info",
    redact: {
      paths: [...REDACT_PATHS],
      censor: "[REDACTED]",
    },
    serializers: {
      req(request) {
        return {
          method: request.method,
          url: request.url,
          correlationId: headerValue(request.headers["correlation-id"]),
        };
      },
      res(reply) {
        return {
          statusCode: reply.statusCode,
          correlationId: headerValue(reply.getHeader("correlation-id")),
          operationId: headerValue(reply.getHeader("operation-id")),
        };
      },
    },
  };
}

export function toFastifyLoggerOptions(
  options: AtsLoggerOptions = buildPinoLoggerOptions(),
): NonNullable<FastifyServerOptions["logger"]> {
  return options as NonNullable<FastifyServerOptions["logger"]>;
}

function headerValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === "string") {
    return value[0];
  }
  if (typeof value === "number") {
    return String(value);
  }
  return undefined;
}
