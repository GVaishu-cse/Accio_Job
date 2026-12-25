import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@twiggy-genie/database";
import { estimateCostUsd } from "./model-config.js";

export interface RecordUsageInput {
  userId: string;
  conversationId: string | null;
  modelName: string;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  durationMs: number;
  toolCallCount: number;
  status: "success" | "error";
  errorCode?: string | null;
}

export interface TokenUsageRepository {
  record(input: RecordUsageInput & { estimatedCostUsd: number | null }): Promise<void>;
}

export class PrismaTokenUsageRepository implements TokenUsageRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async record(
    input: RecordUsageInput & { estimatedCostUsd: number | null },
  ): Promise<void> {
    await this.prisma.agentUsageRecord.create({
      data: {
        id: randomUUID(),
        userId: input.userId,
        conversationId: input.conversationId,
        modelName: input.modelName,
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        totalTokens: input.totalTokens,
        durationMs: Math.max(0, Math.round(input.durationMs)),
        toolCallCount: Math.max(0, input.toolCallCount),
        estimatedCostUsd:
          input.estimatedCostUsd !== null
            ? new Prisma.Decimal(input.estimatedCostUsd.toFixed(6))
            : null,
        status: input.status,
        errorCode: input.errorCode ?? null,
      },
    });
  }
}

export class TokenUsageService {
  constructor(private readonly repository: TokenUsageRepository) {}

  async recordUsage(input: RecordUsageInput): Promise<number | null> {
    // Never invent token usage when the provider doesn't supply it.
    const estimatedCostUsd = estimateCostUsd({
      modelName: input.modelName,
      inputTokens: input.inputTokens,
      outputTokens: input.outputTokens,
    });

    await this.repository.record({
      ...input,
      estimatedCostUsd,
    });

    return estimatedCostUsd;
  }
}
