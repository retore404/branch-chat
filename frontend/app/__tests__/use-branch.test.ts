import { renderHook, act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useConversationStore } from "~/lib/conversation-store";
import { useBranch } from "~/hooks/useBranch";
import type { Message, Branch } from "~/types/conversation";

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

function setupConversationWithBranches() {
  const convId = "conv-1";
  const rootBranchId = "branch-root";
  const childBranchId = "branch-child";

  const messages: Record<string, Message> = {
    "msg-1": {
      id: "msg-1",
      conversationId: convId,
      parentId: null,
      role: "user",
      content: "最初の質問",
      createdAt: 1000,
      childBranchIds: [childBranchId],
    },
    "msg-2": {
      id: "msg-2",
      conversationId: convId,
      parentId: "msg-1",
      role: "assistant",
      content: "最初の回答",
      createdAt: 1001,
      childBranchIds: [],
    },
    "msg-3": {
      id: "msg-3",
      conversationId: convId,
      parentId: "msg-1",
      role: "user",
      content: "ブランチでの質問",
      createdAt: 2000,
      childBranchIds: [],
    },
    "msg-4": {
      id: "msg-4",
      conversationId: convId,
      parentId: "msg-3",
      role: "assistant",
      content: "ブランチでの回答",
      createdAt: 2001,
      childBranchIds: [],
    },
  };

  const branches: Record<string, Branch> = {
    [rootBranchId]: {
      id: rootBranchId,
      conversationId: convId,
      parentMessageId: "",
      leafMessageId: "msg-2",
      createdAt: 1000,
    },
    [childBranchId]: {
      id: childBranchId,
      conversationId: convId,
      parentMessageId: "msg-1",
      leafMessageId: "msg-4",
      createdAt: 2000,
    },
  };

  useConversationStore.setState({
    conversations: {
      [convId]: {
        id: convId,
        title: "テスト会話",
        rootBranchId,
        createdAt: 1000,
        updatedAt: 2000,
      },
    },
    messages,
    branches,
    activeConversationId: convId,
    activeBranchId: rootBranchId,
    activePathIds: ["msg-1", "msg-2"],
    isStreaming: false,
    streamingMessageId: null,
    error: null,
  });

  return { convId, rootBranchId, childBranchId, messages, branches };
}

describe("useBranch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStore();
  });

  describe("createBranch", () => {
    it("指定メッセージ ID で ConversationStore の createBranch を呼び出す", () => {
      setupConversationWithBranches();
      const createBranchSpy = vi.spyOn(
        useConversationStore.getState(),
        "createBranch",
      );

      const { result } = renderHook(() => useBranch());

      act(() => {
        result.current.createBranch("msg-2");
      });

      // ストアの createBranch が呼ばれている
      const state = useConversationStore.getState();
      // 新しいブランチが作成されている（msg-2 の childBranchIds に追加されている）
      expect(state.messages["msg-2"].childBranchIds.length).toBeGreaterThan(0);
    });

    it("新しいブランチ ID を返す", () => {
      setupConversationWithBranches();

      const { result } = renderHook(() => useBranch());

      let branchId: string;
      act(() => {
        branchId = result.current.createBranch("msg-2");
      });

      expect(branchId!).toBeTruthy();
      expect(typeof branchId!).toBe("string");
    });
  });

  describe("selectBranch", () => {
    it("ブランチ ID で ConversationStore の selectBranch を呼び出す", () => {
      const { childBranchId } = setupConversationWithBranches();

      const { result } = renderHook(() => useBranch());

      act(() => {
        result.current.selectBranch(childBranchId);
      });

      const state = useConversationStore.getState();
      expect(state.activeBranchId).toBe(childBranchId);
    });

    it("アクティブパスが選択したブランチのパスに更新される", () => {
      const { childBranchId } = setupConversationWithBranches();

      const { result } = renderHook(() => useBranch());

      act(() => {
        result.current.selectBranch(childBranchId);
      });

      const state = useConversationStore.getState();
      // childBranch のリーフは msg-4、パスは msg-1 -> msg-3 -> msg-4
      expect(state.activePathIds).toEqual(["msg-1", "msg-3", "msg-4"]);
    });
  });

  describe("activeBranch", () => {
    it("現在のアクティブブランチ情報を返す", () => {
      const { rootBranchId } = setupConversationWithBranches();

      const { result } = renderHook(() => useBranch());

      expect(result.current.activeBranch).toBeDefined();
      expect(result.current.activeBranch?.id).toBe(rootBranchId);
    });

    it("アクティブブランチがない場合は null を返す", () => {
      resetStore();

      const { result } = renderHook(() => useBranch());

      expect(result.current.activeBranch).toBeNull();
    });
  });

  describe("getChildBranches", () => {
    it("指定メッセージの子ブランチ一覧を返す", () => {
      const { childBranchId } = setupConversationWithBranches();

      const { result } = renderHook(() => useBranch());

      const childBranches = result.current.getChildBranches("msg-1");
      expect(childBranches).toHaveLength(1);
      expect(childBranches[0].id).toBe(childBranchId);
    });

    it("子ブランチがないメッセージには空配列を返す", () => {
      setupConversationWithBranches();

      const { result } = renderHook(() => useBranch());

      const childBranches = result.current.getChildBranches("msg-2");
      expect(childBranches).toHaveLength(0);
    });
  });

  describe("getChildBranchCount", () => {
    it("指定メッセージの子ブランチ数を返す", () => {
      setupConversationWithBranches();

      const { result } = renderHook(() => useBranch());

      expect(result.current.getChildBranchCount("msg-1")).toBe(1);
    });

    it("子ブランチがない場合は 0 を返す", () => {
      setupConversationWithBranches();

      const { result } = renderHook(() => useBranch());

      expect(result.current.getChildBranchCount("msg-2")).toBe(0);
    });

    it("存在しないメッセージ ID には 0 を返す", () => {
      setupConversationWithBranches();

      const { result } = renderHook(() => useBranch());

      expect(result.current.getChildBranchCount("nonexistent")).toBe(0);
    });
  });
});
