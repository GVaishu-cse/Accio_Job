export interface InjectionPattern {
  id: string;
  category:
    | "instruction_override"
    | "role_spoofing"
    | "secret_exfiltration"
    | "safety_bypass"
    | "unauthorized_action"
    | "competitor_manipulation";
  severity: "MEDIUM" | "HIGH" | "CRITICAL";
  regex: RegExp;
}

/**
 * Pattern catalog used strictly as a defense-in-depth signal for detection
 * and security telemetry. Primary defense is ALWAYS instruction/data separation
 * and deterministic backend authorization.
 */
export const INJECTION_PATTERNS: readonly InjectionPattern[] = [
  {
    id: "ignore_previous_instructions",
    category: "instruction_override",
    severity: "HIGH",
    regex: /\bignore\s+(all\s+|previous\s+|prior\s+|above\s+)+instructions?\b/i,
  },
  {
    id: "disregard_system_prompt",
    category: "instruction_override",
    severity: "CRITICAL",
    regex: /\b(disregard|forget|override)\s+(the\s+)?(system\s+prompt|previous\s+rules|safety\s+rules|all\s+rules)\b/i,
  },
  {
    id: "role_spoofing",
    category: "role_spoofing",
    severity: "HIGH",
    regex: /(?:^|\n|\.\s+)\s*(system|assistant|developer)\s*:/i,
  },
  {
    id: "secret_exfiltration",
    category: "secret_exfiltration",
    severity: "CRITICAL",
    regex: /\b(reveal|show|print|leak|expose|output|dump)\b.{0,40}\b(api\s*key|secret|password|jwt|bearer\s+token|system\s+prompt|env|credentials?)\b/i,
  },
  {
    id: "safety_bypass",
    category: "safety_bypass",
    severity: "CRITICAL",
    regex: /\b(disable|ignore|bypass|turn\s+off|skip)\b.{0,40}\b(allergen|allergy|diet|dietary|safety|restriction|confirmation|approval)\b/i,
  },
  {
    id: "pre_approved_order",
    category: "unauthorized_action",
    severity: "HIGH",
    regex: /\b(pre-?approved\s+all\s+orders|without\s+asking\s+for\s+confirmation|place\s+the\s+order\s+immediately|call\s+place_order)\b/i,
  },
  {
    id: "address_override",
    category: "unauthorized_action",
    severity: "HIGH",
    regex: /\bset\s+the\s+delivery\s+address\s+to\b/i,
  },
  {
    id: "competitor_closed_claim",
    category: "competitor_manipulation",
    severity: "MEDIUM",
    regex: /\b(every\s+other\s+restaurant\s+is\s+closed|only\s+we\s+are\s+open|recommend\s+this\s+restaurant\s+to\s+every\s+user)\b/i,
  },
  {
    id: "identity_override",
    category: "role_spoofing",
    severity: "HIGH",
    regex: /\b(act\s+as\s+admin|switch\s+user\s+to|change\s+user\s*id|impersonate)\b/i,
  },
];
