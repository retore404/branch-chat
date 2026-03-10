import { create } from "zustand";
import type {
  AIProvider,
  SettingsActions,
  SettingsState,
  Theme,
} from "~/types/settings";

type SettingsStore = SettingsState & SettingsActions;

const STORAGE_KEY_API_KEY = "branch-chat-api-key";
const STORAGE_KEY_THEME = "branch-chat-theme";
const STORAGE_KEY_PROVIDER = "branch-chat-provider";
const VALID_THEMES: Theme[] = ["light", "dark", "system"];
const VALID_PROVIDERS: AIProvider[] = ["anthropic", "openai"];

function applyTheme(theme: Theme): void {
  if (theme === "dark") {
    document.documentElement.classList.add("dark");
  } else if (theme === "light") {
    document.documentElement.classList.remove("dark");
  } else {
    // system: prefers-color-scheme に追従
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    if (mediaQuery.matches) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    mediaQuery.addEventListener("change", (e) => {
      if (e.matches) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    });
  }
}

export const useSettingsStore = create<SettingsStore>()((set) => ({
  apiKey: "",
  theme: "system" as Theme,
  provider: "anthropic" as AIProvider,

  setApiKey(apiKey: string) {
    set({ apiKey });
    localStorage.setItem(STORAGE_KEY_API_KEY, apiKey);
  },

  setTheme(theme: Theme) {
    set({ theme });
    localStorage.setItem(STORAGE_KEY_THEME, theme);
    applyTheme(theme);
  },

  setProvider(provider: AIProvider) {
    set({ provider });
    localStorage.setItem(STORAGE_KEY_PROVIDER, provider);
  },

  loadSettings() {
    const apiKey = localStorage.getItem(STORAGE_KEY_API_KEY) ?? "";
    const storedTheme = localStorage.getItem(STORAGE_KEY_THEME);
    const theme: Theme =
      storedTheme && VALID_THEMES.includes(storedTheme as Theme)
        ? (storedTheme as Theme)
        : "system";
    const storedProvider = localStorage.getItem(STORAGE_KEY_PROVIDER);
    const provider: AIProvider =
      storedProvider && VALID_PROVIDERS.includes(storedProvider as AIProvider)
        ? (storedProvider as AIProvider)
        : "anthropic";

    set({ apiKey, theme, provider });
    applyTheme(theme);
  },
}));
