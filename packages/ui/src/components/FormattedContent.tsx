import React, { useState } from "react";
import { IconCopy, IconCheck } from "./icons";

interface FormattedContentProps {
  content: string;
  className?: string;
}

function CodeCopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      type="button"
      className="btn ghost small"
      onClick={copy}
      title="Kopyala"
      style={{ padding: "2px 6px", height: 22, fontSize: 11, gap: 4 }}
    >
      {copied ? <IconCheck size={11} /> : <IconCopy size={11} />}
      <span>{copied ? "Kopyalandı" : "Kopyala"}</span>
    </button>
  );
}

function DiffBlock({ code }: { code: string }) {
  const lines = code.split("\n");
  return (
    <div className="diff-block-view">
      <div className="diff-block-bar">
        <span className="diff-badge">DIFF</span>
        <CodeCopyButton text={code} />
      </div>
      <pre className="diff-pre">
        {lines.map((line, i) => {
          let type = "ctx";
          if (line.startsWith("+") && !line.startsWith("+++")) type = "add";
          else if (line.startsWith("-") && !line.startsWith("---")) type = "del";
          else if (line.startsWith("@@")) type = "chunk";

          return (
            <div key={i} className={`diff-line ${type}`}>
              <span className="diff-num">{i + 1}</span>
              <span className="diff-text">{line}</span>
            </div>
          );
        })}
      </pre>
    </div>
  );
}

function StandardCodeBlock({ lang, code }: { lang: string; code: string }) {
  return (
    <div className="code-block-view">
      <div className="code-block-bar">
        <span className="code-badge mono">{lang || "code"}</span>
        <CodeCopyButton text={code} />
      </div>
      <pre className="code-pre mono">{code}</pre>
    </div>
  );
}

function renderInline(text: string): React.ReactNode[] {
  // Inline format parser for `code`, **bold**, *italic*
  const parts: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code key={match.index} className="inline-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(<strong key={match.index}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(<em key={match.index}>{token.slice(1, -1)}</em>);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  return parts;
}

export function FormattedContent({ content, className = "" }: FormattedContentProps) {
  if (!content) return null;

  // Split into code blocks and markdown prose
  const blocks: Array<{ type: "code" | "diff" | "text"; lang?: string; text: string }> = [];
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeBlockRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: "text", text: content.substring(lastIndex, match.index) });
    }
    const lang = (match[1] || "").toLowerCase();
    const code = match[2].trimEnd();
    if (lang === "diff" || (code.includes("\n+") && code.includes("\n-"))) {
      blocks.push({ type: "diff", text: code });
    } else {
      blocks.push({ type: "code", lang, text: code });
    }
    lastIndex = codeBlockRegex.lastIndex;
  }

  if (lastIndex < content.length) {
    blocks.push({ type: "text", text: content.substring(lastIndex) });
  }

  return (
    <div className={`formatted-content ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === "diff") {
          return <DiffBlock key={idx} code={block.text} />;
        }
        if (block.type === "code") {
          return <StandardCodeBlock key={idx} lang={block.lang || ""} code={block.text} />;
        }

        // Process text block line by line for bullet points, headers, paragraphs
        const lines = block.text.split("\n");
        const renderedElements: React.ReactNode[] = [];
        let currentList: React.ReactNode[] = [];

        const flushList = () => {
          if (currentList.length > 0) {
            renderedElements.push(
              <ul key={`list-${renderedElements.length}`} className="content-list">
                {currentList}
              </ul>
            );
            currentList = [];
          }
        };

        lines.forEach((line, lineIdx) => {
          const trimmed = line.trim();
          if (!trimmed) {
            flushList();
            return;
          }

          if (trimmed.startsWith("# ")) {
            flushList();
            renderedElements.push(
              <h4 key={lineIdx} className="content-h1">
                {renderInline(trimmed.slice(2))}
              </h4>
            );
          } else if (trimmed.startsWith("## ")) {
            flushList();
            renderedElements.push(
              <h5 key={lineIdx} className="content-h2">
                {renderInline(trimmed.slice(3))}
              </h5>
            );
          } else if (trimmed.startsWith("### ")) {
            flushList();
            renderedElements.push(
              <h6 key={lineIdx} className="content-h3">
                {renderInline(trimmed.slice(4))}
              </h6>
            );
          } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
            currentList.push(<li key={lineIdx}>{renderInline(trimmed.slice(2))}</li>);
          } else {
            flushList();
            renderedElements.push(
              <p key={lineIdx} className="content-p">
                {renderInline(line)}
              </p>
            );
          }
        });

        flushList();
        return <React.Fragment key={idx}>{renderedElements}</React.Fragment>;
      })}
    </div>
  );
}
