import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import { db } from "~/lib/db";
import { generateId } from "~/lib/generate-id";
import type {
  Branch,
  ConversationActions,
  ConversationState,
  Message,
} from "~/types/conversation";

type ConversationStore = ConversationState & ConversationActions;

const initialState: ConversationState = {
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

/**
 * リーフメッセージから parentId を辿ってルートまでのパスを構築する
 */
function computeActivePath(
  messages: Record<string, Message>,
  leafMessageId: string,
): string[] {
  if (!leafMessageId) return [];

  const path: string[] = [];
  let currentId: string | null = leafMessageId;

  while (currentId) {
    const msg = messages[currentId];
    if (!msg) break;
    path.unshift(currentId);
    currentId = msg.parentId;
  }

  return path;
}

export const useConversationStore = create<ConversationStore>()(
  immer((set, get) => ({
    ...initialState,

    createConversation() {
      const conversationId = generateId();
      const branchId = generateId();
      const now = Date.now();

      const conversation = {
        id: conversationId,
        title: "新しい会話",
        rootBranchId: branchId,
        createdAt: now,
        updatedAt: now,
      };

      const branch: Branch = {
        id: branchId,
        conversationId,
        parentMessageId: "",
        leafMessageId: "",
        createdAt: now,
      };

      set((state) => {
        state.conversations[conversationId] = conversation;
        state.branches[branchId] = branch;
        state.activeConversationId = conversationId;
        state.activeBranchId = branchId;
        state.activePathIds = [];
      });

      // DexieDB に非同期永続化
      db.conversations.put(conversation).catch(console.error);
      db.branches.put(branch).catch(console.error);

      return conversationId;
    },

    deleteConversation(conversationId: string) {
      const state = get();
      const conversation = state.conversations[conversationId];
      if (!conversation) return;

      // ストアから関連データを削除
      set((draft) => {
        // 関連メッセージを削除
        for (const [msgId, msg] of Object.entries(draft.messages)) {
          if (msg.conversationId === conversationId) {
            delete draft.messages[msgId];
          }
        }
        // 関連ブランチを削除
        for (const [brId, br] of Object.entries(draft.branches)) {
          if (br.conversationId === conversationId) {
            delete draft.branches[brId];
          }
        }
        // 会話を削除
        delete draft.conversations[conversationId];

        // アクティブ会話の場合はクリア
        if (draft.activeConversationId === conversationId) {
          draft.activeConversationId = null;
          draft.activeBranchId = null;
          draft.activePathIds = [];
        }
      });

      // DexieDB からカスケード削除
      db.deleteConversation(conversationId).catch(console.error);
    },

    selectConversation(conversationId: string) {
      const state = get();
      const conversation = state.conversations[conversationId];
      if (!conversation) return;

      set((draft) => {
        draft.activeConversationId = conversationId;
        draft.activeBranchId = conversation.rootBranchId;
        draft.activePathIds = [];
      });

      // DexieDB から全メッセージとブランチを読み込む
      Promise.all([
        db.messages.where("conversationId").equals(conversationId).toArray(),
        db.branches.where("conversationId").equals(conversationId).toArray(),
      ])
        .then(([messages, branches]) => {
          const messagesMap: Record<string, Message> = {};
          for (const msg of messages) {
            messagesMap[msg.id] = msg;
          }

          const branchesMap: Record<string, Branch> = {};
          for (const br of branches) {
            branchesMap[br.id] = br;
          }

          // ルートブランチの leafMessageId からアクティブパスを計算
          const rootBranch = branchesMap[conversation.rootBranchId];
          const leafMessageId = rootBranch?.leafMessageId || "";
          const activePathIds = computeActivePath(messagesMap, leafMessageId);

          set((draft) => {
            // 他の会話のメッセージ・ブランチを除外し、対象会話のデータのみ設定
            const existingMessages: Record<string, Message> = {};
            for (const [id, msg] of Object.entries(draft.messages)) {
              if (msg.conversationId !== conversationId) {
                existingMessages[id] = msg;
              }
            }
            draft.messages = { ...existingMessages, ...messagesMap };

            const existingBranches: Record<string, Branch> = {};
            for (const [id, br] of Object.entries(draft.branches)) {
              if (br.conversationId !== conversationId) {
                existingBranches[id] = br;
              }
            }
            draft.branches = { ...existingBranches, ...branchesMap };

            draft.activePathIds = activePathIds;
          });
        })
        .catch(console.error);
    },

    updateTitle(conversationId: string, title: string) {
      set((draft) => {
        const conversation = draft.conversations[conversationId];
        if (!conversation) return;
        conversation.title = title;
        conversation.updatedAt = Date.now();
      });

      // DexieDB に永続化
      const conversation = get().conversations[conversationId];
      if (conversation) {
        db.conversations.put({ ...conversation }).catch(console.error);
      }
    },

    addMessage(message: Message) {
      set((draft) => {
        draft.messages[message.id] = message;
        draft.activePathIds.push(message.id);

        // アクティブブランチの leafMessageId を更新
        if (draft.activeBranchId) {
          const branch = draft.branches[draft.activeBranchId];
          if (branch) {
            branch.leafMessageId = message.id;
          }
        }

        // 会話の updatedAt を更新
        const conversation = draft.conversations[message.conversationId];
        if (conversation) {
          conversation.updatedAt = Date.now();
        }
      });

      // DexieDB に非同期永続化
      db.messages.put({ ...message }).catch(console.error);

      // ブランチの leafMessageId も永続化
      const state = get();
      if (state.activeBranchId) {
        const branch = state.branches[state.activeBranchId];
        if (branch) {
          db.branches.put({ ...branch }).catch(console.error);
        }
      }

      // 会話の updatedAt も永続化
      const conversation = state.conversations[message.conversationId];
      if (conversation) {
        db.conversations.put({ ...conversation }).catch(console.error);
      }
    },

    updateStreamingContent(messageId: string, chunk: string) {
      set((draft) => {
        const message = draft.messages[messageId];
        if (!message) return;

        message.content += chunk;
        draft.isStreaming = true;
        draft.streamingMessageId = messageId;
      });
    },

    finalizeMessage(messageId: string, content: string) {
      set((draft) => {
        const message = draft.messages[messageId];
        if (!message) return;

        message.content = content;
        draft.isStreaming = false;
        draft.streamingMessageId = null;
      });

      // DexieDB に永続化
      const message = get().messages[messageId];
      if (message) {
        db.messages.put({ ...message }).catch(console.error);
      }
    },

    createBranch(parentMessageId: string): string {
      const state = get();
      const parentMessage = state.messages[parentMessageId];
      if (!parentMessage) return "";

      const branchId = generateId();
      const now = Date.now();

      const newBranch: Branch = {
        id: branchId,
        conversationId: parentMessage.conversationId,
        parentMessageId,
        leafMessageId: parentMessageId,
        createdAt: now,
      };

      // activePathIds を分岐点までのパスに更新
      const activePathIds = computeActivePath(state.messages, parentMessageId);

      set((draft) => {
        draft.branches[branchId] = newBranch;
        draft.messages[parentMessageId].childBranchIds.push(branchId);
        draft.activeBranchId = branchId;
        draft.activePathIds = activePathIds;
      });

      // DexieDB に永続化
      db.branches.put({ ...newBranch }).catch(console.error);

      // ソースメッセージの childBranchIds も永続化
      const updatedMessage = get().messages[parentMessageId];
      if (updatedMessage) {
        db.messages.put({ ...updatedMessage }).catch(console.error);
      }

      return branchId;
    },

    selectBranch(branchId: string) {
      const state = get();
      const branch = state.branches[branchId];
      if (!branch) return;

      const activePathIds = computeActivePath(
        state.messages,
        branch.leafMessageId,
      );

      set((draft) => {
        draft.activeBranchId = branchId;
        draft.activePathIds = activePathIds;
      });
    },

    setError(error: string | null) {
      set((draft) => {
        draft.error = error;
      });
    },

    async loadFromDB() {
      const conversations = await db.conversations
        .orderBy("updatedAt")
        .reverse()
        .toArray();

      if (conversations.length === 0) return;

      const conversationsMap: Record<string, (typeof conversations)[0]> = {};
      for (const conv of conversations) {
        conversationsMap[conv.id] = conv;
      }

      const allMessages = await db.messages.toArray();
      const messagesMap: Record<string, Message> = {};
      for (const msg of allMessages) {
        messagesMap[msg.id] = msg;
      }

      const allBranches = await db.branches.toArray();
      const branchesMap: Record<string, Branch> = {};
      for (const br of allBranches) {
        branchesMap[br.id] = br;
      }

      // 最新の会話を選択
      const latestConversation = conversations[0];
      const rootBranch = branchesMap[latestConversation.rootBranchId];
      const leafMessageId = rootBranch?.leafMessageId || "";
      const activePathIds = computeActivePath(messagesMap, leafMessageId);

      set((draft) => {
        draft.conversations = conversationsMap;
        draft.messages = messagesMap;
        draft.branches = branchesMap;
        draft.activeConversationId = latestConversation.id;
        draft.activeBranchId = latestConversation.rootBranchId;
        draft.activePathIds = activePathIds;
      });
    },
  })),
);
