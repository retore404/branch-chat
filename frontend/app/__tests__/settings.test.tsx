import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

// SettingsStore モック
const mockSetApiKey = vi.fn();
const mockSetTheme = vi.fn();
let mockApiKey = "";
let mockTheme = "system";

vi.mock("~/lib/settings-store", () => ({
  useSettingsStore: vi.fn((selector) => {
    const state = {
      apiKey: mockApiKey,
      theme: mockTheme,
      setApiKey: mockSetApiKey,
      setTheme: mockSetTheme,
    };
    return selector ? selector(state) : state;
  }),
}));

import { Settings } from "~/components/Settings";

describe("Settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApiKey = "";
    mockTheme = "system";
  });

  describe("API キー設定", () => {
    it("API キー入力フィールドが表示される", () => {
      render(<Settings />);

      const input = screen.getByTestId("api-key-input");
      expect(input).toBeInTheDocument();
      expect(input).toHaveAttribute("type", "password");
    });

    it("API キー入力でストアに即座に反映する", async () => {
      const user = userEvent.setup();
      render(<Settings />);

      const input = screen.getByTestId("api-key-input");
      await user.clear(input);
      await user.type(input, "sk-ant-test123");

      expect(mockSetApiKey).toHaveBeenCalled();
    });

    it("表示/非表示トグルでパスワードフィールドの表示を切り替える", async () => {
      const user = userEvent.setup();
      render(<Settings />);

      const input = screen.getByTestId("api-key-input");
      expect(input).toHaveAttribute("type", "password");

      const toggle = screen.getByTestId("api-key-toggle");
      await user.click(toggle);

      expect(screen.getByTestId("api-key-input")).toHaveAttribute(
        "type",
        "text",
      );

      await user.click(toggle);
      expect(screen.getByTestId("api-key-input")).toHaveAttribute(
        "type",
        "password",
      );
    });

    it("既存の API キーが入力フィールドに表示される", () => {
      mockApiKey = "sk-existing-key";
      render(<Settings />);

      const input = screen.getByTestId("api-key-input");
      expect(input).toHaveValue("sk-existing-key");
    });
  });

  describe("テーマ設定", () => {
    it("テーマ選択が表示される", () => {
      render(<Settings />);

      const themeSelect = screen.getByTestId("theme-select");
      expect(themeSelect).toBeInTheDocument();
    });

    it("テーマ変更でストアに即座に反映する", async () => {
      const user = userEvent.setup();
      render(<Settings />);

      const themeSelect = screen.getByTestId("theme-select");
      await user.selectOptions(themeSelect, "dark");

      expect(mockSetTheme).toHaveBeenCalledWith("dark");
    });

    it("現在のテーマが選択状態で表示される", () => {
      mockTheme = "dark";
      render(<Settings />);

      const themeSelect = screen.getByTestId("theme-select");
      expect(themeSelect).toHaveValue("dark");
    });
  });

  describe("レイアウト", () => {
    it("設定画面のタイトルが表示される", () => {
      render(<Settings />);

      expect(screen.getByText("設定")).toBeInTheDocument();
    });

    it("API キーセクションのラベルが表示される", () => {
      render(<Settings />);

      expect(screen.getByText("API キー")).toBeInTheDocument();
    });

    it("テーマセクションのラベルが表示される", () => {
      render(<Settings />);

      expect(screen.getByText("テーマ")).toBeInTheDocument();
    });
  });
});
