import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";
import type {
  AIServiceError,
  AIServiceInterface,
  AIStreamCallbacks,
} from "~/types/ai";

function classifyError(error: unknown): AIServiceError {
  if (error instanceof TypeError && /fetch/i.test(error.message)) {
    return {
      type: "network",
      message: error.message,
      retryable: true,
    };
  }

  const status = (error as Record<string, unknown>)?.status;
  if (typeof status === "number") {
    if (status === 401 || status === 403) {
      return {
        type: "auth",
        message: (error as Error).message || "Authentication failed",
        retryable: false,
      };
    }
    if (status === 429) {
      return {
        type: "rate_limit",
        message: (error as Error).message || "Rate limit exceeded",
        retryable: true,
      };
    }
    if (status >= 500) {
      return {
        type: "server",
        message: (error as Error).message || "Server error",
        retryable: true,
      };
    }
  }

  return {
    type: "unknown",
    message: error instanceof Error ? error.message : "Unknown error",
    retryable: false,
  };
}

function createModel(apiKey: string, provider: "anthropic" | "openai") {
  if (provider === "openai") {
    const openai = createOpenAI({ apiKey });
    return openai("gpt-4o");
  }
  const anthropic = createAnthropic({
    apiKey,
    headers: { "anthropic-dangerous-direct-browser-access": "true" },
  });
  return anthropic("claude-sonnet-4-20250514");
}

class AIService implements AIServiceInterface {
  async streamChat(
    messages: Array<{ role: "user" | "assistant"; content: string }>,
    apiKey: string,
    callbacks: AIStreamCallbacks,
    signal?: AbortSignal,
    provider: "anthropic" | "openai" = "anthropic",
  ): Promise<void> {
    try {
      const model = createModel(apiKey, provider);

      const result = streamText({
        model,
        messages,
        abortSignal: signal,
      });

      try {
        for await (const chunk of result.textStream) {
          callbacks.onChunk(chunk);
        }
        const fullText = await result.text;
        callbacks.onComplete(fullText);
      } catch (streamError) {
        callbacks.onError(classifyError(streamError));
      }
    } catch (error) {
      callbacks.onError(classifyError(error));
    }
  }
}

export const aiService = new AIService();
