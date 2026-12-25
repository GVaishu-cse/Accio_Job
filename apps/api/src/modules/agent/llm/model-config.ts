export interface ModelPricingRate {
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
}

export interface GeminiModelConfig {
  apiKey?: string;
  modelName: string;
  maxOutputTokens: number;
  temperature: number;
}

/**
 * Reference public rates for optional cost estimation.
 * Returns null if the model has no known rate or if the provider did not return token counts.
 */
const KNOWN_MODEL_RATES: Record<string, ModelPricingRate> = {
  "gemini-2.5-flash": {
    inputUsdPerMillionTokens: 0.3,
    outputUsdPerMillionTokens: 2.5,
  },
  "gemini-2.5-pro": {
    inputUsdPerMillionTokens: 1.25,
    outputUsdPerMillionTokens: 10.0,
  },
  "gemini-2.0-flash": {
    inputUsdPerMillionTokens: 0.1,
    outputUsdPerMillionTokens: 0.4,
  },
};

export function estimateCostUsd(params: {
  modelName: string;
  inputTokens: number | null;
  outputTokens: number | null;
}): number | null {
  if (params.inputTokens === null || params.outputTokens === null) {
    return null;
  }
  const rate = KNOWN_MODEL_RATES[params.modelName];
  if (!rate) return null;

  const cost =
    (params.inputTokens / 1_000_000) * rate.inputUsdPerMillionTokens +
    (params.outputTokens / 1_000_000) * rate.outputUsdPerMillionTokens;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
