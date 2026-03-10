import { useConversationStore } from "~/lib/conversation-store";
import type { Branch } from "~/types/conversation";

interface TreeNode {
  branch: Branch;
  children: TreeNode[];
  label: string;
  depth: number;
}

function truncate(text: string, maxLength = 30): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}...`;
}

function buildTree(
  branches: Record<string, Branch>,
  messages: Record<string, import("~/types/conversation").Message>,
  rootBranchId: string,
): TreeNode {
  const rootBranch = branches[rootBranchId];

  function buildNode(branch: Branch, depth: number): TreeNode {
    const label =
      branch.parentMessageId && messages[branch.parentMessageId]
        ? truncate(messages[branch.parentMessageId].content)
        : "ルート";

    // このブランチのメッセージから分岐している子ブランチを探す
    const childBranches: Branch[] = [];
    for (const b of Object.values(branches)) {
      if (b.id === branch.id) continue;
      const parentMsg = messages[b.parentMessageId];
      if (!parentMsg) continue;

      // 親メッセージがこのブランチのパスに属しているか確認
      let msgId: string | null = branch.leafMessageId;
      while (msgId) {
        if (msgId === b.parentMessageId) {
          // ルートブランチの場合はパス上のメッセージから分岐
          // ただし他のブランチの子として既にカウントされていないか確認
          childBranches.push(b);
          break;
        }
        const msg = messages[msgId];
        if (!msg) break;
        msgId = msg.parentId;
      }
    }

    // 重複排除（直接の子ブランチのみ）
    const directChildren = childBranches.filter((child) => {
      // child の parentMessageId がこのブランチのパス上にあり、
      // かつ他の子ブランチのパス上にないものが直接の子
      for (const other of childBranches) {
        if (other.id === child.id) continue;
        // otherのパス上にchildの parentMessageId がある場合、childはotherの子
        let checkId: string | null = other.leafMessageId;
        while (checkId) {
          if (checkId === child.parentMessageId) {
            const checkMsg = messages[checkId];
            // otherのパス上にあるなら、childはotherの子であり、このブランチの直接の子ではない
            // ただし checkId が branch の parentMessageId と同じかそれより上の場合は除外しない
            if (checkId !== branch.parentMessageId) {
              return false;
            }
          }
          const msg = messages[checkId];
          if (!msg) break;
          checkId = msg.parentId;
        }
      }
      return true;
    });

    return {
      branch,
      label,
      depth,
      children: directChildren.map((child) => buildNode(child, depth + 1)),
    };
  }

  return buildNode(rootBranch, 0);
}

function BranchNode({
  node,
  activeBranchId,
  onSelect,
}: {
  node: TreeNode;
  activeBranchId: string | null;
  onSelect: (branchId: string) => void;
}) {
  const isActive = node.branch.id === activeBranchId;

  return (
    <div>
      {node.depth > 0 && (
        <div
          data-testid={`branch-connector-${node.branch.id}`}
          className="ml-3 border-l-2 border-gray-300 dark:border-gray-600 h-3"
        />
      )}
      <button
        type="button"
        data-testid={`branch-node-${node.branch.id}`}
        className={`w-full text-left px-3 py-2 rounded-md text-sm truncate transition-colors cursor-pointer ${
          isActive
            ? "bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 font-medium"
            : "hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300"
        }`}
        style={{ paddingLeft: `${node.depth * 16 + 12}px` }}
        onClick={() => onSelect(node.branch.id)}
      >
        {node.label}
      </button>
      {node.children.map((child) => (
        <BranchNode
          key={child.branch.id}
          node={child}
          activeBranchId={activeBranchId}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

export function BranchTree() {
  const branches = useConversationStore((s) => s.branches);
  const messages = useConversationStore((s) => s.messages);
  const activeBranchId = useConversationStore((s) => s.activeBranchId);
  const activeConversationId = useConversationStore(
    (s) => s.activeConversationId,
  );
  const conversations = useConversationStore((s) => s.conversations);
  const selectBranch = useConversationStore((s) => s.selectBranch);

  if (!activeConversationId || !conversations[activeConversationId]) {
    return (
      <div data-testid="branch-tree" className="p-4 overflow-auto h-full">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          会話を選択してください
        </p>
      </div>
    );
  }

  const conversation = conversations[activeConversationId];
  const rootBranchId = conversation.rootBranchId;

  if (!branches[rootBranchId]) {
    return (
      <div data-testid="branch-tree" className="p-4 overflow-auto h-full">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          ブランチがありません
        </p>
      </div>
    );
  }

  const tree = buildTree(branches, messages, rootBranchId);

  return (
    <div data-testid="branch-tree" className="p-3 overflow-auto h-full">
      <h3 className="text-sm font-semibold text-gray-600 dark:text-gray-400 mb-2 px-1">
        ブランチツリー
      </h3>
      <div className="space-y-0.5">
        <BranchNode
          node={tree}
          activeBranchId={activeBranchId}
          onSelect={selectBranch}
        />
      </div>
    </div>
  );
}
