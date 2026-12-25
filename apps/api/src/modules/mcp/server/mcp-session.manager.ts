import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { McpAuditLogger } from "../types/mcp-context.types.js";

export interface ManagedMcpSession {
  sessionId: string;
  userId: string;
  isEvaluationUser: boolean;
  server: McpServer;
  transport: StreamableHTTPServerTransport;
  createdAt: number;
  lastAccessedAt: number;
}

export interface McpSessionManagerOptions {
  sessionTtlMs: number;
  maxSessions: number;
  sweepIntervalMs?: number;
  auditLogger?: McpAuditLogger;
}

/**
 * Manages principal-bound stateful Streamable HTTP MCP sessions.
 * - Session IDs are NEVER authentication credentials.
 * - Every request verifies JWT first, then checks `session.userId === authUser.id`.
 * - Abandoned sessions are evicted after `sessionTtlMs`.
 * - Active transports are cleanly closed on graceful server shutdown.
 */
export class McpSessionManager {
  private readonly sessions = new Map<string, ManagedMcpSession>();
  private readonly sweepTimer: NodeJS.Timeout;

  constructor(private readonly options: McpSessionManagerOptions) {
    const interval = options.sweepIntervalMs ?? 60_000;
    this.sweepTimer = setInterval(() => {
      void this.evictExpired();
    }, interval);
    this.sweepTimer.unref();
  }

  get activeSessionCount(): number {
    return this.sessions.size;
  }

  register(session: ManagedMcpSession): void {
    if (this.sessions.size >= this.options.maxSessions) {
      // Evict expired sessions first before rejecting.
      void this.evictExpired();
      if (this.sessions.size >= this.options.maxSessions) {
        throw new Error("Maximum active MCP session limit reached");
      }
    }
    this.sessions.set(session.sessionId, session);
    this.options.auditLogger?.({
      event: "mcp.session_initialized",
      sessionId: session.sessionId,
      userId: session.userId,
      isEvaluationUser: session.isEvaluationUser,
      requestId: session.sessionId,
    });
  }

  get(sessionId: string): ManagedMcpSession | undefined {
    const session = this.sessions.get(sessionId);
    if (!session) return undefined;

    if (Date.now() - session.lastAccessedAt > this.options.sessionTtlMs) {
      void this.closeSession(sessionId, "expired");
      return undefined;
    }
    session.lastAccessedAt = Date.now();
    return session;
  }

  async closeSession(sessionId: string, reason = "closed"): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.sessions.delete(sessionId);

    try {
      await session.transport.close();
    } catch {
      // Swallow close errors during cleanup.
    }
    try {
      await session.server.close();
    } catch {
      // Swallow close errors during cleanup.
    }

    this.options.auditLogger?.({
      event: "mcp.session_closed",
      sessionId,
      userId: session.userId,
      isEvaluationUser: session.isEvaluationUser,
      requestId: reason,
    });
  }

  async evictExpired(): Promise<number> {
    const now = Date.now();
    const expiredIds: string[] = [];
    for (const [id, session] of this.sessions.entries()) {
      if (now - session.lastAccessedAt > this.options.sessionTtlMs) {
        expiredIds.push(id);
      }
    }
    for (const id of expiredIds) {
      await this.closeSession(id, "expired");
    }
    return expiredIds.length;
  }

  async closeAll(): Promise<void> {
    clearInterval(this.sweepTimer);
    const ids = [...this.sessions.keys()];
    for (const id of ids) {
      await this.closeSession(id, "shutdown");
    }
  }
}
