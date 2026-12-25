import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTwiggyMcpTools } from "../services/mcp-tool-registry.service.js";
import type {
  McpAuditLogger,
  McpToolDependencies,
  TrustedMcpContext,
} from "../types/mcp-context.types.js";

export const MCP_SERVER_NAME = "twiggy-genie-mcp";
export const MCP_SERVER_VERSION = "0.5.0";

/**
 * Creates a dedicated McpServer instance bound immutably to the verified
 * authenticated principal context and registers all eight mandatory tools.
 */
export function createTwiggyMcpServer(
  context: TrustedMcpContext,
  deps: McpToolDependencies,
  auditLogger?: McpAuditLogger,
): McpServer {
  const server = new McpServer(
    {
      name: MCP_SERVER_NAME,
      version: MCP_SERVER_VERSION,
    },
    {
      capabilities: {
        tools: { listChanged: false },
      },
    },
  );

  registerTwiggyMcpTools(server, context, deps, auditLogger);
  return server;
}
