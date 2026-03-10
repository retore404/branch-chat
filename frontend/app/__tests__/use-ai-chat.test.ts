import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AIStreamCallbacks } from "~/types/ai";

// モック
vi.mock("~/lib/ai-service", () => ({
  aiService: {
    streamChat: vi.fn(),
  },
}));

vi.mock("~/lib/generate-id", () => ({
  generateId: vi.fn(),
}));

import { aiService } from "~/lib/ai-service";
import { useConversationStore } from "~/lib/conversation-store";
import { generateId } from "~/lib/generate-id";
import { useSettingsStore } from "~/lib/settings-store";
import { useAIChat } from "~/hooks/useAIChat";

const mockedStreamChat = vi.mocked(aiService.streamChat);
const mockedGenerateId = vi.mocked(generateId);

function setupStore() {
  // ストアをリセット
  useConversationStore.setState({
    conversations: {},
    messages: {},
    branches: {},
    activeConversationId: null,
    activeBranchId: null,
    activePathIds: [],
    isStreaming: false,
    streamingMessageId: null,
    error: null,
  });
  useSettingsStore.setState({
    apiKey: "test-api-key",
    theme: "system",
  });
}

function setupConversationWithMessages() {
  const convId = "conv-1";
  const branchId = "branch-1";
  const msg1Id = "msg-1";
  const msg2Id = "msg-2";

  useConversationStore.setState({
    conversations: {
      [convId]: {
        id: convId,
        title: "テスト会話",
        rootBranchId: branchId,
        createdAt: 1000,
        updatedAt: 1000,
      },
    },
    messages: {
      [msg1Id]: {
        id: msg1Id,
        conversationId: convId,
        parentId: null,
        role: "user",
        content: "最初のメッセージ",
        createdAt: 1000,
        childBranchIds: [],
      },
      [msg2Id]: {
        id: msg2Id,
        conversationId: convId,
        parentId: msg1Id,
        role: "assistant",
        content: "最初の応答",
        createdAt: 1001,
        childBranchIds: [],
      },
    },
    branches: {
      [branchId]: {
        id: branchId,
        conversationId: convId,
        parentMessageId: "",
        leafMessageId: msg2Id,
        createdAt: 1000,
      },
    },
    activeConversationId: convId,
    activeBranchId: branchId,
    activePathIds: [msg1Id, msg2Id],
    isStreaming: false,
    streamingMessageId: null,
    error: null,
  });

  return { convId, branchId, msg1Id, msg2Id };
}

