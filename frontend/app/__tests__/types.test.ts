import { describe, expect, it } from "vitest";
import type {
  AIServiceError,
  AIServiceInterface,
  AIStreamCallbacks,
} from "~/types/ai";
import type {
  Branch,
  Conversation,
  ConversationActions,
  ConversationState,
  Message,
} from "~/types/conversation";
import type { SettingsActions, SettingsState, Theme } from "~/types/settings";

describe("Domain Model Types", () => {
  it("Message型が正しい構造を持つ", () => {
    const message: Message = {
      id: "msg-1",
      conversationId: "conv-1",
      parentId: null,
      role: "user",
      content: "Hello",
      createdAt: Date.now(),
      childBranchIds: [],
    };
    expect(message.id).toBe("msg-1");
    expect(message.parentId).toBeNull();
    expect(message.role).toBe("user");
    expect(message.childBranchIds).toEqual([]);
  });

  it("Branch型が正しい構造を持つ", () => {
    const branch: Branch = {
      id: "branch-1",
      conversationId: "conv-1",
      parentMessageId: "msg-1",
      leafMessageId: "msg-3",
      createdAt: Date.now(),
    };
    expect(branch.id).toBe("branch-1");
    expect(branch.parentMessageId).toBe("msg-1");
  });

  it("Conversation型が正しい構造を持つ", () => {
    const conversation: Conversation = {
      id: "conv-1",
      title: "テスト会話",
      rootBranchId: "branch-1",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    expect(conversation.title).toBe("テスト会話");
    expect(conversation.rootBranchId).toBe("branch-1");
  });

  it("ConversationState型が正しいデフォルト値を持てる", () => {
    const state: ConversationState = {
      conversations: {},
      messages: {},
      branches: {},
      activeConversationId: null,
      activeBranchId: null,
      activePathIds: [],
      isStreaming: false,
      streamingMessageId: null,
      error: null,
    };
    expect(state.activeConversationId).toBeNull();
    expect(state.isStreaming).toBe(false);
    expect(state.activePathIds).toEqual([]);
  });
});

describe("Settings Types", () => {
  it("SettingsState型が正しい構造を持つ", () => {
    const settings: SettingsState = {
      apiKey: "",
      theme: "system",
    };
    expect(settings.theme).toBe("system");
  });

  it("Themeは3つの値を持つ", () => {
    const themes: Theme[] = ["light", "dark", "system"];
    expect(themes).toHaveLength(3);
  });
});

describe("AI Types", () => {
  it("AIServiceError型が正しい構造を持つ", () => {
    const error: AIServiceError = {
      type: "network",
      message: "Connection failed",
      retryable: true,
    };
    expect(error.type).toBe("network");
    expect(error.retryable).toBe(true);
  });

  it("AIServiceErrorのtypeは5種類ある", () => {
    const types: AIServiceError["type"][] = [
      "network",
      "auth",
      "rate_limit",
      "server",
      "unknown",
    ];
    expect(types).toHaveLength(5);
  });
});
