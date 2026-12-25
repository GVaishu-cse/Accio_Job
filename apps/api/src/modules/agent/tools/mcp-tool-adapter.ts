import { jsonSchema, tool, type ToolSet } from "ai";
import type { DiscoveredMcpTool } from "./mcp-client.js";
import type { ToolExecutor } from "./tool-executor.js";
import { isAllowedMcpTool } from "./tool-registry.js";

/**
 * Adapts tools dynamically discovered from the remote Phase 5 MCP server into a
 * Vercel AI SDK ToolSet. Enforces strict allowlisting (the 8 mandatory tools).
 */
export function adaptMcpToolsToAiSdk(
  discoveredTools: readonly DiscoveredMcpTool[],
  executor: ToolExecutor,
): ToolSet {
  const toolSet: ToolSet = {};

  for (const mcpTool of discoveredTools) {
    if (!isAllowedMcpTool(mcpTool.name)) {
      continue;
    }

    const schemaObj = {
      type: "object" as const,
      ...(mcpTool.inputSchema ?? {}),
    };

    toolSet[mcpTool.name] = tool({
      description: mcpTool.description,
      inputSchema: jsonSchema<Record<string, unknown>>(
        schemaObj as Parameters<typeof jsonSchema>[0],
      ),
      execute: async (args) => executor.execute(mcpTool.name, args),
    });
  }

  return toolSet;
}
