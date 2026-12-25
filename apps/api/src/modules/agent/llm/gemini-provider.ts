import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { LanguageModel } from "ai";
import { AppError } from "../../../shared/errors/app-error.js";
import type { GeminiModelConfig } from "./model-config.js";

export function createGeminiLanguageModel(
  config: GeminiModelConfig,
): LanguageModel {
  if (!config.apiKey) {
    throw new AppError(
      503,
      "AI_PROVIDER_NOT_CONFIGURED",
      "Gemini API key is not configured. Set GEMINI_API_KEY in .env to enable chat.",
    );
  }

  const google = createGoogleGenerativeAI({
    apiKey: config.apiKey,
  });

  return google(config.modelName);
}

export function mapProviderError(err: unknown): { code: string; message: string } {
  if (err instanceof AppError) {
    return { code: err.code, message: err.message };
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/429|rate limit|quota|resource_exhausted/i.test(msg)) {
    return {
      code: "AI_RATE_LIMITED",
      message: "The AI assistant is temporarily rate-limited. Please try again shortly.",
    };
  }
  if (/timeout|aborted/i.test(msg)) {
    return {
      code: "AI_TIMEOUT",
      message: "The AI assistant timed out while responding. Please try again.",
    };
  }
  if (/api key|unauthenticated|401|403/i.test(msg)) {
    return {
      code: "AI_PROVIDER_AUTH_ERROR",
      message: "The AI provider could not authenticate the request.",
    };
  }
  return {
    code: "AI_PROVIDER_ERROR",
    message: "The AI assistant encountered an error. Please try again.",
  };
}