describe("useAIChat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupStore();
  });

  describe("sendMessage", () => {
    it("ユーザーメッセージとアシスタントプレースホルダーをストアに追加する", async () => {
      const { convId } = setupConversationWithMessages();
      mockedGenerateId
        .mockReturnValueOnce("user-msg-id")
        .mockReturnValueOnce("assistant-msg-id");
      mockedStreamChat.mockResolvedValue(undefined);

      const { result } = renderHook(() => useAIChat());

      await act(async () => {
        await result.current.sendMessage("新しいメッセージ");
      });

      const state = useConversationStore.getState();
      // ユーザーメッセージが追加されている
      expect(state.messages["user-msg-id"]).toMatchObject({
        id: "user-msg-id",
        conversationId: convId,
        role: "user",
        content: "新しいメッセージ",
      });
      // アシスタントプレースホルダーが追加されている
      expect(state.messages["assistant-msg-id"]).toMatchObject({
        id: "assistant-msg-id",
        conversationId: convId,
        role: "assistant",
        content: "",
      });
    });

    it("activePathIds のメッセージを AI コンテキストとして組み立てて streamChat を呼び出す", async () => {
      setupConversationWithMessages();
      mockedGenerateId
        .mockReturnValueOnce("user-msg-id")
        .mockReturnValueOnce("assistant-msg-id");
      mockedStreamChat.mockResolvedValue(undefined);

      const { result } = renderHook(() => useAIChat());

      await act(async () => {
        await result.current.sendMessage("新しい質問");
      });

      expect(mockedStreamChat).toHaveBeenCalledWith(
        expect.arrayContaining([
          { role: "user", content: "最初のメッセージ" },
          { role: "assistant", content: "最初の応答" },
          { role: "user", content: "新しい質問" },
        ]),
        "test-api-key",
        expect.objectContaining({
          onChunk: expect.any(Function),
          onComplete: expect.any(Function),
          onError: expect.any(Function),
        }),
        expect.any(AbortSignal),
        "anthropic",
      );
    });

    it("ストリーミング中にチャンクごとに updateStreamingContent を呼び出す", async () => {
      setupConversationWithMessages();
      mockedGenerateId
        .mockReturnValueOnce("user-msg-id")
        .mockReturnValueOnce("assistant-msg-id");

      let capturedCallbacks: AIStreamCallbacks | undefined;
      mockedStreamChat.mockImplementation(async (_msgs, _key, callbacks) => {
        capturedCallbacks = callbacks;
        callbacks.onChunk("チャンク1");
        callbacks.onChunk("チャンク2");
        callbacks.onComplete("チャンク1チャンク2");
      });

      const { result } = renderHook(() => useAIChat());

      await act(async () => {
        await result.current.sendMessage("テスト");
      });

      const state = useConversationStore.getState();
      // finalizeMessage で最終コンテンツが設定される
      expect(state.messages["assistant-msg-id"].content).toBe(
        "チャンク1チャンク2",
      );
      expect(state.isStreaming).toBe(false);
    });

    it("完了時に finalizeMessage でメッセージを確定する", async () => {
      setupConversationWithMessages();
      mockedGenerateId
        .mockReturnValueOnce("user-msg-id")
        .mockReturnValueOnce("assistant-msg-id");

      mockedStreamChat.mockImplementation(async (_msgs, _key, callbacks) => {
        callbacks.onComplete("完全な応答テキスト");
      });

      const { result } = renderHook(() => useAIChat());

      await act(async () => {
        await result.current.sendMessage("テスト");
      });

      const state = useConversationStore.getState();
      expect(state.messages["assistant-msg-id"].content).toBe(
        "完全な応答テキスト",
      );
      expect(state.isStreaming).toBe(false);
      expect(state.streamingMessageId).toBeNull();
    });

    it("エラー時にストアのエラー状態を設定しプレースホルダーを削除する", async () => {
      setupConversationWithMessages();
      mockedGenerateId
        .mockReturnValueOnce("user-msg-id")
        .mockReturnValueOnce("assistant-msg-id");

      mockedStreamChat.mockImplementation(async (_msgs, _key, callbacks) => {
        callbacks.onError({
          type: "network",
          message: "接続エラー",
          retryable: true,
        });
      });

      const { result } = renderHook(() => useAIChat());

      await act(async () => {
        await result.current.sendMessage("テスト");
      });

      const state = useConversationStore.getState();
      // エラーが設定されている
      expect(state.error).toBe("接続エラー");
      // プレースホルダーメッセージが削除されている
      expect(state.messages["assistant-msg-id"]).toBeUndefined();
      // isStreaming がリセットされている
      expect(state.isStreaming).toBe(false);
    });

    it("会話が未作成の場合は新規作成してから送信する", async () => {
      // activeConversationId が null
      useConversationStore.setState({
        activeConversationId: null,
        activeBranchId: null,
        activePathIds: [],
      });
      mockedGenerateId
        .mockReturnValueOnce("user-msg-id")
        .mockReturnValueOnce("assistant-msg-id");
      mockedStreamChat.mockResolvedValue(undefined);

      const { result } = renderHook(() => useAIChat());

      await act(async () => {
        await result.current.sendMessage("最初のメッセージ");
      });

      // createConversation が呼ばれて会話が作成されている
      const state = useConversationStore.getState();
      expect(state.activeConversationId).not.toBeNull();
    });
  });

  describe("retryLastMessage", () => {
    it("最後のユーザーメッセージを再送信する", async () => {
      const { convId } = setupConversationWithMessages();

      // エラー状態を設定: 最後のユーザーメッセージを追加
      const failedMsgId = "failed-user-msg";
      useConversationStore.setState((state) => ({
        ...state,
        messages: {
          ...state.messages,
          [failedMsgId]: {
            id: failedMsgId,
            conversationId: convId,
            parentId: "msg-2",
            role: "user" as const,
            content: "失敗したメッセージ",
            createdAt: 2000,
            childBranchIds: [],
          },
        },
        activePathIds: [...state.activePathIds, failedMsgId],
        error: "接続エラー",
      }));

      mockedGenerateId.mockReturnValueOnce("retry-assistant-msg-id");
      mockedStreamChat.mockImplementation(async (_msgs, _key, callbacks) => {
        callbacks.onComplete("リトライ応答");
      });

      const { result } = renderHook(() => useAIChat());

      await act(async () => {
        await result.current.retryLastMessage();
      });

      const state = useConversationStore.getState();
      // エラーがクリアされている
      expect(state.error).toBeNull();
      // streamChat が呼ばれている
      expect(mockedStreamChat).toHaveBeenCalled();
    });

    it("最後のメッセージがユーザーメッセージでない場合は何もしない", async () => {
      setupConversationWithMessages();
      // 最後のメッセージは assistant (msg-2)

      const { result } = renderHook(() => useAIChat());

      await act(async () => {
        await result.current.retryLastMessage();
      });

      expect(mockedStreamChat).not.toHaveBeenCalled();
    });
  });
});
