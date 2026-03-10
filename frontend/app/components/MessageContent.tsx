import { type ReactNode, memo, useCallback, useRef, useState } from "react";
import type { Components } from "react-markdown";
import Markdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";

interface MessageContentProps {
  content: string;
  isStreaming: boolean;
}

function CodeBlock({
  className,
  children,
}: { className?: string; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const codeRef = useRef<HTMLElement>(null);
  const match = /language-(\w+)/.exec(className || "");
  const language = match ? match[1] : "";

  const handleCopy = useCallback(() => {
    const text = codeRef.current?.textContent || "";
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, []);

  return (
    <div className="relative my-2 rounded-lg overflow-hidden bg-gray-800">
      <div className="flex items-center justify-between px-4 py-1.5 bg-gray-700 text-xs text-gray-300">
        {language && <span>{language}</span>}
        {!language && <span />}
        <button
          type="button"
          onClick={handleCopy}
          className="px-2 py-0.5 rounded text-xs hover:bg-gray-600 transition-colors"
          aria-label={copied ? "コピー済み" : "コピー"}
        >
          {copied ? "コピー済み" : "コピー"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-sm">
        <code ref={codeRef} className={className}>{children}</code>
      </pre>
    </div>
  );
}

const components: Components = {
  code({ className, children, ...props }) {
    const isBlock = /language-/.test(className || "");
    if (isBlock) {
      return <CodeBlock className={className}>{children}</CodeBlock>;
    }
    return (
      <code
        className="bg-gray-200 dark:bg-gray-700 px-1 py-0.5 rounded text-sm"
        {...props}
      >
        {children}
      </code>
    );
  },
  pre({ children }) {
    // pre タグは CodeBlock 内で処理するため、children をそのまま返す
    return <>{children}</>;
  },
  a({ href, children, ...props }) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-blue-600 dark:text-blue-400 hover:underline"
        {...props}
      >
        {children}
      </a>
    );
  },
};

function MessageContentInner({ content }: MessageContentProps) {
  return (
    <div className="prose dark:prose-invert max-w-none break-words">
      <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={components}>
        {content}
      </Markdown>
    </div>
  );
}

export const MessageContent = memo(MessageContentInner, (prev, next) => {
  // ストリーミング中は毎回再レンダリング、完了後はメモ化
  if (next.isStreaming) return false;
  return prev.content === next.content && prev.isStreaming === next.isStreaming;
});
