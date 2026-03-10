import { useEffect, useRef, useState } from "react";
import { MessageContent } from "~/components/MessageContent";
import { useAIChat } from "~/hooks/useAIChat";
import { useBranch } from "~/hooks/useBranch";
import { useConversationStore } from "~/lib/conversation-store";

function BranchIndicator({
  messageId,
}: {
  messageId: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const { getChildBranchCount, getChildBranches, selectBranch } = useBranch();

  const count = getChildBranchCount(messageId);
  if (count === 0) return null;

  const childBranches = getChildBranches(messageId);

  return (
    <div className="relative inline-block">
      <button
        type="button"
        data-testid={`branch-indicator-${messageId}`}
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 hover:bg-purple-200 dark:hover:bg-purple-800 transition-colors"
        aria-label={`${count} ブランチ`}
      >
        <svg
          className="w-3 h-3"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6"
          />
        </svg>
        {count}
      </button>
      {isOpen && (
        <div
          data-testid={`branch-popover-${messageId}`}
          className="absolute z-10 mt-1 left-0 w-48 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-lg py-1"
        >
          {childBranches.map((branch) => (
            <button
              key={branch.id}
              type="button"
              data-testid={`branch-option-${branch.id}`}
              onClick={() => {
                selectBranch(branch.id);
                setIsOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              {branch.id.slice(0, 8)}...
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function MessageList() {
  const activePathIds = useConversationStore((s) => s.activePathIds);
  const messages = useConversationStore((s) => s.messages);
  const isStreaming = useConversationStore((s) => s.isStreaming);
  const streamingMessageId = useConversationStore((s) => s.streamingMessageId);
  const error = useConversationStore((s) => s.error);
  const { retryLastMessage } = useAIChat();
  const { createBranch } = useBranch();

  const bottomRef = useRef<HTMLDivElement>(null);

  // 新しいメッセージ追加時に自動スクロール
  const prevCountRef = useRef(0);
  const messageCount = activePathIds.length;
  useEffect(() => {
    if (messageCount !== prevCountRef.current) {
      prevCountRef.current = messageCount;
      if (
        bottomRef.current &&
        typeof bottomRef.current.scrollIntoView === "function"
      ) {
        bottomRef.current.scrollIntoView({ behavior: "smooth" });
      }
    }
  });

  // activePathIds からメッセージを取得（存在しない ID はスキップ）
  const visibleMessages = activePathIds
    .map((id) => messages[id])
    .filter(Boolean);

  return (
    <div data-testid="message-list" className="flex flex-col gap-4 p-4">
      {visibleMessages.map((msg) => {
        const isCurrentStreaming = isStreaming && streamingMessageId === msg.id;

        return (
          <div
            key={msg.id}
            data-testid={`message-${msg.id}`}
            data-role={msg.role}
            className={`group relative flex flex-col gap-1 rounded-lg p-4 ${
              msg.role === "user"
                ? "bg-blue-50 dark:bg-blue-950 ml-8"
                : "bg-gray-50 dark:bg-gray-900 mr-8"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                {msg.role === "user" ? "You" : "AI"}
              </div>
              <div className="flex items-center gap-1">
                <BranchIndicator messageId={msg.id} />
                <button
                  type="button"
                  onClick={() => createBranch(msg.id)}
                  className="opacity-0 group-hover:opacity-100 px-2 py-0.5 text-xs rounded bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 transition-all"
                  aria-label="ブランチ作成"
                >
                  ブランチ
                </button>
              </div>
            </div>
            <MessageContent content={msg.content} isStreaming={isCurrentStreaming} />
            {isCurrentStreaming && (
              <div
                data-testid="streaming-indicator"
                className="flex items-center gap-1 text-sm text-gray-400"
              >
                <span className="animate-pulse">...</span>
              </div>
            )}
          </div>
        );
      })}

      {error && (
        <div
          data-testid="error-message"
          className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950 dark:border-red-800 p-4 flex items-center justify-between"
        >
          <span className="text-red-700 dark:text-red-300 text-sm">
            {error}
          </span>
          <button
            type="button"
            onClick={retryLastMessage}
            className="ml-4 px-3 py-1 text-sm rounded bg-red-600 text-white hover:bg-red-700 transition-colors"
            aria-label="再試行"
          >
            再試行
          </button>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
