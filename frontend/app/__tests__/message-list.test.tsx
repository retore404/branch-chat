import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Message } from "~/types/conversation";

// モック状態
let mockActivePathIds: string[] = [];
let mockMessages: Record<string, Message> = {};
let mockIsStreaming = false;
let mockStreamingMessageId: string | null = null;
let mockError: string | null = null;
const mockSetError = vi.fn();
const mockRetryLastMessage = vi.fn();

vi.mock("~/lib/conversation-store", () => ({
  useConversationStore: vi.fn((selector) => {
    const state = {
      activePathIds: mockActivePathIds,
      messages: mockMessages,
      isStreaming: mockIsStreaming,
      streamingMessageId: mockStreamingMessageId,
      error: mockError,
      setError: mockSetError,
    };
    return selector ? selector(state) : state;
  }),
}));

vi.mock("~/hooks/useAIChat", () => ({
  useAIChat: () => ({
    retryLastMessage: mockRetryLastMessage,
  }),
}));

import { MessageList } from "~/components/MessageList";

// ヘルパー: テスト用メッセージ作成
function createMessage(
  overrides: Partial<Message> & { id: string; role: "user" | "assistant" },
): Message {
  return {
    conversationId: "conv-1",
    parentId: null,
    content: "",
    createdAt: Date.now(),
    childBranchIds: [],
    ...overrides,
  };
}

