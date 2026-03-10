import { useCallback } from "react";
import { useConversationStore } from "~/lib/conversation-store";
import type { Branch } from "~/types/conversation";

export function useBranch() {
  const branches = useConversationStore((s) => s.branches);
  const messages = useConversationStore((s) => s.messages);
  const activeBranchId = useConversationStore((s) => s.activeBranchId);

  const activeBranch: Branch | null =
    activeBranchId && branches[activeBranchId]
      ? branches[activeBranchId]
      : null;

  const createBranch = useCallback(
    (parentMessageId: string): string => {
      return useConversationStore.getState().createBranch(parentMessageId);
    },
    [],
  );

  const selectBranch = useCallback((branchId: string): void => {
    useConversationStore.getState().selectBranch(branchId);
  }, []);

  const getChildBranches = useCallback(
    (messageId: string): Branch[] => {
      const msg = messages[messageId];
      if (!msg) return [];
      return msg.childBranchIds
        .map((id) => branches[id])
        .filter(Boolean);
    },
    [messages, branches],
  );

  const getChildBranchCount = useCallback(
    (messageId: string): number => {
      const msg = messages[messageId];
      if (!msg) return 0;
      return msg.childBranchIds.length;
    },
    [messages],
  );

  return {
    activeBranch,
    createBranch,
    selectBranch,
    getChildBranches,
    getChildBranchCount,
  };
}
