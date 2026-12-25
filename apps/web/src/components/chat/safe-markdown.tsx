import React from "react";

/**
 * Renders safe Markdown (headings, horizontal rules, paragraphs, bold, italic,
 * inline code, bullet/numbered lists) strictly as React JSX nodes — NEVER uses
 * dangerouslySetInnerHTML, so untrusted catalog text or prompt-injection
 * strings cannot inject executable HTML.
 */
function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return tokens.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[12px] text-primary"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={i} className="italic text-muted-foreground">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export function SafeMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listType: "ul" | "ol" | null = null;

  const flushList = (keyBase: number) => {
    if (listItems.length === 0 || !listType) return;
    const Tag = listType;
    blocks.push(
      <Tag
        key={`list-${keyBase}`}
        className={
          listType === "ol"
            ? "my-2 list-decimal space-y-1 pl-5"
            : "my-2 list-disc space-y-1 pl-5"
        }
      >
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInline(item)}
          </li>
        ))}
      </Tag>,
    );
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushList(idx);
      blocks.push(<hr key={`hr-${idx}`} className="my-3 border-border" />);
      return;
    }
    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(line);
    if (headingMatch?.[2]) {
      flushList(idx);
      const level = headingMatch[1]?.length ?? 3;
      blocks.push(
        <p
          key={`h-${idx}`}
          className={
            level === 1
              ? "mt-3 mb-1.5 font-display text-lg font-medium text-foreground"
              : level === 2
                ? "mt-3 mb-1 font-display text-base font-medium text-foreground"
                : "mt-2.5 mb-1 text-sm font-semibold text-foreground"
          }
        >
          {renderInline(headingMatch[2])}
        </p>,
      );
      return;
    }
    const bulletMatch = /^[-*•]\s+(.*)$/.exec(line);
    if (bulletMatch?.[1]) {
      if (listType !== "ul") flushList(idx);
      listType = "ul";
      listItems.push(bulletMatch[1]);
      return;
    }
    const orderedMatch = /^\d+\.\s+(.*)$/.exec(line);
    if (orderedMatch?.[1]) {
      if (listType !== "ol") flushList(idx);
      listType = "ol";
      listItems.push(orderedMatch[1]);
      return;
    }
    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="my-1.5 leading-relaxed whitespace-pre-wrap break-words">
        {renderInline(line)}
      </p>,
    );
  });
  flushList(lines.length);

  return <div className="text-sm text-foreground">{blocks}</div>;
}
