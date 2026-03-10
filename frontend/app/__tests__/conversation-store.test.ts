import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "~/lib/db";

// generateId をモック化して予測可能なIDを生成する
vi.mock("~/lib/generate-id", () => {
  let counter = 0;
  return {
    generateId: () => {
      counter++;
      return `test-id-${counter}`;
    },
  };
});

// 各テストで store を新しく作成するためのヘルパー
async function createStore() {
  // モジュールキャッシュをクリアして新しいストアインスタンスを取得
  vi.resetModules();
  const { useConversationStore } = await import("~/lib/conversation-store");
  return useConversationStore;
}

describe("ConversationStore", () => {
  beforeEach(async () => {
    await db.conversations.clear();
    await db.messages.clear();
    await db.branches.clear();
    vi.clearAllMocks();
  });

  describe("初期状態", () => {
    it("初期状態が正しく設定されている", async () => {
      const useStore = await createStore();
      const state = useStore.getState();

      expect(state.conversations).toEqual({});
      expect(state.messages).toEqual({});
      expect(state.branches).toEqual({});
      expect(state.activeConversationId).toBeNull();
      expect(state.activeBranchId).toBeNull();
      expect(state.activePathIds).toEqual([]);
      expect(state.isStreaming).toBe(false);
      expect(state.streamingMessageId).toBeNull();
      expect(state.error).toBeNull();
    });
  });

  describe("createConversation", () => {
    it("新しい会話とルートブランチを作成する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const state = useStore.getState();
      const conversation = state.conversations[conversationId];

      expect(conversation).toBeDefined();
      expect(conversation.title).toBe("新しい会話");
      expect(conversation.rootBranchId).toBeDefined();
    });

    it("ルートブランチが正しく作成される", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const state = useStore.getState();
      const conversation = state.conversations[conversationId];
      const rootBranch = state.branches[conversation.rootBranchId];

      expect(rootBranch).toBeDefined();
      expect(rootBranch.conversationId).toBe(conversationId);
      expect(rootBranch.parentMessageId).toBe("");
      expect(rootBranch.leafMessageId).toBe("");
    });

    it("作成した会話がアクティブに設定される", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const state = useStore.getState();
      expect(state.activeConversationId).toBe(conversationId);
      expect(state.activeBranchId).toBe(
        state.conversations[conversationId].rootBranchId,
      );
      expect(state.activePathIds).toEqual([]);
    });

    it("会話が DexieDB に永続化される", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      // 非同期書き込みを待つ
      await vi.waitFor(async () => {
        const dbConv = await db.conversations.get(conversationId);
        expect(dbConv).toBeDefined();
        expect(dbConv?.title).toBe("新しい会話");
      });
    });

    it("ルートブランチが DexieDB に永続化される", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const state = useStore.getState();
      const rootBranchId = state.conversations[conversationId].rootBranchId;

      await vi.waitFor(async () => {
        const dbBranch = await db.branches.get(rootBranchId);
        expect(dbBranch).toBeDefined();
        expect(dbBranch?.conversationId).toBe(conversationId);
      });
    });

    it("会話IDを返す", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      expect(typeof conversationId).toBe("string");
      expect(conversationId.length).toBeGreaterThan(0);
    });
  });

  describe("deleteConversation", () => {
    it("会話をストアから削除する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      useStore.getState().deleteConversation(conversationId);

      const state = useStore.getState();
      expect(state.conversations[conversationId]).toBeUndefined();
    });

    it("関連するメッセージとブランチもストアから削除する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const state = useStore.getState();
      const rootBranchId = state.conversations[conversationId].rootBranchId;

      useStore.getState().deleteConversation(conversationId);

      const newState = useStore.getState();
      expect(newState.branches[rootBranchId]).toBeUndefined();
    });

    it("アクティブ会話を削除した場合、アクティブ状態がクリアされる", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      useStore.getState().deleteConversation(conversationId);

      const state = useStore.getState();
      expect(state.activeConversationId).toBeNull();
      expect(state.activeBranchId).toBeNull();
      expect(state.activePathIds).toEqual([]);
    });

    it("非アクティブ会話を削除してもアクティブ状態は変わらない", async () => {
      const useStore = await createStore();
      const conv1 = useStore.getState().createConversation();
      const conv2 = useStore.getState().createConversation();

      // conv2 がアクティブになっている
      expect(useStore.getState().activeConversationId).toBe(conv2);

      useStore.getState().deleteConversation(conv1);

      const state = useStore.getState();
      expect(state.activeConversationId).toBe(conv2);
    });

    it("DexieDB からカスケード削除される", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      // DB に永続化されるのを待つ
      await vi.waitFor(async () => {
        const dbConv = await db.conversations.get(conversationId);
        expect(dbConv).toBeDefined();
      });

      useStore.getState().deleteConversation(conversationId);

      await vi.waitFor(async () => {
        const dbConv = await db.conversations.get(conversationId);
        expect(dbConv).toBeUndefined();
      });
    });
  });

  describe("selectConversation", () => {
    it("指定した会話をアクティブにする", async () => {
      const useStore = await createStore();
      const conv1 = useStore.getState().createConversation();
      const conv2 = useStore.getState().createConversation();

      // conv2 がアクティブ
      expect(useStore.getState().activeConversationId).toBe(conv2);

      useStore.getState().selectConversation(conv1);

      expect(useStore.getState().activeConversationId).toBe(conv1);
    });

    it("選択した会話のルートブランチがアクティブになる", async () => {
      const useStore = await createStore();
      const conv1 = useStore.getState().createConversation();
      const _conv2 = useStore.getState().createConversation();

      useStore.getState().selectConversation(conv1);

      const state = useStore.getState();
      const conv1Data = state.conversations[conv1];
      expect(state.activeBranchId).toBe(conv1Data.rootBranchId);
    });

    it("DexieDB からメッセージとブランチを読み込む", async () => {
      const useStore = await createStore();
      const conv1 = useStore.getState().createConversation();

      // DB にメッセージを直接追加
      const msg = {
        id: "db-msg-1",
        conversationId: conv1,
        parentId: null as string | null,
        role: "user" as const,
        content: "DBから読み込み",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };
      await db.messages.put(msg);

      // 別の会話に切り替え
      const conv2 = useStore.getState().createConversation();
      expect(useStore.getState().activeConversationId).toBe(conv2);

      // conv1 に戻す
      useStore.getState().selectConversation(conv1);

      // 非同期読み込みを待つ
      await vi.waitFor(() => {
        const state = useStore.getState();
        expect(state.messages["db-msg-1"]).toBeDefined();
        expect(state.messages["db-msg-1"].content).toBe("DBから読み込み");
      });
    });

    it("ルートブランチのアクティブパスを計算する", async () => {
      const useStore = await createStore();
      const conv1 = useStore.getState().createConversation();
      const state = useStore.getState();
      const rootBranchId = state.conversations[conv1].rootBranchId;

      // ルートブランチにメッセージを追加（parentId チェーン）
      const msg1 = {
        id: "path-msg-1",
        conversationId: conv1,
        parentId: null as string | null,
        role: "user" as const,
        content: "最初のメッセージ",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };
      const msg2 = {
        id: "path-msg-2",
        conversationId: conv1,
        parentId: "path-msg-1",
        role: "assistant" as const,
        content: "応答",
        createdAt: Date.now() + 1,
        childBranchIds: [] as string[],
      };

      await db.messages.bulkPut([msg1, msg2]);
      await db.branches.put({
        ...state.branches[rootBranchId],
        leafMessageId: "path-msg-2",
      });

      // conv1 を再選択
      const _conv2 = useStore.getState().createConversation();
      useStore.getState().selectConversation(conv1);

      await vi.waitFor(() => {
        const currentState = useStore.getState();
        expect(currentState.activePathIds).toEqual([
          "path-msg-1",
          "path-msg-2",
        ]);
      });
    });
  });

  describe("setError", () => {
    it("エラー状態を設定する", async () => {
      const useStore = await createStore();
      useStore.getState().setError("テストエラー");

      expect(useStore.getState().error).toBe("テストエラー");
    });

    it("エラー状態をクリアする", async () => {
      const useStore = await createStore();
      useStore.getState().setError("テストエラー");
      useStore.getState().setError(null);

      expect(useStore.getState().error).toBeNull();
    });
  });

  describe("addMessage", () => {
    it("メッセージをストアに追加する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg = {
        id: "msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "こんにちは",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg);

      const state = useStore.getState();
      expect(state.messages["msg-1"]).toBeDefined();
      expect(state.messages["msg-1"].content).toBe("こんにちは");
    });

    it("アクティブブランチの leafMessageId を更新する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();
      const branchId = useStore.getState().activeBranchId as string;

      const msg = {
        id: "msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "こんにちは",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg);

      const state = useStore.getState();
      expect(state.branches[branchId].leafMessageId).toBe("msg-1");
    });

    it("activePathIds にメッセージ ID を追加する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg1 = {
        id: "msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "こんにちは",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg1);
      expect(useStore.getState().activePathIds).toEqual(["msg-1"]);

      const msg2 = {
        id: "msg-2",
        conversationId,
        parentId: "msg-1",
        role: "assistant" as const,
        content: "こんにちは！",
        createdAt: Date.now() + 1,
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg2);
      expect(useStore.getState().activePathIds).toEqual(["msg-1", "msg-2"]);
    });

    it("DexieDB にメッセージを永続化する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg = {
        id: "msg-persist-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "永続化テスト",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg);

      await vi.waitFor(async () => {
        const dbMsg = await db.messages.get("msg-persist-1");
        expect(dbMsg).toBeDefined();
        expect(dbMsg?.content).toBe("永続化テスト");
      });
    });

    it("会話の updatedAt を更新する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();
      const beforeUpdate =
        useStore.getState().conversations[conversationId].updatedAt;

      await new Promise((resolve) => setTimeout(resolve, 10));

      const msg = {
        id: "msg-time-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "タイムスタンプ",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg);

      const afterUpdate =
        useStore.getState().conversations[conversationId].updatedAt;
      expect(afterUpdate).toBeGreaterThan(beforeUpdate);
    });
  });

  describe("updateStreamingContent", () => {
    it("ストリーミング中のメッセージ内容をインメモリで更新する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg = {
        id: "stream-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "assistant" as const,
        content: "",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg);

      useStore.getState().updateStreamingContent("stream-msg-1", "Hello");
      expect(useStore.getState().messages["stream-msg-1"].content).toBe(
        "Hello",
      );

      useStore.getState().updateStreamingContent("stream-msg-1", " World");
      expect(useStore.getState().messages["stream-msg-1"].content).toBe(
        "Hello World",
      );
    });

    it("isStreaming を true に設定し streamingMessageId を設定する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg = {
        id: "stream-msg-2",
        conversationId,
        parentId: null as string | null,
        role: "assistant" as const,
        content: "",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg);

      useStore.getState().updateStreamingContent("stream-msg-2", "chunk");

      const state = useStore.getState();
      expect(state.isStreaming).toBe(true);
      expect(state.streamingMessageId).toBe("stream-msg-2");
    });

    it("存在しないメッセージ ID の場合は何もしない", async () => {
      const useStore = await createStore();
      useStore.getState().createConversation();

      // エラーにならず無視される
      useStore.getState().updateStreamingContent("nonexistent-msg", "chunk");
      expect(useStore.getState().isStreaming).toBe(false);
    });
  });

  describe("finalizeMessage", () => {
    it("メッセージを確定しストリーミング状態をリセットする", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg = {
        id: "finalize-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "assistant" as const,
        content: "",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg);
      useStore
        .getState()
        .updateStreamingContent("finalize-msg-1", "ストリーミング中...");

      // ストリーミング中であることを確認
      expect(useStore.getState().isStreaming).toBe(true);

      useStore
        .getState()
        .finalizeMessage("finalize-msg-1", "完了したコンテンツ");

      const state = useStore.getState();
      expect(state.messages["finalize-msg-1"].content).toBe(
        "完了したコンテンツ",
      );
      expect(state.isStreaming).toBe(false);
      expect(state.streamingMessageId).toBeNull();
    });

    it("確定したメッセージを DexieDB に永続化する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg = {
        id: "finalize-persist-1",
        conversationId,
        parentId: null as string | null,
        role: "assistant" as const,
        content: "",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg);
      useStore
        .getState()
        .updateStreamingContent("finalize-persist-1", "chunk data");
      useStore
        .getState()
        .finalizeMessage("finalize-persist-1", "最終コンテンツ");

      await vi.waitFor(async () => {
        const dbMsg = await db.messages.get("finalize-persist-1");
        expect(dbMsg).toBeDefined();
        expect(dbMsg?.content).toBe("最終コンテンツ");
      });
    });
  });

  describe("updateTitle", () => {
    it("会話のタイトルを更新する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      useStore.getState().updateTitle(conversationId, "更新されたタイトル");

      const state = useStore.getState();
      expect(state.conversations[conversationId].title).toBe(
        "更新されたタイトル",
      );
    });

    it("updatedAt を更新する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const beforeUpdate =
        useStore.getState().conversations[conversationId].updatedAt;

      // 少し待ってからタイトルを更新
      await new Promise((resolve) => setTimeout(resolve, 10));
      useStore.getState().updateTitle(conversationId, "新タイトル");

      const afterUpdate =
        useStore.getState().conversations[conversationId].updatedAt;
      expect(afterUpdate).toBeGreaterThanOrEqual(beforeUpdate);
    });

    it("DexieDB に永続化される", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      useStore.getState().updateTitle(conversationId, "永続化テスト");

      await vi.waitFor(async () => {
        const dbConv = await db.conversations.get(conversationId);
        expect(dbConv).toBeDefined();
        expect(dbConv?.title).toBe("永続化テスト");
      });
    });
  });

  describe("createBranch", () => {
    it("指定メッセージを分岐点として新しいブランチを作成する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      // メッセージを2つ追加
      const msg1 = {
        id: "branch-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "最初のメッセージ",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };
      const msg2 = {
        id: "branch-msg-2",
        conversationId,
        parentId: "branch-msg-1",
        role: "assistant" as const,
        content: "応答",
        createdAt: Date.now() + 1,
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg1);
      useStore.getState().addMessage(msg2);

      // msg1 から分岐
      const newBranchId = useStore.getState().createBranch("branch-msg-1");

      expect(newBranchId).toBeTruthy();

      const state = useStore.getState();
      const newBranch = state.branches[newBranchId];
      expect(newBranch).toBeDefined();
      expect(newBranch.conversationId).toBe(conversationId);
      expect(newBranch.parentMessageId).toBe("branch-msg-1");
      expect(newBranch.leafMessageId).toBe("branch-msg-1");
    });

    it("ソースメッセージの childBranchIds を更新する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg1 = {
        id: "child-branch-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "メッセージ",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg1);

      const newBranchId = useStore
        .getState()
        .createBranch("child-branch-msg-1");

      const state = useStore.getState();
      expect(state.messages["child-branch-msg-1"].childBranchIds).toContain(
        newBranchId,
      );
    });

    it("新ブランチがアクティブブランチに設定される", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg1 = {
        id: "active-branch-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "メッセージ",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg1);

      const newBranchId = useStore
        .getState()
        .createBranch("active-branch-msg-1");

      const state = useStore.getState();
      expect(state.activeBranchId).toBe(newBranchId);
    });

    it("activePathIds が分岐点までのパスに更新される", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg1 = {
        id: "path-branch-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "最初",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };
      const msg2 = {
        id: "path-branch-msg-2",
        conversationId,
        parentId: "path-branch-msg-1",
        role: "assistant" as const,
        content: "応答",
        createdAt: Date.now() + 1,
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg1);
      useStore.getState().addMessage(msg2);

      // msg1 から分岐（msg1 がリーフになる）
      useStore.getState().createBranch("path-branch-msg-1");

      const state = useStore.getState();
      expect(state.activePathIds).toEqual(["path-branch-msg-1"]);
    });

    it("DexieDB にブランチを永続化する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg1 = {
        id: "persist-branch-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "メッセージ",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg1);

      const newBranchId = useStore
        .getState()
        .createBranch("persist-branch-msg-1");

      await vi.waitFor(async () => {
        const dbBranch = await db.branches.get(newBranchId);
        expect(dbBranch).toBeDefined();
        expect(dbBranch?.parentMessageId).toBe("persist-branch-msg-1");
      });
    });

    it("ソースメッセージの childBranchIds を DexieDB に永続化する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg1 = {
        id: "persist-child-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "メッセージ",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg1);

      const newBranchId = useStore
        .getState()
        .createBranch("persist-child-msg-1");

      await vi.waitFor(async () => {
        const dbMsg = await db.messages.get("persist-child-msg-1");
        expect(dbMsg).toBeDefined();
        expect(dbMsg?.childBranchIds).toContain(newBranchId);
      });
    });

    it("1つのメッセージから複数のブランチを作成できる", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();

      const msg1 = {
        id: "multi-branch-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "メッセージ",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg1);

      const branch1 = useStore.getState().createBranch("multi-branch-msg-1");
      const branch2 = useStore.getState().createBranch("multi-branch-msg-1");

      expect(branch1).not.toBe(branch2);

      const state = useStore.getState();
      expect(state.messages["multi-branch-msg-1"].childBranchIds).toContain(
        branch1,
      );
      expect(state.messages["multi-branch-msg-1"].childBranchIds).toContain(
        branch2,
      );
      expect(state.messages["multi-branch-msg-1"].childBranchIds).toHaveLength(
        2,
      );
    });
  });

  describe("selectBranch", () => {
    it("指定ブランチをアクティブにする", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();
      const rootBranchId = useStore.getState().activeBranchId as string;

      const msg1 = {
        id: "select-branch-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "メッセージ",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg1);

      const newBranchId = useStore
        .getState()
        .createBranch("select-branch-msg-1");

      // ルートブランチに戻す
      useStore.getState().selectBranch(rootBranchId);
      expect(useStore.getState().activeBranchId).toBe(rootBranchId);

      // 新ブランチに切り替え
      useStore.getState().selectBranch(newBranchId);
      expect(useStore.getState().activeBranchId).toBe(newBranchId);
    });

    it("ルートからリーフまでの activePathIds を再計算する", async () => {
      const useStore = await createStore();
      const conversationId = useStore.getState().createConversation();
      const rootBranchId = useStore.getState().activeBranchId as string;

      // ルートブランチにメッセージ追加
      const msg1 = {
        id: "recalc-msg-1",
        conversationId,
        parentId: null as string | null,
        role: "user" as const,
        content: "最初",
        createdAt: Date.now(),
        childBranchIds: [] as string[],
      };
      const msg2 = {
        id: "recalc-msg-2",
        conversationId,
        parentId: "recalc-msg-1",
        role: "assistant" as const,
        content: "応答",
        createdAt: Date.now() + 1,
        childBranchIds: [] as string[],
      };

      useStore.getState().addMessage(msg1);
      useStore.getState().addMessage(msg2);

      // msg1 から分岐
      useStore.getState().createBranch("recalc-msg-1");

      // 新ブランチにメッセージ追加
      const msg3 = {
        id: "recalc-msg-3",
        conversationId,
        parentId: "recalc-msg-1",
        role: "user" as const,
        content: "新ブランチのメッセージ",
        createdAt: Date.now() + 2,
        childBranchIds: [] as string[],
      };
      useStore.getState().addMessage(msg3);

      // 新ブランチのパスを確認
      expect(useStore.getState().activePathIds).toEqual([
        "recalc-msg-1",
        "recalc-msg-3",
      ]);

      // ルートブランチに戻す
      useStore.getState().selectBranch(rootBranchId);

      expect(useStore.getState().activePathIds).toEqual([
        "recalc-msg-1",
        "recalc-msg-2",
      ]);
    });

    it("存在しないブランチ ID の場合は何もしない", async () => {
      const useStore = await createStore();
      useStore.getState().createConversation();
      const beforeState = useStore.getState().activeBranchId;

      useStore.getState().selectBranch("nonexistent-branch");

      expect(useStore.getState().activeBranchId).toBe(beforeState);
    });
  });

  describe("loadFromDB", () => {
    it("DexieDB から全会話を読み込む", async () => {
      const useStore = await createStore();

      // DB に直接会話を追加
      const now = Date.now();
      await db.conversations.bulkPut([
        {
          id: "load-conv-1",
          title: "会話1",
          rootBranchId: "load-branch-1",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "load-conv-2",
          title: "会話2",
          rootBranchId: "load-branch-2",
          createdAt: now + 1,
          updatedAt: now + 1,
        },
      ]);
      await db.branches.bulkPut([
        {
          id: "load-branch-1",
          conversationId: "load-conv-1",
          parentMessageId: "",
          leafMessageId: "",
          createdAt: now,
        },
        {
          id: "load-branch-2",
          conversationId: "load-conv-2",
          parentMessageId: "",
          leafMessageId: "",
          createdAt: now + 1,
        },
      ]);

      await useStore.getState().loadFromDB();

      const state = useStore.getState();
      expect(state.conversations["load-conv-1"]).toBeDefined();
      expect(state.conversations["load-conv-2"]).toBeDefined();
    });

    it("最新の会話（updatedAt 降順）を選択状態にする", async () => {
      const useStore = await createStore();

      const now = Date.now();
      await db.conversations.bulkPut([
        {
          id: "latest-conv-1",
          title: "古い会話",
          rootBranchId: "latest-branch-1",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "latest-conv-2",
          title: "新しい会話",
          rootBranchId: "latest-branch-2",
          createdAt: now + 1,
          updatedAt: now + 100,
        },
      ]);
      await db.branches.bulkPut([
        {
          id: "latest-branch-1",
          conversationId: "latest-conv-1",
          parentMessageId: "",
          leafMessageId: "",
          createdAt: now,
        },
        {
          id: "latest-branch-2",
          conversationId: "latest-conv-2",
          parentMessageId: "",
          leafMessageId: "",
          createdAt: now + 1,
        },
      ]);

      await useStore.getState().loadFromDB();

      const state = useStore.getState();
      expect(state.activeConversationId).toBe("latest-conv-2");
      expect(state.activeBranchId).toBe("latest-branch-2");
    });

    it("会話が存在しない場合はアクティブ状態がnullのまま", async () => {
      const useStore = await createStore();

      await useStore.getState().loadFromDB();

      const state = useStore.getState();
      expect(state.activeConversationId).toBeNull();
      expect(state.activeBranchId).toBeNull();
    });

    it("メッセージとブランチも読み込む", async () => {
      const useStore = await createStore();

      const now = Date.now();
      await db.conversations.put({
        id: "load-data-conv",
        title: "データ会話",
        rootBranchId: "load-data-branch",
        createdAt: now,
        updatedAt: now,
      });
      await db.branches.put({
        id: "load-data-branch",
        conversationId: "load-data-conv",
        parentMessageId: "",
        leafMessageId: "load-data-msg-1",
        createdAt: now,
      });
      await db.messages.put({
        id: "load-data-msg-1",
        conversationId: "load-data-conv",
        parentId: null,
        role: "user",
        content: "読み込みテスト",
        createdAt: now,
        childBranchIds: [],
      });

      await useStore.getState().loadFromDB();

      const state = useStore.getState();
      expect(state.messages["load-data-msg-1"]).toBeDefined();
      expect(state.branches["load-data-branch"]).toBeDefined();
      expect(state.activePathIds).toEqual(["load-data-msg-1"]);
    });
  });
});
