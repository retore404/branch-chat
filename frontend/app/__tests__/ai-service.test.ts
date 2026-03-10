import { beforeEach, describe, expect, it, vi } from "vitest";

// ai SDK の streamText をモック
vi.mock("ai", () => ({
  streamText: vi.fn(),
}));

// @ai-sdk/anthropic をモック
vi.mock("@ai-sdk/anthropic", () => ({
  createAnthropic: vi.fn(() => vi.fn(() => "mocked-model")),
}));

import { createAnthropic } from "@ai-sdk/anthropic";
import { streamText } from "ai";
import { aiService } from "~/lib/ai-service";
import type { AIStreamCallbacks } from "~/types/ai";

const mockedStreamText = vi.mocked(streamText);
const mockedCreateAnthropic = vi.mocked(createAnthropic);

function createMockCallbacks(): AIStreamCallbacks {
  return {
    onChunk: vi.fn(),
    onComplete: vi.fn(),
    onError: vi.fn(),
  };
}

function mockStreamResult(chunks: string[], fullText: string) {
  mockedStreamText.mockReturnValue({
    textStream: (async function* () {
      for (const chunk of chunks) {
        yield chunk;
      }
    })(),
    text: Promise.resolve(fullText),
  } as never);
}

describe("AIService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("streamChat", () => {
    it("メッセージ配列と API キーで streamText を呼び出す", async () => {
      const callbacks = createMockCallbacks();
      const messages = [{ role: "user" as const, content: "こんにちは" }];
      mockStreamResult(["応答"], "応答");

      await aiService.streamChat(messages, "test-api-key", callbacks);

      expect(mockedCreateAnthropic).toHaveBeenCalledWith({
        apiKey: "test-api-key",
        headers: { "anthropic-dangerous-direct-browser-access": "true" },
      });
      expect(mockedStreamText).toHaveBeenCalledWith(
        expect.objectContaining({
          model: expect.anything(),
          messages: [{ role: "user", content: "こんにちは" }],
        }),
      );
    });

    it("ストリーミングチャンクごとに onChunk を呼び出す", async () => {
      const callbacks = createMockCallbacks();
      const messages = [{ role: "user" as const, content: "テスト" }];
      mockStreamResult(
        ["チャンク1", "チャンク2", "チャンク3"],
        "チャンク1チャンク2チャンク3",
      );

      await aiService.streamChat(messages, "test-api-key", callbacks);

      expect(callbacks.onChunk).toHaveBeenCalledTimes(3);
      expect(callbacks.onChunk).toHaveBeenNthCalledWith(1, "チャンク1");
      expect(callbacks.onChunk).toHaveBeenNthCalledWith(2, "チャンク2");
      expect(callbacks.onChunk).toHaveBeenNthCalledWith(3, "チャンク3");
    });

    it("ストリーミング完了時に onComplete を全テキストで呼び出す", async () => {
      const callbacks = createMockCallbacks();
      const messages = [{ role: "user" as const, content: "テスト" }];
      mockStreamResult(["Hello", " World"], "Hello World");

      await aiService.streamChat(messages, "test-api-key", callbacks);

      expect(callbacks.onComplete).toHaveBeenCalledWith("Hello World");
    });

    it("AbortSignal を streamText に渡す", async () => {
      const callbacks = createMockCallbacks();
      const messages = [{ role: "user" as const, content: "テスト" }];
      const controller = new AbortController();
      mockStreamResult(["OK"], "OK");

      await aiService.streamChat(
        messages,
        "test-api-key",
        callbacks,
        controller.signal,
      );

      expect(mockedStreamText).toHaveBeenCalledWith(
        expect.objectContaining({
          abortSignal: controller.signal,
        }),
      );
    });

    it("認証エラーを auth タイプの non-retryable エラーに変換する", async () => {
      const callbacks = createMockCallbacks();
      const messages = [{ role: "user" as const, content: "テスト" }];

      const authError = new Error("401 Unauthorized");
      (authError as Record<string, unknown>).status = 401;
      mockedStreamText.mockImplementation(() => {
        throw authError;
      });

      await aiService.streamChat(messages, "invalid-key", callbacks);

      expect(callbacks.onError).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "auth",
          retryable: false,
        }),
      );
      expect(callbacks.onComplete).not.toHaveBeenCalled();
    });

    it("レート制限エラーを rate_limit タイプの retryable エラーに変換する", async () => {
      const callbacks = createMockCallbacks();
      const messages = [{ role: "user" as const, content: "テスト" }];

      const rateLimitError = new Error("429 Too Many Requests");
      (rateLimitError as Record<string, unknown>).status = 429;
      mockedStreamText.mockImplementation(() => {
        throw rateLimitError;
      });

      await aiService.streamChat(messages, "test-api-key", callbacks);

      expect(callbacks.onError).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "rate_limit",
          retryable: true,
        }),
      );
    });

    it("サーバーエラーを server タイプの retryable エラーに変換する", async () => {
      const callbacks = createMockCallbacks();
      const messages = [{ role: "user" as const, content: "テスト" }];

      const serverError = new Error("500 Internal Server Error");
      (serverError as Record<string, unknown>).status = 500;
      mockedStreamText.mockImplementation(() => {
        throw serverError;
      });

      await aiService.streamChat(messages, "test-api-key", callbacks);

      expect(callbacks.onError).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "server",
          retryable: true,
        }),
      );
    });

    it("ネットワークエラーを network タイプの retryable エラーに変換する", async () => {
      const callbacks = createMockCallbacks();
      const messages = [{ role: "user" as const, content: "テスト" }];

      mockedStreamText.mockImplementation(() => {
        throw new TypeError("Failed to fetch");
      });

      await aiService.streamChat(messages, "test-api-key", callbacks);

      expect(callbacks.onError).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "network",
          retryable: true,
        }),
      );
    });

    it("不明なエラーを unknown タイプの non-retryable エラーに変換する", async () => {
      const callbacks = createMockCallbacks();
      const messages = [{ role: "user" as const, content: "テスト" }];

      mockedStreamText.mockImplementation(() => {
        throw new Error("Something went wrong");
      });

      await aiService.streamChat(messages, "test-api-key", callbacks);

      expect(callbacks.onError).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "unknown",
          retryable: false,
        }),
      );
    });

    it("ストリーミング中のエラーでも onError を呼び出す", async () => {
      const callbacks = createMockCallbacks();
      const messages = [{ role: "user" as const, content: "テスト" }];

      mockedStreamText.mockReturnValue({
        textStream: (async function* () {
          yield "部分的な";
          throw new Error("Stream interrupted");
        })(),
        text: Promise.resolve(""),
      } as never);

      await aiService.streamChat(messages, "test-api-key", callbacks);

      expect(callbacks.onChunk).toHaveBeenCalledWith("部分的な");
      expect(callbacks.onError).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "unknown",
        }),
      );
    });
  });
});
