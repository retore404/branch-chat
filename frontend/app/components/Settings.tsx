import { useState, useCallback } from "react";
import { useSettingsStore } from "~/lib/settings-store";

export function Settings() {
  const apiKey = useSettingsStore((s) => s.apiKey);
  const theme = useSettingsStore((s) => s.theme);
  const provider = useSettingsStore((s) => s.provider);
  const setApiKey = useSettingsStore((s) => s.setApiKey);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const setProvider = useSettingsStore((s) => s.setProvider);

  const [showApiKey, setShowApiKey] = useState(false);

  const handleApiKeyChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setApiKey(e.target.value);
    },
    [setApiKey],
  );

  const handleThemeChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      setTheme(e.target.value as "light" | "dark" | "system");
    },
    [setTheme],
  );

  const handleProviderChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      setProvider(e.target.value as "anthropic" | "openai");
    },
    [setProvider],
  );

  const toggleShowApiKey = useCallback(() => {
    setShowApiKey((prev) => !prev);
  }, []);

  return (
    <div data-testid="settings" className="p-4 space-y-6">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        設定
      </h2>

      {/* プロバイダー設定 */}
      <div className="space-y-2">
        <label
          htmlFor="provider-select"
          className="block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          AI プロバイダー
        </label>
        <select
          id="provider-select"
          data-testid="provider-select"
          value={provider}
          onChange={handleProviderChange}
          className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="anthropic">Anthropic (Claude)</option>
          <option value="openai">OpenAI (GPT)</option>
        </select>
      </div>

      {/* API キー設定 */}
      <div className="space-y-2">
        <label
          htmlFor="api-key-input"
          className="block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          API キー
        </label>
        <div className="flex items-center gap-2">
          <input
            id="api-key-input"
            data-testid="api-key-input"
            type={showApiKey ? "text" : "password"}
            value={apiKey}
            onChange={handleApiKeyChange}
            placeholder={provider === "openai" ? "sk-..." : "sk-ant-..."}
            className="flex-1 px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            data-testid="api-key-toggle"
            type="button"
            onClick={toggleShowApiKey}
            className="px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
            aria-label={showApiKey ? "API キーを隠す" : "API キーを表示"}
          >
            {showApiKey ? "隠す" : "表示"}
          </button>
        </div>
      </div>

      {/* テーマ設定 */}
      <div className="space-y-2">
        <label
          htmlFor="theme-select"
          className="block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          テーマ
        </label>
        <select
          id="theme-select"
          data-testid="theme-select"
          value={theme}
          onChange={handleThemeChange}
          className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="system">システム</option>
          <option value="light">ライト</option>
          <option value="dark">ダーク</option>
        </select>
      </div>
    </div>
  );
}
