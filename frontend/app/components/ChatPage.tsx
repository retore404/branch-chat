import { useEffect, useState } from "react";
import { BranchTree } from "~/components/BranchTree";
import { ConversationList } from "~/components/ConversationList";
import { MessageInput } from "~/components/MessageInput";
import { MessageList } from "~/components/MessageList";
import { Settings } from "~/components/Settings";
import { useAIChat } from "~/hooks/useAIChat";
import { useConversationStore } from "~/lib/conversation-store";
import { useSettingsStore } from "~/lib/settings-store";

export function ChatPage() {
  const loadFromDB = useConversationStore((s) => s.loadFromDB);
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const { sendMessage } = useAIChat();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    loadFromDB();
    loadSettings();
  }, [loadFromDB, loadSettings]);

  return (
    <div data-testid="chat-layout" className="flex h-screen overflow-hidden">
      {/* モバイル用トグルボタン */}
      <div className="fixed top-2 left-2 z-50 md:hidden">
        <button
          data-testid="sidebar-toggle"
          type="button"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="p-2 rounded-md bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200"
          aria-label="サイドバーを開く"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            role="img"
            aria-label="メニュー"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 6h16M4 12h16M4 18h16"
            />
          </svg>
        </button>
      </div>
      <div className="fixed top-2 right-2 z-50 md:hidden">
        <button
          data-testid="panel-toggle"
          type="button"
          onClick={() => setPanelOpen(!panelOpen)}
          className="p-2 rounded-md bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200"
          aria-label="ブランチツリーを開く"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            role="img"
            aria-label="ツリー"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 5l7 7-7 7"
            />
          </svg>
        </button>
      </div>

      {/* モバイル用オーバーレイ */}
      {(sidebarOpen || panelOpen) && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/30 md:hidden"
          onClick={() => {
            setSidebarOpen(false);
            setPanelOpen(false);
          }}
          aria-label="オーバーレイを閉じる"
        />
      )}

      {/* サイドバー（会話一覧） */}
      <aside
        data-testid="sidebar"
        className={`
          fixed inset-y-0 left-0 z-40 w-64 transform transition-transform duration-200
          bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700
          md:relative md:translate-x-0 md:flex md:shrink-0
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
        `}
      >
        <div className="flex flex-col h-full">
          <div className="flex items-center justify-between p-2 border-b border-gray-200 dark:border-gray-700">
            <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">
              会話
            </span>
            <button
              data-testid="settings-button"
              type="button"
              onClick={() => setSettingsOpen(!settingsOpen)}
              className="p-1.5 rounded-md text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
              aria-label="設定を開く"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </button>
          </div>
          {settingsOpen ? (
            <Settings />
          ) : (
            <ConversationList />
          )}
        </div>
      </aside>

      {/* メインエリア */}
      <main
        data-testid="main-area"
        className="flex flex-col flex-1 min-w-0 bg-white dark:bg-gray-950"
      >
        <div className="flex-1 overflow-y-auto">
          <MessageList />
        </div>
        <div className="border-t border-gray-200 dark:border-gray-700">
          <MessageInput onSendMessage={sendMessage} />
        </div>
      </main>

      {/* 右パネル（ブランチツリー） */}
      <aside
        data-testid="panel"
        className={`
          fixed inset-y-0 right-0 z-40 w-64 transform transition-transform duration-200
          bg-gray-50 dark:bg-gray-900 border-l border-gray-200 dark:border-gray-700
          md:relative md:translate-x-0 md:flex md:shrink-0
          ${panelOpen ? "translate-x-0" : "translate-x-full"}
        `}
      >
        <BranchTree />
      </aside>
    </div>
  );
}
