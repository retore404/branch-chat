import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useConversationStore } from "~/lib/conversation-store";
import { ConversationList } from "~/components/ConversationList";

vi.mock("~/lib/db", () => ({
  db: {
    conversations: {
      put: vi.fn().mockResolvedValue(undefined),
      orderBy: vi.fn().mockReturnValue({
        reverse: vi.fn().mockReturnValue({
          toArray: vi.fn().mockResolvedValue([]),
        }),
      }),
      delete: vi.fn().mockResolvedValue(undefined),
    },
    messages: {
      put: vi.fn().mockResolvedValue(undefined),
      where: vi.fn().mockReturnValue({
        equals: vi.fn().mockReturnValue({
          toArray: vi.fn().mockResolvedValue([]),
          delete: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      toArray: vi.fn().mockResolvedValue([]),
    },
    branches: {
      put: vi.fn().mockResolvedValue(undefined),
      where: vi.fn().mockReturnValue({
        equals: vi.fn().mockReturnValue({
          toArray: vi.fn().mockResolvedValue([]),
          delete: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      toArray: vi.fn().mockResolvedValue([]),
    },
    deleteConversation: vi.fn().mockResolvedValue(undefined),
  },
}));

function resetStore() {
  useConversationStore.setState({
    conversations: {},
    messages: {},
    branches: {},
    activeConversationId: null,
    activeBranchId: null,
    activePathIds: [],
    isStreaming: false,
    streamingMessageId: null,
    error: null,
  });
}

function setupConversations() {
  useConversationStore.setState({
    conversations: {
      "conv-1": {
        id: "conv-1",
        title: "最初の会話",
        rootBranchId: "branch-1",
        createdAt: 1000,
        updatedAt: 1000,
      },
      "conv-2": {
        id: "conv-2",
        title: "最新の会話",
        rootBranchId: "branch-2",
        createdAt: 2000,
        updatedAt: 3000,
      },
    },
    branches: {
      "branch-1": {
        id: "branch-1",
        conversationId: "conv-1",
        parentMessageId: "",
        leafMessageId: "",
        createdAt: 1000,
      },
      "branch-2": {
        id: "branch-2",
        conversationId: "conv-2",
        parentMessageId: "",
        leafMessageId: "",
        createdAt: 2000,
      },
    },
    activeConversationId: "conv-2",
    activeBranchId: "branch-2",
    activePathIds: [],
    isStreaming: false,
    streamingMessageId: null,
    error: null,
  });
}

describe("ConversationList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStore();
  });

  it("会話一覧を updatedAt 降順で表示する", () => {
    setupConversations();
    render(<ConversationList />);

    const items = screen.getAllByTestId("conversation-item");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("最新の会話")).toBeInTheDocument();
    expect(within(items[1]).getByText("最初の会話")).toBeInTheDocument();
  });

  it("新規会話作成ボタンを表示する", () => {
    render(<ConversationList />);

    expect(screen.getByTestId("new-conversation-button")).toBeInTheDocument();
  });

  it("新規会話作成ボタン押下で会話を作成する", async () => {
    const user = userEvent.setup();
    render(<ConversationList />);

    await user.click(screen.getByTestId("new-conversation-button"));

    const state = useConversationStore.getState();
    expect(Object.keys(state.conversations)).toHaveLength(1);
    expect(state.activeConversationId).toBeTruthy();
  });

  it("会話クリックで selectConversation を呼び出す", async () => {
    const user = userEvent.setup();
    setupConversations();
    render(<ConversationList />);

    const items = screen.getAllByTestId("conversation-item");
    await user.click(items[1]); // 「最初の会話」をクリック

    const state = useConversationStore.getState();
    expect(state.activeConversationId).toBe("conv-1");
  });

  it("アクティブな会話をハイライト表示する", () => {
    setupConversations();
    render(<ConversationList />);

    const items = screen.getAllByTestId("conversation-item");
    // conv-2 がアクティブ（最初の項目）
    expect(items[0]).toHaveAttribute("data-active", "true");
    expect(items[1]).toHaveAttribute("data-active", "false");
  });

  it("削除ボタン押下で確認後に会話を削除する", async () => {
    const user = userEvent.setup();
    setupConversations();

    // window.confirm をモック
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(<ConversationList />);

    const deleteButtons = screen.getAllByTestId("delete-conversation-button");
    await user.click(deleteButtons[0]); // 最初の項目（conv-2）の削除ボタン

    expect(window.confirm).toHaveBeenCalled();
    const state = useConversationStore.getState();
    expect(state.conversations["conv-2"]).toBeUndefined();
  });

  it("削除確認でキャンセルした場合は削除しない", async () => {
    const user = userEvent.setup();
    setupConversations();

    vi.spyOn(window, "confirm").mockReturnValue(false);

    render(<ConversationList />);

    const deleteButtons = screen.getAllByTestId("delete-conversation-button");
    await user.click(deleteButtons[0]);

    const state = useConversationStore.getState();
    expect(Object.keys(state.conversations)).toHaveLength(2);
  });

  it("タイトルのインライン編集ができる", async () => {
    const user = userEvent.setup();
    setupConversations();

    render(<ConversationList />);

    // タイトルをダブルクリックで編集モードに
    const titleElements = screen.getAllByTestId("conversation-title");
    await user.dblClick(titleElements[0]);

    // 入力フィールドが表示される
    const input = screen.getByTestId("title-edit-input");
    expect(input).toBeInTheDocument();

    // 新しいタイトルを入力して Enter
    await user.clear(input);
    await user.type(input, "更新されたタイトル{Enter}");

    const state = useConversationStore.getState();
    expect(state.conversations["conv-2"].title).toBe("更新されたタイトル");
  });

  it("会話がない場合は空の状態を表示する", () => {
    render(<ConversationList />);

    expect(screen.queryAllByTestId("conversation-item")).toHaveLength(0);
  });
});
