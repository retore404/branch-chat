import Dexie from "dexie";
import type { Conversation, Message, Branch } from "~/types/conversation";

class BranchChatDB extends Dexie {
  conversations!: Dexie.Table<Conversation, string>;
  messages!: Dexie.Table<Message, string>;
  branches!: Dexie.Table<Branch, string>;

  constructor() {
    super("BranchChatDB");

    this.version(1).stores({
      conversations: "id, updatedAt",
      messages: "id, conversationId, parentId, createdAt",
      branches: "id, conversationId, parentMessageId",
    });
  }

  async deleteConversation(conversationId: string): Promise<void> {
    await this.transaction(
      "rw",
      [this.conversations, this.messages, this.branches],
      async () => {
        await this.messages
          .where("conversationId")
          .equals(conversationId)
          .delete();
        await this.branches
          .where("conversationId")
          .equals(conversationId)
          .delete();
        await this.conversations.delete(conversationId);
      },
    );
  }
}

export const db = new BranchChatDB();
