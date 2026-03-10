export type Theme = "light" | "dark" | "system";
export type AIProvider = "anthropic" | "openai";

export interface SettingsState {
  apiKey: string;
  theme: Theme;
  provider: AIProvider;
}

export interface SettingsActions {
  setApiKey(apiKey: string): void;
  setTheme(theme: Theme): void;
  setProvider(provider: AIProvider): void;
  loadSettings(): void;
}
