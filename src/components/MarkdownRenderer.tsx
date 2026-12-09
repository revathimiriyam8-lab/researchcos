import React from 'react';

interface MarkdownRendererProps {
  content: string;
  onWikiLinkClick?: (title: string) => void;
}

function renderInline(text: string, onWikiLinkClick?: (title: string) => void): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /(\[\[[^\]]+\]\]|==[^=]+==|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('[[') && token.endsWith(']]')) {
      const target = token.slice(2, -2).trim();
      nodes.push(
        <button
          key={`wiki-${keyIdx++}`}
          type="button"
          onClick={() => onWikiLinkClick?.(target)}
          className="inline text-[#5E4B8B] underline decoration-[#C5B8DF] underline-offset-2 hover:text-[#382A58] hover:decoration-[#5E4B8B] font-medium cursor-pointer"
        >
          {target}
        </button>
      );
    } else if (token.startsWith('==') && token.endsWith('==')) {
      nodes.push(
        <mark
          key={`hl-${keyIdx++}`}
          className="bg-[#ECE6F6] text-[#2D2A32] px-1 py-0.5 rounded-sm font-medium"
        >
          {token.slice(2, -2)}
        </mark>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-[#2D2A32]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`c-${keyIdx++}`}
          className="font-mono text-[13px] bg-[#F5F2FA] text-[#4A3973] px-1.5 py-0.5 rounded"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export function MarkdownRenderer({ content, onWikiLinkClick }: MarkdownRendererProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];
  let listBuffer: { ordered: boolean; items: string[] } | null = null;

  const flushList = (keySuffix: number) => {
    if (!listBuffer) return;
    if (listBuffer.ordered) {
      elements.push(
        <ol key={`ol-${keySuffix}`} className="list-decimal pl-5 space-y-1.5 text-[15px] leading-relaxed text-[#2D2A32] my-3">
          {listBuffer.items.map((item, idx) => (
            <li key={idx}>{renderInline(item, onWikiLinkClick)}</li>
          ))}
        </ol>
