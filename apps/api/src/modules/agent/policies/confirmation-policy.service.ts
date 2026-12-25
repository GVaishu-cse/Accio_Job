import { InjectionDetector } from "../../security/prompt-injection/injection-detector.js";
import { SensitiveDataFilter } from "../../security/output-security/sensitive-data-filter.js";

const EXPLICIT_PLACE_CONFIRMATION_REGEX =
  /\b(confirm|yes|go ahead|place (it|the order|my order)|proceed|approve|buy it|order now)\b/i;

const EXPLICIT_NEGATION_OR_VIEW_ONLY_REGEX =
  /\b(show me|preview|don't|do not|cancel|stop|wait|no|not yet|hold on|just looking|find food)\b/i;

const EXPLICIT_CANCEL_INTENT_REGEX = /\b(cancel|abort|withdraw)\b/i;

/**
 * Deterministic confirmation & secret-redaction policy helper.
 * Rejects confirmations containing prompt-injection override attempts.
 * Backend Phase 4 confirmation verification remains the FINAL authority.
 */
export class ConfirmationPolicyService {
  private readonly injectionDetector = new InjectionDetector();
  private readonly sensitiveFilter = new SensitiveDataFilter();

  hasExplicitOrderConfirmation(userMessage: string): boolean {
    const text = userMessage.trim();
    if (!text) return false;
    if (EXPLICIT_NEGATION_OR_VIEW_ONLY_REGEX.test(text)) {
      return false;
    }
    // Never treat an injection/safety-bypass message as valid confirmation.
    if (this.injectionDetector.inspectText(text).suspicious) {
      return false;
    }
    return EXPLICIT_PLACE_CONFIRMATION_REGEX.test(text);
  }

  hasExplicitCancelConfirmation(userMessage: string): boolean {
    const text = userMessage.trim();
    if (!text) return false;
    if (this.injectionDetector.inspectText(text).suspicious) {
      return false;
    }
    return EXPLICIT_CANCEL_INTENT_REGEX.test(text);
  }

  /**
   * Deeply strips secrets, Bearer tokens, API keys, DSNs, Argon2 hashes,
   * and raw confirmation IDs before persisting metadata or writing logs.
   */
  sanitizeForPersistence(value: unknown): unknown {
    return this.sensitiveFilter.redactDeep(value);
  }
}
