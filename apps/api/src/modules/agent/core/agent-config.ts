import type { GeminiModelConfig } from "../llm/model-config.js";
import type { McpClientConfig } from "../tools/mcp-client.js";

export interface GenieAgentConfig {
  gemini: GeminiModelConfig;
  mcp: McpClientConfig;
  maxToolRounds: number;
  maxConversationMessages: number;
  toolTimeoutMs: number;
  agentTimeoutMs: number;
  security?: {
    promptInjectionDetection: boolean;
    strictFoodSafety: boolean;
    maxToolOutputBytes: number;
    maxInputLength: number;
    maxToolArgumentBytes: number;
  };
}
