export interface AIStreamCallbacks {
  onChunk: (chunk: string) => void;
  onComplete: (fullText: string) => void;
  onError: (error: AIServiceError) => void;
}

export interface AIServiceError {
  type: "network" | "auth" | "rate_limit" | "server" | "unknown";
  message: string;
  retryable: boolean;
}

export interface AIServiceInterface {
  streamChat(
    messages: Array<{ role: "user" | "assistant"; content: string }>,
    apiKey: string,
    callbacks: AIStreamCallbacks,
    signal?: AbortSignal,
    provider?: "anthropic" | "openai",
  ): Promise<void>;
}
