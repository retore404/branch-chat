import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import { db } from "~/lib/db";
import type { Conversation, Message, Branch } from "~/types/conversation";

describe("DexieDB", () => {
  beforeEach(async () => {
    await db.conversations.clear();
    await db.messages.clear();
    await db.branches.clear();
  });

  describe("データベース構造", () => {
    it("conversations テーブルが存在する", () => {
      expect(db.conversations).toBeDefined();
    });

    it("messages テーブルが存在する", () => {
      expect(db.messages).toBeDefined();
    });

    it("branches テーブルが存在する", () => {
      expect(db.branches).toBeDefined();
    });
  });

  describe("conversations テーブル", () => {
    it("会話を追加して取得できる", async () => {
      const conversation: Conversation = {
        id: "conv-1",
        title: "テスト会話",
        rootBranchId: "branch-1",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      await db.conversations.put(conversation);
      const result = await db.conversations.get("conv-1");

      expect(result).toEqual(conversation);
    });

    it("updatedAt でソートして取得できる", async () => {
      const now = Date.now();
      const conv1: Conversation = {
        id: "conv-1",
        title: "古い会話",
        rootBranchId: "b-1",
        createdAt: now - 2000,
        updatedAt: now - 2000,
      };
      const conv2: Conversation = {
        id: "conv-2",
        title: "新しい会話",
        rootBranchId: "b-2",
        createdAt: now - 1000,
        updatedAt: now,
      };

      await db.conversations.bulkPut([conv1, conv2]);
      const results = await db.conversations
        .orderBy("updatedAt")
        .reverse()
        .toArray();

      expect(results[0].id).toBe("conv-2");
      expect(results[1].id).toBe("conv-1");
    });
  });

  describe("messages テーブル", () => {
    it("メッセージを追加して取得できる", async () => {
      const message: Message = {
        id: "msg-1",
        conversationId: "conv-1",
        parentId: null,
        role: "user",
        content: "こんにちは",
        createdAt: Date.now(),
        childBranchIds: [],
      };

      await db.messages.put(message);
      const result = await db.messages.get("msg-1");

      expect(result).toEqual(message);
    });

    it("conversationId でフィルタリングできる", async () => {
      const msg1: Message = {
        id: "msg-1",
        conversationId: "conv-1",
        parentId: null,
        role: "user",
        content: "メッセージ1",
        createdAt: Date.now(),
        childBranchIds: [],
      };
      const msg2: Message = {
        id: "msg-2",
        conversationId: "conv-2",
        parentId: null,
        role: "user",
        content: "メッセージ2",
        createdAt: Date.now(),
        childBranchIds: [],
      };

      await db.messages.bulkPut([msg1, msg2]);
      const results = await db.messages
        .where("conversationId")
        .equals("conv-1")
        .toArray();

      expect(results).toHaveLength(1);
      expect(results[0].id).toBe("msg-1");
    });

    it("createdAt でソートして取得できる", async () => {
      const now = Date.now();
      const msg1: Message = {
        id: "msg-1",
        conversationId: "conv-1",
        parentId: null,
        role: "user",
        content: "最初",
        createdAt: now - 1000,
        childBranchIds: [],
      };
      const msg2: Message = {
        id: "msg-2",
        conversationId: "conv-1",
        parentId: "msg-1",
        role: "assistant",
        content: "次",
        createdAt: now,
        childBranchIds: [],
      };

      await db.messages.bulkPut([msg2, msg1]);
      const results = await db.messages.orderBy("createdAt").toArray();

      expect(results[0].id).toBe("msg-1");
      expect(results[1].id).toBe("msg-2");
    });
  });

  describe("branches テーブル", () => {
    it("ブランチを追加して取得できる", async () => {
      const branch: Branch = {
        id: "branch-1",
        conversationId: "conv-1",
        parentMessageId: "msg-1",
        leafMessageId: "msg-3",
        createdAt: Date.now(),
      };

      await db.branches.put(branch);
      const result = await db.branches.get("branch-1");

      expect(result).toEqual(branch);
    });

    it("conversationId でフィルタリングできる", async () => {
      const branch1: Branch = {
        id: "branch-1",
        conversationId: "conv-1",
        parentMessageId: "msg-1",
        leafMessageId: "msg-3",
        createdAt: Date.now(),
      };
      const branch2: Branch = {
        id: "branch-2",
        conversationId: "conv-2",
        parentMessageId: "msg-4",
        leafMessageId: "msg-6",
        createdAt: Date.now(),
      };

      await db.branches.bulkPut([branch1, branch2]);
      const results = await db.branches
        .where("conversationId")
        .equals("conv-1")
        .toArray();

      expect(results).toHaveLength(1);
      expect(results[0].id).toBe("branch-1");
    });

    it("parentMessageId でフィルタリングできる", async () => {
      const branch1: Branch = {
        id: "branch-1",
        conversationId: "conv-1",
        parentMessageId: "msg-1",
        leafMessageId: "msg-3",
        createdAt: Date.now(),
      };
      const branch2: Branch = {
        id: "branch-2",
        conversationId: "conv-1",
        parentMessageId: "msg-1",
        leafMessageId: "msg-5",
        createdAt: Date.now(),
      };
      const branch3: Branch = {
        id: "branch-3",
        conversationId: "conv-1",
        parentMessageId: "msg-2",
        leafMessageId: "msg-7",
        createdAt: Date.now(),
      };

      await db.branches.bulkPut([branch1, branch2, branch3]);
      const results = await db.branches
        .where("parentMessageId")
        .equals("msg-1")
        .toArray();

      expect(results).toHaveLength(2);
    });
  });

  describe("カスケード削除", () => {
    it("会話削除時に関連するメッセージとブランチも削除できる", async () => {
      const conversation: Conversation = {
        id: "conv-1",
        title: "削除テスト",
        rootBranchId: "branch-1",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const message: Message = {
        id: "msg-1",
        conversationId: "conv-1",
        parentId: null,
        role: "user",
        content: "テスト",
        createdAt: Date.now(),
        childBranchIds: [],
      };
      const branch: Branch = {
        id: "branch-1",
        conversationId: "conv-1",
        parentMessageId: "msg-1",
        leafMessageId: "msg-1",
        createdAt: Date.now(),
      };

      await db.conversations.put(conversation);
      await db.messages.put(message);
      await db.branches.put(branch);

      await db.deleteConversation("conv-1");

      const conv = await db.conversations.get("conv-1");
      const msgs = await db.messages
        .where("conversationId")
        .equals("conv-1")
        .toArray();
      const branches = await db.branches
        .where("conversationId")
        .equals("conv-1")
        .toArray();

      expect(conv).toBeUndefined();
      expect(msgs).toHaveLength(0);
      expect(branches).toHaveLength(0);
    });
  });
});
