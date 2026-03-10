import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// localStorage のモック
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      store = {};
    }),
    get length() {
      return Object.keys(store).length;
    },
    key: vi.fn((_index: number) => null),
  };
})();

Object.defineProperty(globalThis, "localStorage", { value: localStorageMock });

// matchMedia のモック
const matchMediaListeners: Array<(e: { matches: boolean }) => void> = [];
const matchMediaMock = vi.fn().mockImplementation((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(
    (_event: string, listener: (e: { matches: boolean }) => void) => {
      matchMediaListeners.push(listener);
    },
  ),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
}));

Object.defineProperty(globalThis, "matchMedia", { value: matchMediaMock });

// document.documentElement.classList のモック
const classListMock = {
  add: vi.fn(),
  remove: vi.fn(),
  contains: vi.fn(() => false),
  toggle: vi.fn(),
};

Object.defineProperty(document.documentElement, "classList", {
  value: classListMock,
  writable: true,
});

// 各テストで store を新しく作成するためのヘルパー
async function createStore() {
  vi.resetModules();
  const { useSettingsStore } = await import("~/lib/settings-store");
  return useSettingsStore;
}

describe("SettingsStore", () => {
  beforeEach(() => {
    localStorageMock.clear();
    vi.clearAllMocks();
    matchMediaListeners.length = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("初期状態", () => {
    it("初期状態が正しく設定されている", async () => {
      const useStore = await createStore();
      const state = useStore.getState();

      expect(state.apiKey).toBe("");
      expect(state.theme).toBe("system");
    });
  });

  describe("setApiKey", () => {
    it("API キーを保存し localStorage に書き込む", async () => {
      const useStore = await createStore();

      useStore.getState().setApiKey("sk-test-key-123");

      const state = useStore.getState();
      expect(state.apiKey).toBe("sk-test-key-123");
      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        "branch-chat-api-key",
        "sk-test-key-123",
      );
    });

    it("空文字で API キーをクリアできる", async () => {
      const useStore = await createStore();

      useStore.getState().setApiKey("sk-test-key-123");
      useStore.getState().setApiKey("");

      const state = useStore.getState();
      expect(state.apiKey).toBe("");
      expect(localStorageMock.setItem).toHaveBeenLastCalledWith(
        "branch-chat-api-key",
        "",
      );
    });
  });

  describe("setTheme", () => {
    it("テーマを light に設定し localStorage に書き込む", async () => {
      const useStore = await createStore();

      useStore.getState().setTheme("light");

      const state = useStore.getState();
      expect(state.theme).toBe("light");
      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        "branch-chat-theme",
        "light",
      );
    });

    it("テーマを dark に設定し HTML の class 属性を更新する", async () => {
      const useStore = await createStore();

      useStore.getState().setTheme("dark");

      expect(classListMock.add).toHaveBeenCalledWith("dark");
    });

    it("テーマを light に設定し HTML から dark クラスを除去する", async () => {
      const useStore = await createStore();

      useStore.getState().setTheme("light");

      expect(classListMock.remove).toHaveBeenCalledWith("dark");
    });

    it("テーマを system に設定し prefers-color-scheme に追従する", async () => {
      const useStore = await createStore();

      useStore.getState().setTheme("system");

      expect(matchMediaMock).toHaveBeenCalledWith(
        "(prefers-color-scheme: dark)",
      );
    });
  });

  describe("loadSettings", () => {
    it("localStorage から API キーを復元する", async () => {
      localStorageMock.setItem("branch-chat-api-key", "sk-restored-key");
      vi.mocked(localStorageMock.getItem).mockImplementation((key: string) => {
        if (key === "branch-chat-api-key") return "sk-restored-key";
        return null;
      });

      const useStore = await createStore();
      useStore.getState().loadSettings();

      const state = useStore.getState();
      expect(state.apiKey).toBe("sk-restored-key");
    });

    it("localStorage からテーマを復元する", async () => {
      vi.mocked(localStorageMock.getItem).mockImplementation((key: string) => {
        if (key === "branch-chat-theme") return "dark";
        return null;
      });

      const useStore = await createStore();
      useStore.getState().loadSettings();

      const state = useStore.getState();
      expect(state.theme).toBe("dark");
    });

    it("localStorage にデータがない場合はデフォルト値を維持する", async () => {
      vi.mocked(localStorageMock.getItem).mockReturnValue(null);

      const useStore = await createStore();
      useStore.getState().loadSettings();

      const state = useStore.getState();
      expect(state.apiKey).toBe("");
      expect(state.theme).toBe("system");
    });

    it("不正なテーマ値の場合はデフォルト値を使用する", async () => {
      vi.mocked(localStorageMock.getItem).mockImplementation((key: string) => {
        if (key === "branch-chat-theme") return "invalid-theme";
        return null;
      });

      const useStore = await createStore();
      useStore.getState().loadSettings();

      const state = useStore.getState();
      expect(state.theme).toBe("system");
    });
  });
});
