import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

// モック状態
let mockIsStreaming = false;
let mockApiKey = "test-api-key";

vi.mock("~/lib/conversation-store", () => ({
  useConversationStore: vi.fn((selector) => {
    const state = {
      isStreaming: mockIsStreaming,
    };
    return selector ? selector(state) : state;
  }),
}));

vi.mock("~/lib/settings-store", () => ({
  useSettingsStore: vi.fn((selector) => {
    const state = {
      apiKey: mockApiKey,
    };
    return selector ? selector(state) : state;
  }),
}));

import { MessageInput } from "~/components/MessageInput";

describe("MessageInput", () => {
  const mockOnSend = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsStreaming = false;
    mockApiKey = "test-api-key";
  });

  it("テキストエリアと送信ボタンを表示する", () => {
    render(<MessageInput onSendMessage={mockOnSend} />);

    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "送信" })).toBeInTheDocument();
  });

  it("テキストを入力できる", async () => {
    const user = userEvent.setup();
    render(<MessageInput onSendMessage={mockOnSend} />);

    const textarea = screen.getByRole("textbox");
    await user.type(textarea, "こんにちは");

    expect(textarea).toHaveValue("こんにちは");
  });

  it("空メッセージの場合は送信ボタンを無効化する", () => {
    render(<MessageInput onSendMessage={mockOnSend} />);

    const button = screen.getByRole("button", { name: "送信" });
    expect(button).toBeDisabled();
  });

  it("テキスト入力後は送信ボタンが有効になる", async () => {
    const user = userEvent.setup();
    render(<MessageInput onSendMessage={mockOnSend} />);

    const textarea = screen.getByRole("textbox");
    await user.type(textarea, "テスト");

    const button = screen.getByRole("button", { name: "送信" });
    expect(button).toBeEnabled();
  });

  it("送信ボタンクリックでメッセージを送信する", async () => {
    const user = userEvent.setup();
    render(<MessageInput onSendMessage={mockOnSend} />);

    const textarea = screen.getByRole("textbox");
    await user.type(textarea, "テストメッセージ");

    const button = screen.getByRole("button", { name: "送信" });
    await user.click(button);

    expect(mockOnSend).toHaveBeenCalledWith("テストメッセージ");
  });

  it("送信後にテキストエリアがクリアされる", async () => {
    const user = userEvent.setup();
    render(<MessageInput onSendMessage={mockOnSend} />);

    const textarea = screen.getByRole("textbox");
    await user.type(textarea, "テストメッセージ");
    await user.click(screen.getByRole("button", { name: "送信" }));

    expect(textarea).toHaveValue("");
  });

  it("Enter キー押下でメッセージを送信する", async () => {
    const user = userEvent.setup();
    render(<MessageInput onSendMessage={mockOnSend} />);

    const textarea = screen.getByRole("textbox");
    await user.type(textarea, "Enterで送信");
    await user.keyboard("{Enter}");

    expect(mockOnSend).toHaveBeenCalledWith("Enterで送信");
  });

  it("Shift+Enter で改行する（送信しない）", async () => {
    const user = userEvent.setup();
    render(<MessageInput onSendMessage={mockOnSend} />);

    const textarea = screen.getByRole("textbox");
    await user.type(textarea, "1行目");
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    await user.type(textarea, "2行目");

    expect(mockOnSend).not.toHaveBeenCalled();
    expect(textarea).toHaveValue("1行目\n2行目");
  });

  it("空メッセージで Enter 押下時は送信しない", async () => {
    const user = userEvent.setup();
    render(<MessageInput onSendMessage={mockOnSend} />);

    const textarea = screen.getByRole("textbox");
    await user.click(textarea);
    await user.keyboard("{Enter}");

    expect(mockOnSend).not.toHaveBeenCalled();
  });

  it("ストリーミング中はテキストエリアと送信ボタンを無効化する", () => {
    mockIsStreaming = true;
    render(<MessageInput onSendMessage={mockOnSend} />);

    const textarea = screen.getByRole("textbox");
    const button = screen.getByRole("button", { name: "送信" });
    expect(textarea).toBeDisabled();
    expect(button).toBeDisabled();
  });

  it("API キー未設定時は設定画面への誘導メッセージを表示する", () => {
    mockApiKey = "";
    render(<MessageInput onSendMessage={mockOnSend} />);

    expect(screen.getByText(/API キー/i)).toBeInTheDocument();
  });

  it("API キー未設定時は入力と送信を無効化する", () => {
    mockApiKey = "";
    render(<MessageInput onSendMessage={mockOnSend} />);

    const textarea = screen.getByRole("textbox");
    const button = screen.getByRole("button", { name: "送信" });
    expect(textarea).toBeDisabled();
    expect(button).toBeDisabled();
  });

  it("ホワイトスペースのみの場合は送信しない", async () => {
    const user = userEvent.setup();
    render(<MessageInput onSendMessage={mockOnSend} />);

    const textarea = screen.getByRole("textbox");
    await user.type(textarea, "   ");
    await user.keyboard("{Enter}");

    expect(mockOnSend).not.toHaveBeenCalled();
  });
});
