export type Theme = "light" | "dark" | "system";

export interface SettingsState {
  apiKey: string;
  theme: Theme;
}

export interface SettingsActions {
  setApiKey(apiKey: string): void;
  setTheme(theme: Theme): void;
  loadSettings(): void;
}
