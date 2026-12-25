import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";

const MAX_LATENCY_SAMPLES = 500;

export interface MetricsSnapshot {
  uptimeSeconds: number;
  requestsTotal: number;
  errors4xx: number;
  errors5xx: number;
  rateLimited429: number;
  latencyMs: {
    avg: number;
    p50: number;
    p95: number;
    p99: number;
    samples: number;
  };
  memoryMb: {
    rss: number;
    heapUsed: number;
    heapTotal: number;
  };
  routes: Record<string, number>;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

class InProcessMetrics {
  private readonly startedAt = Date.now();
  private requestsTotal = 0;
  private errors4xx = 0;
  private errors5xx = 0;
  private rateLimited429 = 0;
  private readonly latencies: number[] = [];
  private readonly routeCounts = new Map<string, number>();

  record(routeKey: string, statusCode: number, durationMs: number): void {
    this.requestsTotal += 1;
    if (statusCode === 429) this.rateLimited429 += 1;
    if (statusCode >= 400 && statusCode < 500) this.errors4xx += 1;
    if (statusCode >= 500) this.errors5xx += 1;

    this.latencies.push(durationMs);
    if (this.latencies.length > MAX_LATENCY_SAMPLES) {
      this.latencies.shift();
    }

    if (this.routeCounts.size < 100 || this.routeCounts.has(routeKey)) {
      this.routeCounts.set(routeKey, (this.routeCounts.get(routeKey) ?? 0) + 1);
    }
  }

  snapshot(): MetricsSnapshot {
    const sorted = [...this.latencies].sort((a, b) => a - b);
    const avg =
      sorted.length > 0
        ? Math.round((sorted.reduce((s, v) => s + v, 0) / sorted.length) * 100) / 100
        : 0;
    const mem = process.memoryUsage();
    const toMb = (b: number) => Math.round((b / (1024 * 1024)) * 100) / 100;

    return {
      uptimeSeconds: Math.round((Date.now() - this.startedAt) / 1000),
      requestsTotal: this.requestsTotal,
      errors4xx: this.errors4xx,
      errors5xx: this.errors5xx,
      rateLimited429: this.rateLimited429,
      latencyMs: {
        avg,
        p50: percentile(sorted, 50),
        p95: percentile(sorted, 95),
        p99: percentile(sorted, 99),
        samples: sorted.length,
      },
      memoryMb: {
        rss: toMb(mem.rss),
        heapUsed: toMb(mem.heapUsed),
        heapTotal: toMb(mem.heapTotal),
      },
      routes: Object.fromEntries(this.routeCounts.entries()),
    };
  }
}

const observabilityPluginImpl: FastifyPluginAsync = async (fastify) => {
  const metrics = new InProcessMetrics();
  const requestStartTimes = new WeakMap<object, number>();

  fastify.addHook("onRequest", async (request, reply) => {
    requestStartTimes.set(request, performance.now());
    const incomingCorr = request.headers["x-correlation-id"];
    const correlationId =
      typeof incomingCorr === "string" && incomingCorr.trim().length <= 128
        ? incomingCorr.trim()
        : request.id;
    reply.header("X-Request-Id", request.id);
    reply.header("X-Correlation-Id", correlationId);
  });

  fastify.addHook("onResponse", async (request, reply) => {
    const start = requestStartTimes.get(request);
    if (start === undefined) return;
    const durationMs = performance.now() - start;
    const routePattern = request.routeOptions?.url ?? "unmatched";
    metrics.record(`${request.method} ${routePattern}`, reply.statusCode, durationMs);
  });

  fastify.get(
    "/metrics",
    {
      schema: {
        tags: ["Health"],
        summary: "Lightweight operational metrics snapshot (no secrets or PII)",
      },
    },
    async (_request, reply) => {
      reply.status(200).send({
        service: "twiggy-genie-api",
        timestamp: new Date().toISOString(),
        ...metrics.snapshot(),
      });
    },
  );
};

export const observabilityPlugin = fp(observabilityPluginImpl, {
  name: "observability-plugin",
});