describe("MessageList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockActivePathIds = [];
    mockMessages = {};
    mockIsStreaming = false;
    mockStreamingMessageId = null;
    mockError = null;
  });

  it("メッセージがない場合は空のメッセージリストを表示する", () => {
    render(<MessageList />);

    const list = screen.getByTestId("message-list");
    expect(list).toBeInTheDocument();
  });

  it("activePathIds に基づいてメッセージを順序通りに表示する", () => {
    const msg1 = createMessage({
      id: "msg-1",
      role: "user",
      content: "こんにちは",
      createdAt: 1000,
    });
    const msg2 = createMessage({
      id: "msg-2",
      role: "assistant",
      content: "はい、こんにちは！",
      parentId: "msg-1",
      createdAt: 2000,
    });
    const msg3 = createMessage({
      id: "msg-3",
      role: "user",
      content: "元気ですか？",
      parentId: "msg-2",
      createdAt: 3000,
    });

    mockMessages = { "msg-1": msg1, "msg-2": msg2, "msg-3": msg3 };
    mockActivePathIds = ["msg-1", "msg-2", "msg-3"];

    render(<MessageList />);

    const messages = screen.getAllByTestId(/^message-msg-/);
    expect(messages).toHaveLength(3);

    expect(screen.getByText("こんにちは")).toBeInTheDocument();
    expect(screen.getByText("はい、こんにちは！")).toBeInTheDocument();
    expect(screen.getByText("元気ですか？")).toBeInTheDocument();
  });

  it("ユーザーメッセージとアシスタントメッセージを視覚的に区別する", () => {
    const userMsg = createMessage({
      id: "msg-1",
      role: "user",
      content: "ユーザーのメッセージ",
    });
    const assistantMsg = createMessage({
      id: "msg-2",
      role: "assistant",
      content: "アシスタントのメッセージ",
      parentId: "msg-1",
    });

    mockMessages = { "msg-1": userMsg, "msg-2": assistantMsg };
    mockActivePathIds = ["msg-1", "msg-2"];

    render(<MessageList />);

    const userElement = screen.getByTestId("message-msg-1");
    const assistantElement = screen.getByTestId("message-msg-2");

    // ユーザーとアシスタントで異なるロール表示がある
    expect(userElement).toHaveAttribute("data-role", "user");
    expect(assistantElement).toHaveAttribute("data-role", "assistant");
  });

  it("ユーザーメッセージにユーザーラベルを表示する", () => {
    const msg = createMessage({
      id: "msg-1",
      role: "user",
      content: "テスト",
    });

    mockMessages = { "msg-1": msg };
    mockActivePathIds = ["msg-1"];

    render(<MessageList />);

    expect(screen.getByText("You")).toBeInTheDocument();
  });

  it("アシスタントメッセージにアシスタントラベルを表示する", () => {
    const msg = createMessage({
      id: "msg-1",
      role: "assistant",
      content: "テスト",
    });

    mockMessages = { "msg-1": msg };
    mockActivePathIds = ["msg-1"];

    render(<MessageList />);

    expect(screen.getByText("AI")).toBeInTheDocument();
  });

  it("ストリーミング中のメッセージにローディングインジケーターを表示する", () => {
    const userMsg = createMessage({
      id: "msg-1",
      role: "user",
      content: "質問",
    });
    const streamingMsg = createMessage({
      id: "msg-2",
      role: "assistant",
      content: "回答中...",
      parentId: "msg-1",
    });

    mockMessages = { "msg-1": userMsg, "msg-2": streamingMsg };
    mockActivePathIds = ["msg-1", "msg-2"];
    mockIsStreaming = true;
    mockStreamingMessageId = "msg-2";

    render(<MessageList />);

    const indicator = screen.getByTestId("streaming-indicator");
    expect(indicator).toBeInTheDocument();
  });

  it("ストリーミング中でないメッセージにはローディングインジケーターを表示しない", () => {
    const msg = createMessage({
      id: "msg-1",
      role: "assistant",
      content: "完了したメッセージ",
    });

    mockMessages = { "msg-1": msg };
    mockActivePathIds = ["msg-1"];
    mockIsStreaming = false;

    render(<MessageList />);

    expect(screen.queryByTestId("streaming-indicator")).not.toBeInTheDocument();
  });

  it("エラー状態のときにエラーメッセージを表示する", () => {
    const msg = createMessage({
      id: "msg-1",
      role: "user",
      content: "エラーが出る質問",
    });

    mockMessages = { "msg-1": msg };
    mockActivePathIds = ["msg-1"];
    mockError = "APIに接続できませんでした";

    render(<MessageList />);

    expect(screen.getByTestId("error-message")).toBeInTheDocument();
    expect(screen.getByText("APIに接続できませんでした")).toBeInTheDocument();
  });

  it("エラー状態のときにリトライボタンを表示する", () => {
    const msg = createMessage({
      id: "msg-1",
      role: "user",
      content: "エラーが出る質問",
    });

    mockMessages = { "msg-1": msg };
    mockActivePathIds = ["msg-1"];
    mockError = "接続エラー";

    render(<MessageList />);

    const retryButton = screen.getByRole("button", {
      name: /リトライ|再送信|再試行/i,
    });
    expect(retryButton).toBeInTheDocument();
  });

  it("リトライボタンクリックで retryLastMessage を呼び出す", async () => {
    const user = userEvent.setup();
    const msg = createMessage({
      id: "msg-1",
      role: "user",
      content: "エラーが出る質問",
    });

    mockMessages = { "msg-1": msg };
    mockActivePathIds = ["msg-1"];
    mockError = "接続エラー";

    render(<MessageList />);

    const retryButton = screen.getByRole("button", {
      name: /リトライ|再送信|再試行/i,
    });
    await user.click(retryButton);

    expect(mockRetryLastMessage).toHaveBeenCalledOnce();
  });

  it("エラーがない場合はエラーメッセージを表示しない", () => {
    const msg = createMessage({
      id: "msg-1",
      role: "user",
      content: "正常なメッセージ",
    });

    mockMessages = { "msg-1": msg };
    mockActivePathIds = ["msg-1"];
    mockError = null;

    render(<MessageList />);

    expect(screen.queryByTestId("error-message")).not.toBeInTheDocument();
  });

  it("新しいメッセージ追加時に自動スクロールする", () => {
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    const msg1 = createMessage({
      id: "msg-1",
      role: "user",
      content: "メッセージ1",
    });

    mockMessages = { "msg-1": msg1 };
    mockActivePathIds = ["msg-1"];

    render(<MessageList />);

    // scrollIntoView が呼ばれることを確認
    expect(scrollIntoViewMock).toHaveBeenCalled();
  });

  it("activePathIds に存在しないメッセージ ID はスキップする", () => {
    const msg1 = createMessage({
      id: "msg-1",
      role: "user",
      content: "存在するメッセージ",
    });

    mockMessages = { "msg-1": msg1 };
    // msg-2 は messages に存在しない
    mockActivePathIds = ["msg-1", "msg-2"];

    render(<MessageList />);

    // message-msg-1 は存在するが message-msg-2 は存在しない
    expect(screen.getByTestId("message-msg-1")).toBeInTheDocument();
    expect(screen.queryByTestId("message-msg-2")).not.toBeInTheDocument();
    expect(screen.getByText("存在するメッセージ")).toBeInTheDocument();
  });

  it("ストリーミング中のメッセージの内容も表示する", () => {
    const streamingMsg = createMessage({
      id: "msg-1",
      role: "assistant",
      content: "途中まで生成されたテキスト",
    });

    mockMessages = { "msg-1": streamingMsg };
    mockActivePathIds = ["msg-1"];
    mockIsStreaming = true;
    mockStreamingMessageId = "msg-1";

    render(<MessageList />);

    expect(screen.getByText("途中まで生成されたテキスト")).toBeInTheDocument();
  });
});
