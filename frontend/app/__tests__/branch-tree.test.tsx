import { render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useConversationStore } from "~/lib/conversation-store";
import { BranchTree } from "~/components/BranchTree";
import type { Message, Branch, Conversation } from "~/types/conversation";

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

function setupTreeData() {
  const convId = "conv-1";
  const rootBranchId = "branch-root";
  const childBranchId1 = "branch-child-1";
  const childBranchId2 = "branch-child-2";

  const conversations: Record<string, Conversation> = {
    [convId]: {
      id: convId,
      title: "テスト会話",
      rootBranchId,
      createdAt: 1000,
      updatedAt: 3000,
    },
  };

  const messages: Record<string, Message> = {
    "msg-1": {
      id: "msg-1",
      conversationId: convId,
      parentId: null,
      role: "user",
      content: "最初の質問メッセージです。これは長い内容です。ここからさらに追加のテキストが続きます。",
      createdAt: 1000,
      childBranchIds: [childBranchId1],
    },
    "msg-2": {
      id: "msg-2",
      conversationId: convId,
      parentId: "msg-1",
      role: "assistant",
      content: "最初の回答メッセージです",
      createdAt: 1001,
      childBranchIds: [childBranchId2],
    },
    // childBranch1 のメッセージ（msg-1 から分岐）
    "msg-3": {
      id: "msg-3",
      conversationId: convId,
      parentId: "msg-1",
      role: "user",
      content: "ブランチ1での質問",
      createdAt: 2000,
      childBranchIds: [],
    },
    "msg-4": {
      id: "msg-4",
      conversationId: convId,
      parentId: "msg-3",
      role: "assistant",
      content: "ブランチ1での回答",
      createdAt: 2001,
      childBranchIds: [],
    },
    // childBranch2 のメッセージ（msg-2 から分岐）
    "msg-5": {
      id: "msg-5",
      conversationId: convId,
      parentId: "msg-2",
      role: "user",
      content: "ブランチ2での質問",
      createdAt: 3000,
      childBranchIds: [],
    },
  };

  const branches: Record<string, Branch> = {
    [rootBranchId]: {
      id: rootBranchId,
      conversationId: convId,
      parentMessageId: "",
      leafMessageId: "msg-2",
      createdAt: 1000,
    },
    [childBranchId1]: {
      id: childBranchId1,
      conversationId: convId,
      parentMessageId: "msg-1",
      leafMessageId: "msg-4",
      createdAt: 2000,
    },
    [childBranchId2]: {
      id: childBranchId2,
      conversationId: convId,
      parentMessageId: "msg-2",
      leafMessageId: "msg-5",
      createdAt: 3000,
    },
  };

  useConversationStore.setState({
    conversations,
    messages,
    branches,
    activeConversationId: convId,
    activeBranchId: rootBranchId,
    activePathIds: ["msg-1", "msg-2"],
    isStreaming: false,
    streamingMessageId: null,
    error: null,
  });

  return { convId, rootBranchId, childBranchId1, childBranchId2 };
}

describe("BranchTree", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStore();
  });

  it("会話未選択時はツリーを表示しない", () => {
    render(<BranchTree />);
    expect(screen.getByTestId("branch-tree")).toBeInTheDocument();
    expect(
      screen.getByText("会話を選択してください"),
    ).toBeInTheDocument();
  });

  it("各ブランチのノードを表示する", () => {
    setupTreeData();
    render(<BranchTree />);

    // 全ブランチが表示される
    const nodes = screen.getAllByTestId(/^branch-node-/);
    expect(nodes.length).toBe(3); // root, child1, child2
  });

  it("ブランチノードにメッセージの先頭30文字程度を表示する", () => {
    setupTreeData();
    render(<BranchTree />);

    // ルートブランチは parentMessageId が空なので "ルート" 表示
    expect(screen.getByTestId("branch-node-branch-root")).toHaveTextContent(
      "ルート",
    );
    // 子ブランチは分岐元メッセージの先頭を表示
    expect(
      screen.getByTestId("branch-node-branch-child-1"),
    ).toHaveTextContent("最初の質問メッセージです。これは長い内容です。ここからさらに...");
  });

  it("アクティブブランチがハイライト表示される", () => {
    const { rootBranchId } = setupTreeData();
    render(<BranchTree />);

    const activeNode = screen.getByTestId(`branch-node-${rootBranchId}`);
    expect(activeNode.className).toContain("bg-blue");
  });

  it("非アクティブブランチはハイライトされない", () => {
    const { childBranchId1 } = setupTreeData();
    render(<BranchTree />);

    const inactiveNode = screen.getByTestId(
      `branch-node-${childBranchId1}`,
    );
    expect(inactiveNode.className).not.toContain("bg-blue");
  });

  it("ノードクリックでブランチが切り替わる", () => {
    const { childBranchId1 } = setupTreeData();
    render(<BranchTree />);

    const node = screen.getByTestId(`branch-node-${childBranchId1}`);
    fireEvent.click(node);

    const state = useConversationStore.getState();
    expect(state.activeBranchId).toBe(childBranchId1);
  });

  it("親子関係の接続線が表示される", () => {
    setupTreeData();
    render(<BranchTree />);

    // 子ブランチにインデント用のコネクタが存在する
    const connectors = screen.getAllByTestId(/^branch-connector-/);
    expect(connectors.length).toBeGreaterThan(0);
  });

  it("ツリーコンテナがスクロール可能である", () => {
    setupTreeData();
    render(<BranchTree />);

    const container = screen.getByTestId("branch-tree");
    expect(container.className).toContain("overflow");
  });
});
