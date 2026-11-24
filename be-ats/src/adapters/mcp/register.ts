import type { FastifyInstance, FastifyRequest } from "fastify";
import { createMcpHandler } from "@modelcontextprotocol/server";

import type { AtsApplication } from "../../application/ats-application.js";
import type { Actor } from "../../domain/actors/actor.js";
import {
  extractBearerToken,
  headerValue,
} from "../http/http-helpers.js";
import { resolveIdentity, sendIdentityFailure } from "../http/identity.js";
import { createAtsMcpServer } from "./create-ats-mcp-server.js";

export function registerMcpRoutes(
  server: FastifyInstance,
  deps: {
    application: AtsApplication;
    authenticate: (token: string) => Promise<Actor | null>;
    findActorById: (id: string) => Promise<Actor | null>;
    auditOperationExists: (operationId: string) => Promise<boolean>;
  },
): void {
  server.route({
    method: ["GET", "POST", "DELETE"],
    url: "/mcp",
    handler: async (request: FastifyRequest, reply) => {
      const identity = await resolveIdentity(request, deps);
      if (identity.outcome !== "authenticated") {
        return sendIdentityFailure(reply, request, identity);
      }

      const handler = createMcpHandler(() =>
        createAtsMcpServer({
          application: deps.application,
          context: identity.context,
        }),
      );

      const host = headerValue(request.headers.host) ?? "localhost";
      const url = `http://${host}${request.url}`;
      const headers = new Headers();
      for (const [key, value] of Object.entries(request.headers)) {
        if (value === undefined) {
          continue;
        }
        headers.set(key, Array.isArray(value) ? value.join(", ") : value);
      }

      const init: RequestInit = {
        method: request.method,
        headers,
      };
      if (request.method !== "GET" && request.method !== "HEAD") {
        init.body = JSON.stringify(request.body ?? null);
      }

      const webRequest = new Request(url, init);
      const token = extractBearerToken(request.headers.authorization) ?? "";
      const response = await handler.fetch(webRequest, {
        authInfo: {
          token,
          clientId: identity.context.actor.id,
          scopes: [],
        },
        parsedBody: request.body,
      });

      reply.code(response.status);
      response.headers.forEach((value, key) => {
        reply.header(key, value);
      });
      return reply.send(Buffer.from(await response.arrayBuffer()));
    },
  });
}
