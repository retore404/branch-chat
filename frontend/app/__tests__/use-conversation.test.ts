import { renderHook, act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useConversationStore } from "~/lib/conversation-store";
import { useConversation } from "~/hooks/useConversation";
import type { Conversation } from "~/types/conversation";

vi.mock("~/lib/db", () => ({
  db: {
    conversations: {
      put: vi.fn().mockResolvedValue(undefined),
      orderBy: vi.fn().mockReturnValue({
        reverse: vi.fn().mockReturnValue({
          toArray: vi.fn().mockResolvedValue([]),
        }),
      }),
      delete: vi.fn().mockResolvedValue(undefined),
    },
    messages: {
      put: vi.fn().mockResolvedValue(undefined),
      where: vi.fn().mockReturnValue({
        equals: vi.fn().mockReturnValue({
          toArray: vi.fn().mockResolvedValue([]),
          delete: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      toArray: vi.fn().mockResolvedValue([]),
    },
    branches: {
      put: vi.fn().mockResolvedValue(undefined),
      where: vi.fn().mockReturnValue({
        equals: vi.fn().mockReturnValue({
          toArray: vi.fn().mockResolvedValue([]),
          delete: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      toArray: vi.fn().mockResolvedValue([]),
    },
    deleteConversation: vi.fn().mockResolvedValue(undefined),
  },
}));

function resetStore() {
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
}

function setupMultipleConversations() {
  const conversations: Record<string, Conversation> = {
    "conv-1": {
      id: "conv-1",
      title: "古い会話",
      rootBranchId: "branch-1",
      createdAt: 1000,
      updatedAt: 1000,
    },
    "conv-2": {
      id: "conv-2",
      title: "最新の会話",
      rootBranchId: "branch-2",
      createdAt: 2000,
      updatedAt: 3000,
    },
    "conv-3": {
      id: "conv-3",
      title: "中間の会話",
      rootBranchId: "branch-3",
      createdAt: 1500,
      updatedAt: 2000,
    },
  };

  useConversationStore.setState({
    conversations,
    messages: {},
    branches: {
      "branch-1": {
        id: "branch-1",
        conversationId: "conv-1",
        parentMessageId: "",
        leafMessageId: "",
        createdAt: 1000,
      },
      "branch-2": {
        id: "branch-2",
        conversationId: "conv-2",
        parentMessageId: "",
        leafMessageId: "",
        createdAt: 2000,
      },
      "branch-3": {
        id: "branch-3",
        conversationId: "conv-3",
        parentMessageId: "",
        leafMessageId: "",
        createdAt: 1500,
      },
    },
    activeConversationId: "conv-2",
    activeBranchId: "branch-2",
    activePathIds: [],
    isStreaming: false,
    streamingMessageId: null,
    error: null,
  });

  return conversations;
}

describe("useConversation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStore();
  });

  describe("conversationList", () => {
    it("全会話一覧を updatedAt 降順で返す", () => {
      setupMultipleConversations();

      const { result } = renderHook(() => useConversation());

      expect(result.current.conversationList).toHaveLength(3);
      expect(result.current.conversationList[0].id).toBe("conv-2"); // updatedAt: 3000
      expect(result.current.conversationList[1].id).toBe("conv-3"); // updatedAt: 2000
      expect(result.current.conversationList[2].id).toBe("conv-1"); // updatedAt: 1000
    });

    it("会話がない場合は空配列を返す", () => {
      const { result } = renderHook(() => useConversation());

      expect(result.current.conversationList).toHaveLength(0);
    });
  });

  describe("activeConversationId", () => {
    it("現在のアクティブ会話 ID を返す", () => {
      setupMultipleConversations();

      const { result } = renderHook(() => useConversation());

      expect(result.current.activeConversationId).toBe("conv-2");
    });

    it("アクティブ会話がない場合は null を返す", () => {
      const { result } = renderHook(() => useConversation());

      expect(result.current.activeConversationId).toBeNull();
    });
  });

  describe("createConversation", () => {
    it("新しい会話を作成し会話 ID を返す", () => {
      const { result } = renderHook(() => useConversation());

      let conversationId: string;
      act(() => {
        conversationId = result.current.createConversation();
      });

      expect(conversationId!).toBeTruthy();
      const state = useConversationStore.getState();
      expect(state.conversations[conversationId!]).toBeDefined();
      expect(state.activeConversationId).toBe(conversationId!);
    });
  });

  describe("deleteConversation", () => {
    it("指定した会話を削除する", () => {
      setupMultipleConversations();

      const { result } = renderHook(() => useConversation());

      act(() => {
        result.current.deleteConversation("conv-1");
      });

      const state = useConversationStore.getState();
      expect(state.conversations["conv-1"]).toBeUndefined();
    });

    it("削除後の conversationList に反映される", () => {
      setupMultipleConversations();

      const { result } = renderHook(() => useConversation());

      act(() => {
        result.current.deleteConversation("conv-1");
      });

      expect(result.current.conversationList).toHaveLength(2);
    });
  });

  describe("selectConversation", () => {
    it("指定した会話をアクティブにする", () => {
      setupMultipleConversations();

      const { result } = renderHook(() => useConversation());

      act(() => {
        result.current.selectConversation("conv-1");
      });

      const state = useConversationStore.getState();
      expect(state.activeConversationId).toBe("conv-1");
    });
  });

  describe("updateTitle", () => {
    it("指定した会話のタイトルを更新する", () => {
      setupMultipleConversations();

      const { result } = renderHook(() => useConversation());

      act(() => {
        result.current.updateTitle("conv-1", "新しいタイトル");
      });

      const state = useConversationStore.getState();
      expect(state.conversations["conv-1"].title).toBe("新しいタイトル");
    });
  });
});
