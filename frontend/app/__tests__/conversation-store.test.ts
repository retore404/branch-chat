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
      const branchId = useStore.getState().activeBranchId!;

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
      useStore
        .getState()
        .updateStreamingContent("nonexistent-msg", "chunk");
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

      useStore.getState().finalizeMessage("finalize-msg-1", "完了したコンテンツ");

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
});
