export interface AgentConfigLike {
  maxOutputTokens: number;
  temperature: number;
  maxToolRounds: number;
  toolTimeoutMs: number;
  agentTimeoutMs: number;
  maxToolArgumentBytes?: number;
  maxToolOutputBytes?: number;
  promptInjectionDetection?: boolean;
}
