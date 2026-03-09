export interface Message {
  id: string;
  conversationId: string;
  parentId: string | null;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  childBranchIds: string[];
}

export interface Branch {
  id: string;
  conversationId: string;
  parentMessageId: string;
  leafMessageId: string;
  createdAt: number;
}

export interface Conversation {
  id: string;
  title: string;
  rootBranchId: string;
  createdAt: number;
  updatedAt: number;
}

export interface ConversationState {
  conversations: Record<string, Conversation>;
  messages: Record<string, Message>;
  branches: Record<string, Branch>;
  activeConversationId: string | null;
  activeBranchId: string | null;
  activePathIds: string[];
  isStreaming: boolean;
  streamingMessageId: string | null;
  error: string | null;
}

export interface ConversationActions {
  createConversation(): string;
  deleteConversation(conversationId: string): void;
  selectConversation(conversationId: string): void;
  updateTitle(conversationId: string, title: string): void;
  addMessage(message: Message): void;
  updateStreamingContent(messageId: string, chunk: string): void;
  finalizeMessage(messageId: string, content: string): void;
  createBranch(parentMessageId: string): string;
  selectBranch(branchId: string): void;
  setError(error: string | null): void;
  loadFromDB(): Promise<void>;
}
