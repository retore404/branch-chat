import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// モック設定
const mockLoadFromDB = vi.fn().mockResolvedValue(undefined);
const mockLoadSettings = vi.fn();

vi.mock("~/lib/conversation-store", () => ({
  useConversationStore: vi.fn((selector) => {
    const state = {
      activeConversationId: null,
      loadFromDB: mockLoadFromDB,
    };
    return selector ? selector(state) : state;
  }),
}));

vi.mock("~/lib/settings-store", () => ({
  useSettingsStore: vi.fn((selector) => {
    const state = {
      loadSettings: mockLoadSettings,
    };
    return selector ? selector(state) : state;
  }),
}));

// 子コンポーネントのモック
vi.mock("~/components/ConversationList", () => ({
  ConversationList: () => (
    <div data-testid="conversation-list">ConversationList</div>
  ),
}));

vi.mock("~/components/MessageList", () => ({
  MessageList: () => <div data-testid="message-list">MessageList</div>,
}));

vi.mock("~/components/MessageInput", () => ({
  MessageInput: () => <div data-testid="message-input">MessageInput</div>,
}));

vi.mock("~/components/BranchTree", () => ({
  BranchTree: () => <div data-testid="branch-tree">BranchTree</div>,
}));

vi.mock("~/components/Settings", () => ({
  Settings: () => <div data-testid="settings">Settings</div>,
}));

import { ChatPage } from "~/components/ChatPage";

describe("ChatPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("アプリ起動時に loadFromDB と loadSettings を呼び出す", async () => {
    await act(async () => {
      render(<ChatPage />);
    });

    expect(mockLoadFromDB).toHaveBeenCalledOnce();
    expect(mockLoadSettings).toHaveBeenCalledOnce();
  });

  it("サイドバー（会話一覧）エリアを表示する", async () => {
    await act(async () => {
      render(<ChatPage />);
    });

    const sidebar = screen.getByTestId("sidebar");
    expect(sidebar).toBeInTheDocument();
    expect(screen.getByTestId("conversation-list")).toBeInTheDocument();
  });

  it("メインエリア（メッセージ表示 + 入力）を表示する", async () => {
    await act(async () => {
      render(<ChatPage />);
    });

    const mainArea = screen.getByTestId("main-area");
    expect(mainArea).toBeInTheDocument();
    expect(screen.getByTestId("message-list")).toBeInTheDocument();
    expect(screen.getByTestId("message-input")).toBeInTheDocument();
  });

  it("右パネル（ブランチツリー）エリアを表示する", async () => {
    await act(async () => {
      render(<ChatPage />);
    });

    const panel = screen.getByTestId("panel");
    expect(panel).toBeInTheDocument();
    expect(screen.getByTestId("branch-tree")).toBeInTheDocument();
  });

  it("3カラムレイアウトで構成される", async () => {
    await act(async () => {
      render(<ChatPage />);
    });

    const layout = screen.getByTestId("chat-layout");
    expect(layout).toBeInTheDocument();
    // sidebar, main-area, panel の3要素が含まれる
    expect(screen.getByTestId("sidebar")).toBeInTheDocument();
    expect(screen.getByTestId("main-area")).toBeInTheDocument();
    expect(screen.getByTestId("panel")).toBeInTheDocument();
  });

  it("モバイルでサイドバーとパネルの開閉ボタンを表示する", async () => {
    await act(async () => {
      render(<ChatPage />);
    });

    const sidebarToggle = screen.getByTestId("sidebar-toggle");
    const panelToggle = screen.getByTestId("panel-toggle");
    expect(sidebarToggle).toBeInTheDocument();
    expect(panelToggle).toBeInTheDocument();
  });

  it("サイドバーに設定画面へのアクセスボタン（歯車アイコン）を表示する", async () => {
    await act(async () => {
      render(<ChatPage />);
    });

    const settingsButton = screen.getByTestId("settings-button");
    expect(settingsButton).toBeInTheDocument();
  });

  it("設定ボタンを押下すると設定画面が表示される", async () => {
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();

    await act(async () => {
      render(<ChatPage />);
    });

    // 設定パネルは初期状態では非表示
    expect(screen.queryByTestId("settings")).not.toBeInTheDocument();

    const settingsButton = screen.getByTestId("settings-button");
    await user.click(settingsButton);

    expect(screen.getByTestId("settings")).toBeInTheDocument();
  });
});
