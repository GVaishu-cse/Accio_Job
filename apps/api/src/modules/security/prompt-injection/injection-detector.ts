import { INJECTION_PATTERNS, type InjectionPattern } from "./injection-patterns.js";

export interface InjectionDetectionResult {
  suspicious: boolean;
  highestSeverity: "NONE" | "MEDIUM" | "HIGH" | "CRITICAL";
  matchedPatterns: Array<{
    id: string;
    category: InjectionPattern["category"];
    severity: InjectionPattern["severity"];
  }>;
}

const SEVERITY_RANK: Record<InjectionDetectionResult["highestSeverity"], number> = {
  NONE: 0,
  MEDIUM: 1,
  HIGH: 2,
  CRITICAL: 3,
};

export class InjectionDetector {
  inspectText(text: string): InjectionDetectionResult {
    if (!text || text.trim().length === 0) {
      return {
        suspicious: false,
        highestSeverity: "NONE",
        matchedPatterns: [],
      };
    }

    const matched: InjectionDetectionResult["matchedPatterns"] = [];
    let highest: InjectionDetectionResult["highestSeverity"] = "NONE";

    for (const pattern of INJECTION_PATTERNS) {
      if (pattern.regex.test(text)) {
        matched.push({
          id: pattern.id,
          category: pattern.category,
          severity: pattern.severity,
        });
        if (SEVERITY_RANK[pattern.severity] > SEVERITY_RANK[highest]) {
          highest = pattern.severity;
        }
      }
    }

    return {
      suspicious: matched.length > 0,
      highestSeverity: highest,
      matchedPatterns: matched,
    };
  }

  /**
   * Deeply scans strings inside retrieved tool JSON (e.g. restaurant descriptions)
   * without altering source data.
   */
  inspectObject(
    value: unknown,
    path = "$",
    findings: Array<{ path: string; result: InjectionDetectionResult }> = [],
  ): Array<{ path: string; result: InjectionDetectionResult }> {
    if (typeof value === "string") {
      const result = this.inspectText(value);
      if (result.suspicious) {
        findings.push({ path, result });
      }
      return findings;
    }
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i += 1) {
        this.inspectObject(value[i], `${path}[${i}]`, findings);
      }
      return findings;
    }
    if (typeof value === "object" && value !== null) {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        this.inspectObject(v, `${path}.${k}`, findings);
      }
    }
    return findings;
  }
}
