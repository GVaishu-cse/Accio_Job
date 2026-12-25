import { SensitiveDataFilter } from "../output-security/sensitive-data-filter.js";
import type {
  SecurityEventRecord,
  SecurityEventType,
  SecuritySeverity,
} from "./security-event.types.js";

export type SecurityEventSink = (event: SecurityEventRecord) => void;

/**
 * Centralized structured security event logger.
 * Strips secrets, JWTs, API keys, passwords, and raw confirmation IDs
 * before emitting any event to logs or sinks.
 */
export class SecurityEventService {
  private readonly filter = new SensitiveDataFilter();

  constructor(private readonly sink?: SecurityEventSink) {}

  record(params: {
    eventType: SecurityEventType;
    severity: SecuritySeverity;
    sourceComponent: string;
    reasonCode: string;
    userId?: string | null;
    requestId?: string | null;
    metadata?: Record<string, unknown>;
  }): SecurityEventRecord {
    const event: SecurityEventRecord = {
      eventType: params.eventType,
      severity: params.severity,
      userId: params.userId ?? null,
      requestId: params.requestId ?? null,
      timestamp: new Date().toISOString(),
      sourceComponent: params.sourceComponent,
      reasonCode: params.reasonCode,
      ...(params.metadata
        ? {
            metadata: this.filter.redactDeep(params.metadata) as Record<
              string,
              unknown
            >,
          }
        : {}),
    };
    this.sink?.(event);
    return event;
  }
}
