import { type FormEvent, type KeyboardEvent, useState } from "react";
import { useConversationStore } from "~/lib/conversation-store";
import { useSettingsStore } from "~/lib/settings-store";

interface MessageInputProps {
  onSendMessage: (content: string) => void;
}

export function MessageInput({ onSendMessage }: MessageInputProps) {
  const [content, setContent] = useState("");
  const isStreaming = useConversationStore((s) => s.isStreaming);
  const apiKey = useSettingsStore((s) => s.apiKey);

  const hasApiKey = apiKey.length > 0;
  const isDisabled = isStreaming || !hasApiKey;
  const canSend = content.trim().length > 0 && !isDisabled;

  function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (!canSend) return;

    onSendMessage(content.trim());
    setContent("");
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  return (
    <div data-testid="message-input" className="p-4">
      {!hasApiKey && (
        <p className="mb-2 text-sm text-amber-600 dark:text-amber-400">
          API キーが設定されていません。設定画面から API
          キーを入力してください。
        </p>
      )}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isDisabled}
          placeholder={
            isDisabled
              ? isStreaming
                ? "応答を生成中..."
                : "API キーを設定してください"
              : "メッセージを入力..."
          }
          rows={1}
          className="flex-1 resize-none rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500 dark:focus:border-blue-400"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="送信"
          className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
        >
          送信
        </button>
      </form>
    </div>
  );
}
