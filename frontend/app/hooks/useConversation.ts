import { useCallback, useMemo } from "react";
import { useConversationStore } from "~/lib/conversation-store";
import type { Conversation } from "~/types/conversation";

export function useConversation() {
  const conversations = useConversationStore((s) => s.conversations);
  const activeConversationId = useConversationStore(
    (s) => s.activeConversationId,
  );

  const conversationList: Conversation[] = useMemo(() => {
    return Object.values(conversations).sort(
      (a, b) => b.updatedAt - a.updatedAt,
    );
  }, [conversations]);

  const createConversation = useCallback((): string => {
    return useConversationStore.getState().createConversation();
  }, []);

  const deleteConversation = useCallback((conversationId: string): void => {
    useConversationStore.getState().deleteConversation(conversationId);
  }, []);

  const selectConversation = useCallback((conversationId: string): void => {
    useConversationStore.getState().selectConversation(conversationId);
  }, []);

  const updateTitle = useCallback(
    (conversationId: string, title: string): void => {
      useConversationStore.getState().updateTitle(conversationId, title);
    },
    [],
  );

  return {
    conversationList,
    activeConversationId,
    createConversation,
    deleteConversation,
    selectConversation,
    updateTitle,
  };
}
