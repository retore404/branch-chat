import { useCallback, useRef } from "react";
import { aiService } from "~/lib/ai-service";
import { useConversationStore } from "~/lib/conversation-store";
import { generateId } from "~/lib/generate-id";
import { useSettingsStore } from "~/lib/settings-store";
import type { Message } from "~/types/conversation";

export function useAIChat() {
  const abortControllerRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback(async (content: string) => {
    const store = useConversationStore.getState();
    const { apiKey, provider } = useSettingsStore.getState();

    let conversationId = store.activeConversationId;
    let activeBranchId = store.activeBranchId;

    // 会話が未作成の場合は新規作成
    if (!conversationId) {
      conversationId = useConversationStore.getState().createConversation();
      activeBranchId = useConversationStore.getState().activeBranchId;
    }

    const stateAfterCreate = useConversationStore.getState();
    const activePathIds = stateAfterCreate.activePathIds;

    // activePathIds のメッセージから会話履歴を構築
    const contextMessages: Array<{
      role: "user" | "assistant";
      content: string;
    }> = activePathIds
      .map((id) => stateAfterCreate.messages[id])
      .filter(Boolean)
      .map((msg) => ({ role: msg.role, content: msg.content }));

    // ユーザーメッセージを追加
    const lastMessageId =
      activePathIds.length > 0
        ? activePathIds[activePathIds.length - 1]
        : null;

    const userMessageId = generateId();
    const userMessage: Message = {
      id: userMessageId,
      conversationId: conversationId!,
      parentId: lastMessageId,
      role: "user",
      content,
      createdAt: Date.now(),
      childBranchIds: [],
    };
    useConversationStore.getState().addMessage(userMessage);

    // アシスタントプレースホルダーメッセージを追加
    const assistantMessageId = generateId();
    const assistantMessage: Message = {
      id: assistantMessageId,
      conversationId: conversationId!,
      parentId: userMessageId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      childBranchIds: [],
    };
    useConversationStore.getState().addMessage(assistantMessage);

    // コンテキストにユーザーメッセージを追加
    contextMessages.push({ role: "user", content });

    // AbortController を作成
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    // AIService を呼び出し
    await aiService.streamChat(
      contextMessages,
      apiKey,
      {
        onChunk(chunk: string) {
          useConversationStore
            .getState()
            .updateStreamingContent(assistantMessageId, chunk);
        },
        onComplete(fullText: string) {
          useConversationStore
            .getState()
            .finalizeMessage(assistantMessageId, fullText);
        },
        onError(error) {
          // プレースホルダーメッセージを削除
          useConversationStore.setState((state) => {
            const newMessages = { ...state.messages };
            delete newMessages[assistantMessageId];
            // activePathIds からも削除
            const newPathIds = state.activePathIds.filter(
              (id) => id !== assistantMessageId,
            );
            return {
              ...state,
              messages: newMessages,
              activePathIds: newPathIds,
              isStreaming: false,
              streamingMessageId: null,
            };
          });
          useConversationStore.getState().setError(error.message);
        },
      },
      abortController.signal,
      provider,
    );

    abortControllerRef.current = null;
  }, []);

  const retryLastMessage = useCallback(async () => {
    const store = useConversationStore.getState();
    const { activePathIds, messages } = store;

    if (activePathIds.length === 0) return;

    const lastMessageId = activePathIds[activePathIds.length - 1];
    const lastMessage = messages[lastMessageId];

    if (!lastMessage || lastMessage.role !== "user") return;

    // エラーをクリア
    useConversationStore.getState().setError(null);

    // 最後のユーザーメッセージの内容を再利用してアシスタント応答を再要求
    const { apiKey, provider } = useSettingsStore.getState();
    const conversationId = store.activeConversationId;

    // 会話履歴を構築（最後のユーザーメッセージまで含む）
    const contextMessages: Array<{
      role: "user" | "assistant";
      content: string;
    }> = activePathIds
      .map((id) => messages[id])
      .filter(Boolean)
      .map((msg) => ({ role: msg.role, content: msg.content }));

    // アシスタントプレースホルダーメッセージを追加
    const assistantMessageId = generateId();
    const assistantMessage: Message = {
      id: assistantMessageId,
      conversationId: conversationId!,
      parentId: lastMessageId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      childBranchIds: [],
    };
    useConversationStore.getState().addMessage(assistantMessage);

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    await aiService.streamChat(
      contextMessages,
      apiKey,
      {
        onChunk(chunk: string) {
          useConversationStore
            .getState()
            .updateStreamingContent(assistantMessageId, chunk);
        },
        onComplete(fullText: string) {
          useConversationStore
            .getState()
            .finalizeMessage(assistantMessageId, fullText);
        },
        onError(error) {
          useConversationStore.setState((state) => {
            const newMessages = { ...state.messages };
            delete newMessages[assistantMessageId];
            const newPathIds = state.activePathIds.filter(
              (id) => id !== assistantMessageId,
            );
            return {
              ...state,
              messages: newMessages,
              activePathIds: newPathIds,
              isStreaming: false,
              streamingMessageId: null,
            };
          });
          useConversationStore.getState().setError(error.message);
        },
      },
      abortController.signal,
      provider,
    );

    abortControllerRef.current = null;
  }, []);

  return { sendMessage, retryLastMessage };
}
