import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Message, Branch } from "~/types/conversation";

// モック状態
let mockActivePathIds: string[] = [];
let mockMessages: Record<string, Message> = {};
let mockBranches: Record<string, Branch> = {};
let mockIsStreaming = false;
let mockStreamingMessageId: string | null = null;
let mockError: string | null = null;
let mockActiveBranchId: string | null = null;
const mockRetryLastMessage = vi.fn();
const mockCreateBranch = vi.fn().mockReturnValue("new-branch-id");
const mockSelectBranch = vi.fn();
const mockGetChildBranches = vi.fn().mockReturnValue([]);
const mockGetChildBranchCount = vi.fn().mockReturnValue(0);

vi.mock("~/lib/conversation-store", () => ({
  useConversationStore: vi.fn((selector) => {
    const state = {
      activePathIds: mockActivePathIds,
      messages: mockMessages,
      branches: mockBranches,
      isStreaming: mockIsStreaming,
      streamingMessageId: mockStreamingMessageId,
      error: mockError,
      activeBranchId: mockActiveBranchId,
    };
    return selector ? selector(state) : state;
  }),
}));

vi.mock("~/hooks/useAIChat", () => ({
  useAIChat: () => ({
    retryLastMessage: mockRetryLastMessage,
  }),
}));

vi.mock("~/hooks/useBranch", () => ({
  useBranch: () => ({
    createBranch: mockCreateBranch,
    selectBranch: mockSelectBranch,
    getChildBranches: mockGetChildBranches,
    getChildBranchCount: mockGetChildBranchCount,
    activeBranch: mockActiveBranchId
      ? mockBranches[mockActiveBranchId] || null
      : null,
  }),
}));

import { MessageList } from "~/components/MessageList";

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

describe("MessageList ブランチ機能", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockActivePathIds = [];
    mockMessages = {};
    mockBranches = {};
    mockIsStreaming = false;
    mockStreamingMessageId = null;
    mockError = null;
    mockActiveBranchId = null;
    mockGetChildBranches.mockReturnValue([]);
    mockGetChildBranchCount.mockReturnValue(0);
  });

  describe("ブランチ作成ボタン", () => {
    it("各メッセージにブランチ作成ボタンが存在する", () => {
      const msg1 = createMessage({
        id: "msg-1",
        role: "user",
        content: "テスト",
      });
      const msg2 = createMessage({
        id: "msg-2",
        role: "assistant",
        content: "応答",
        parentId: "msg-1",
      });

      mockMessages = { "msg-1": msg1, "msg-2": msg2 };
      mockActivePathIds = ["msg-1", "msg-2"];

      render(<MessageList />);

      const branchButtons = screen.getAllByRole("button", {
        name: /ブランチ/i,
      });
      expect(branchButtons.length).toBeGreaterThanOrEqual(2);
    });

    it("ブランチ作成ボタン押下で createBranch を呼び出す", async () => {
      const user = userEvent.setup();
      const msg1 = createMessage({
        id: "msg-1",
        role: "user",
        content: "テスト",
      });

      mockMessages = { "msg-1": msg1 };
      mockActivePathIds = ["msg-1"];

      render(<MessageList />);

      const branchButton = screen.getByRole("button", {
        name: /ブランチ/i,
      });
      await user.click(branchButton);

      expect(mockCreateBranch).toHaveBeenCalledWith("msg-1");
    });
  });

  describe("ブランチインジケーター", () => {
    it("子ブランチが存在するメッセージにブランチインジケーターを表示する", () => {
      const childBranch: Branch = {
        id: "branch-child",
        conversationId: "conv-1",
        parentMessageId: "msg-1",
        leafMessageId: "msg-3",
        createdAt: 2000,
      };

      const msg1 = createMessage({
        id: "msg-1",
        role: "user",
        content: "テスト",
        childBranchIds: ["branch-child"],
      });

      mockMessages = { "msg-1": msg1 };
      mockBranches = { "branch-child": childBranch };
      mockActivePathIds = ["msg-1"];
      mockGetChildBranchCount.mockReturnValue(1);
      mockGetChildBranches.mockReturnValue([childBranch]);

      render(<MessageList />);

      const indicator = screen.getByTestId("branch-indicator-msg-1");
      expect(indicator).toBeInTheDocument();
    });

    it("ブランチインジケーターにブランチ数を表示する", () => {
      const msg1 = createMessage({
        id: "msg-1",
        role: "user",
        content: "テスト",
        childBranchIds: ["branch-1", "branch-2"],
      });

      mockMessages = { "msg-1": msg1 };
      mockActivePathIds = ["msg-1"];
      mockGetChildBranchCount.mockReturnValue(2);

      render(<MessageList />);

      const indicator = screen.getByTestId("branch-indicator-msg-1");
      expect(indicator).toHaveTextContent("2");
    });

    it("子ブランチがないメッセージにはインジケーターを表示しない", () => {
      const msg1 = createMessage({
        id: "msg-1",
        role: "user",
        content: "テスト",
        childBranchIds: [],
      });

      mockMessages = { "msg-1": msg1 };
      mockActivePathIds = ["msg-1"];
      mockGetChildBranchCount.mockReturnValue(0);

      render(<MessageList />);

      expect(
        screen.queryByTestId("branch-indicator-msg-1"),
      ).not.toBeInTheDocument();
    });

    it("インジケータークリックでブランチ一覧ポップオーバーを表示する", async () => {
      const user = userEvent.setup();
      const childBranch: Branch = {
        id: "branch-child",
        conversationId: "conv-1",
        parentMessageId: "msg-1",
        leafMessageId: "msg-3",
        createdAt: 2000,
      };

      const msg1 = createMessage({
        id: "msg-1",
        role: "user",
        content: "テスト",
        childBranchIds: ["branch-child"],
      });

      mockMessages = { "msg-1": msg1 };
      mockBranches = { "branch-child": childBranch };
      mockActivePathIds = ["msg-1"];
      mockGetChildBranchCount.mockReturnValue(1);
      mockGetChildBranches.mockReturnValue([childBranch]);

      render(<MessageList />);

      const indicator = screen.getByTestId("branch-indicator-msg-1");
      await user.click(indicator);

      // ポップオーバーが表示される
      const popover = screen.getByTestId("branch-popover-msg-1");
      expect(popover).toBeInTheDocument();
    });

    it("ポップオーバーからブランチ選択で selectBranch を呼び出す", async () => {
      const user = userEvent.setup();
      const childBranch: Branch = {
        id: "branch-child",
        conversationId: "conv-1",
        parentMessageId: "msg-1",
        leafMessageId: "msg-3",
        createdAt: 2000,
      };

      const msg1 = createMessage({
        id: "msg-1",
        role: "user",
        content: "テスト",
        childBranchIds: ["branch-child"],
      });

      mockMessages = { "msg-1": msg1 };
      mockBranches = { "branch-child": childBranch };
      mockActivePathIds = ["msg-1"];
      mockGetChildBranchCount.mockReturnValue(1);
      mockGetChildBranches.mockReturnValue([childBranch]);

      render(<MessageList />);

      // インジケータークリックでポップオーバーを開く
      const indicator = screen.getByTestId("branch-indicator-msg-1");
      await user.click(indicator);

      // ブランチを選択
      const branchOption = screen.getByTestId(
        "branch-option-branch-child",
      );
      await user.click(branchOption);

      expect(mockSelectBranch).toHaveBeenCalledWith("branch-child");
    });
  });
});
