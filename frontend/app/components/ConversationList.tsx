import { useState, useCallback, type KeyboardEvent } from "react";
import { useConversation } from "~/hooks/useConversation";

export function ConversationList() {
  const {
    conversationList,
    activeConversationId,
    createConversation,
    deleteConversation,
    selectConversation,
    updateTitle,
  } = useConversation();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const handleCreate = useCallback(() => {
    createConversation();
  }, [createConversation]);

  const handleDelete = useCallback(
    (e: React.MouseEvent, conversationId: string) => {
      e.stopPropagation();
      if (window.confirm("この会話を削除しますか？")) {
        deleteConversation(conversationId);
      }
    },
    [deleteConversation],
  );

  const handleStartEdit = useCallback(
    (conversationId: string, title: string) => {
      setEditingId(conversationId);
      setEditingTitle(title);
    },
    [],
  );

  const handleConfirmEdit = useCallback(() => {
    if (editingId && editingTitle.trim()) {
      updateTitle(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle("");
  }, [editingId, editingTitle, updateTitle]);

  const handleEditKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        handleConfirmEdit();
      } else if (e.key === "Escape") {
        setEditingId(null);
        setEditingTitle("");
      }
    },
    [handleConfirmEdit],
  );

  return (
    <div data-testid="conversation-list" className="flex flex-col h-full">
      <div className="p-3 border-b border-gray-200 dark:border-gray-700">
        <button
          data-testid="new-conversation-button"
          type="button"
          onClick={handleCreate}
          className="w-full px-3 py-2 text-sm font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors"
        >
          新しい会話
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {conversationList.map((conv) => (
          <div
            key={conv.id}
            data-testid="conversation-item"
            data-active={conv.id === activeConversationId ? "true" : "false"}
            onClick={() => selectConversation(conv.id)}
            onKeyDown={() => {}}
            className={`
              flex items-center justify-between px-3 py-2 cursor-pointer text-sm
              border-b border-gray-100 dark:border-gray-800
              ${
                conv.id === activeConversationId
                  ? "bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                  : "hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300"
              }
            `}
          >
            <div className="flex-1 min-w-0 mr-2">
              {editingId === conv.id ? (
                <input
                  data-testid="title-edit-input"
                  type="text"
                  value={editingTitle}
                  onChange={(e) => setEditingTitle(e.target.value)}
                  onKeyDown={handleEditKeyDown}
                  onBlur={handleConfirmEdit}
                  className="w-full px-1 py-0.5 text-sm border border-blue-400 rounded outline-none bg-white dark:bg-gray-800"
                  autoFocus
                />
              ) : (
                <span
                  data-testid="conversation-title"
                  onDoubleClick={() => handleStartEdit(conv.id, conv.title)}
                  className="block truncate"
                >
                  {conv.title}
                </span>
              )}
            </div>
            <button
              data-testid="delete-conversation-button"
              type="button"
              onClick={(e) => handleDelete(e, conv.id)}
              className="shrink-0 p-1 text-gray-400 hover:text-red-500 transition-colors"
              aria-label="会話を削除"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
