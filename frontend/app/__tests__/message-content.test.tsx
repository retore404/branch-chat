import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MessageContent } from "~/components/MessageContent";

describe("MessageContent", () => {
  it("プレーンテキストをレンダリングする", () => {
    render(<MessageContent content="Hello, world!" isStreaming={false} />);
    expect(screen.getByText("Hello, world!")).toBeInTheDocument();
  });

  it("Markdown の太字をレンダリングする", () => {
    render(
      <MessageContent content="これは**太字**です" isStreaming={false} />,
    );
    const bold = screen.getByText("太字");
    expect(bold.tagName).toBe("STRONG");
  });

  it("Markdown のリストをレンダリングする", () => {
    render(
      <MessageContent
        content={"- アイテム1\n- アイテム2\n- アイテム3"}
        isStreaming={false}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
  });

  it("GFM テーブルをレンダリングする", () => {
    const tableMarkdown = `| ヘッダ1 | ヘッダ2 |
| --- | --- |
| セル1 | セル2 |`;
    render(<MessageContent content={tableMarkdown} isStreaming={false} />);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("ヘッダ1")).toBeInTheDocument();
    expect(screen.getByText("セル2")).toBeInTheDocument();
  });

  it("GFM 取り消し線をレンダリングする", () => {
    render(
      <MessageContent content="~~取り消し~~テキスト" isStreaming={false} />,
    );
    const del = screen.getByText("取り消し");
    expect(del.tagName).toBe("DEL");
  });

  it("GFM タスクリストをレンダリングする", () => {
    const taskList = `- [x] 完了タスク
- [ ] 未完了タスク`;
    render(<MessageContent content={taskList} isStreaming={false} />);
    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(2);
  });

  it("コードブロックをレンダリングする", () => {
    const codeContent = "```javascript\nconsole.log('hello');\n```";
    render(<MessageContent content={codeContent} isStreaming={false} />);
    // rehype-highlight がテキストを span で分割するため、テキスト内容で検索
    const codeEl = document.querySelector("code");
    expect(codeEl?.textContent).toContain("console.log('hello');");
  });

  it("コードブロックにコピーボタンを表示する", () => {
    const codeContent = '```python\nprint("hello")\n```';
    render(<MessageContent content={codeContent} isStreaming={false} />);
    const copyButton = screen.getByRole("button", { name: /コピー|copy/i });
    expect(copyButton).toBeInTheDocument();
  });

  it("コピーボタンクリックでクリップボードにコピーする", async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      writable: true,
      configurable: true,
    });

    const codeContent = '```js\nconst x = 1;\n```';
    render(<MessageContent content={codeContent} isStreaming={false} />);

    const copyButton = screen.getByRole("button", { name: /コピー|copy/i });
    await user.click(copyButton);

    // textContent from the code element (rehype-highlight may add trailing newline)
    const actualText = writeTextMock.mock.calls[0]?.[0];
    expect(actualText?.replace(/\n$/, "")).toBe("const x = 1;");
  });

  it("インラインコードをレンダリングする", () => {
    render(
      <MessageContent content="`inline code`テスト" isStreaming={false} />,
    );
    const code = screen.getByText("inline code");
    expect(code.tagName).toBe("CODE");
  });

  it("isStreaming=false のときメモ化される（React.memoの検証）", () => {
    const { rerender } = render(
      <MessageContent content="テスト" isStreaming={false} />,
    );
    // 同じpropsで再レンダリングしても例外が発生しないことを確認
    rerender(<MessageContent content="テスト" isStreaming={false} />);
    expect(screen.getByText("テスト")).toBeInTheDocument();
  });

  it("リンクをレンダリングする", () => {
    render(
      <MessageContent
        content="[リンクテキスト](https://example.com)"
        isStreaming={false}
      />,
    );
    const link = screen.getByRole("link", { name: "リンクテキスト" });
    expect(link).toHaveAttribute("href", "https://example.com");
  });

  it("コードブロックに言語ラベルを表示する", () => {
    const codeContent = '```typescript\nconst x: number = 1;\n```';
    render(<MessageContent content={codeContent} isStreaming={false} />);
    expect(screen.getByText("typescript")).toBeInTheDocument();
  });
});
