import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { AppError } from "../../../shared/errors/app-error.js";

export interface McpClientConfig {
  serverUrl: string;
  timeoutMs: number;
  retryLimit: number;
}

export interface DiscoveredMcpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpToolCallResponse {
  isError: boolean;
  data: unknown;
  rawText: string;
}

/**
 * Remote MCP client using the official MCP TypeScript SDK and Streamable HTTP.
 * Always authenticates using the CURRENT authenticated user's Bearer JWT
 * (never a shared system token, never logged).
 */
export class RemoteMcpClient {
  private client: Client | null = null;
  private transport: StreamableHTTPClientTransport | null = null;

  constructor(
    private readonly config: McpClientConfig,
    private readonly bearerToken: string,
  ) {}

  async connect(): Promise<void> {
    if (this.client) return;

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.config.retryLimit; attempt += 1) {
      try {
        const transport = new StreamableHTTPClientTransport(
          new URL(this.config.serverUrl),
          {
            requestInit: {
              headers: {
                Authorization: `Bearer ${this.bearerToken}`,
              },
            },
          },
        );
        const client = new Client({
          name: "twiggy-genie-agent",
          version: "0.6.0",
        });

        await Promise.race([
          client.connect(transport),
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(new Error("MCP client connection timeout")),
              this.config.timeoutMs,
            ),
          ),
        ]);

        this.transport = transport;
        this.client = client;
        return;
      } catch (err) {
        lastError = err;
      }
    }

    throw new AppError(
      503,
      "MCP_SERVER_UNAVAILABLE",
      "Unable to connect to the Twiggy Genie MCP server.",
      { reason: lastError instanceof Error ? lastError.message : "connection_failed" },
    );
  }

  async listTools(): Promise<DiscoveredMcpTool[]> {
    await this.connect();
    const res = await this.client!.listTools();
    return res.tools.map((t) => ({
      name: t.name,
      description: t.description ?? "",
      inputSchema: (t.inputSchema ?? { type: "object", properties: {} }) as Record<
        string,
        unknown
      >,
    }));
  }

  async callTool(
    name: string,
    args: Record<string, unknown>,
    timeoutMs: number,
  ): Promise<McpToolCallResponse> {
    await this.connect();

    const result = await Promise.race([
      this.client!.callTool({ name, arguments: args }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error(`MCP tool "${name}" timed out after ${timeoutMs}ms`)),
          timeoutMs,
        ),
      ),
    ]);

    const content = (
      result as { content?: Array<{ type: string; text?: string }>; isError?: boolean }
    ).content;
    const rawText = content?.find((c) => c.type === "text")?.text ?? "";
    let data: unknown = rawText;
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = rawText;
      }
    }

    return {
      isError: Boolean((result as { isError?: boolean }).isError),
      data,
      rawText,
    };
  }

  async close(): Promise<void> {
    try {
      await this.transport?.terminateSession();
    } catch {
      // Ignore termination errors during teardown.
    }
    try {
      await this.client?.close();
    } catch {
      // Ignore close errors during teardown.
    }
    this.client = null;
    this.transport = null;
  }
}
