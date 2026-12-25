export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerOptions {
  failureThreshold: number;
  resetTimeoutMs: number;
}

/**
 * Lightweight dependency circuit breaker for external services (Gemini / remote MCP).
 * Prevents cascading timeouts when an upstream dependency is degraded.
 */
export class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  private consecutiveFailures = 0;
  private openedAtMs = 0;

  constructor(private readonly options: CircuitBreakerOptions) {}

  getState(nowMs = Date.now()): CircuitState {
    if (
      this.state === "OPEN" &&
      nowMs - this.openedAtMs >= this.options.resetTimeoutMs
    ) {
      this.state = "HALF_OPEN";
    }
    return this.state;
  }

  async execute<T>(fn: () => Promise<T>, nowMs = Date.now()): Promise<T> {
    const current = this.getState(nowMs);
    if (current === "OPEN") {
      throw new Error("CIRCUIT_OPEN: Upstream dependency is temporarily unavailable.");
    }

    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (err) {
      this.recordFailure(nowMs);
      throw err;
    }
  }

  recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.state = "CLOSED";
  }

  recordFailure(nowMs = Date.now()): void {
    this.consecutiveFailures += 1;
    if (
      this.state === "HALF_OPEN" ||
      this.consecutiveFailures >= this.options.failureThreshold
    ) {
      this.state = "OPEN";
      this.openedAtMs = nowMs;
    }
  }
}
