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
      );
    } else {
      elements.push(
        <ul key={`ul-${keySuffix}`} className="list-disc pl-5 space-y-1.5 text-[15px] leading-relaxed text-[#2D2A32] my-3">
          {listBuffer.items.map((item, idx) => (
            <li key={idx}>{renderInline(item, onWikiLinkClick)}</li>
          ))}
        </ul>
      );
    }
    listBuffer = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flushList(idx);
      return;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const itemText = trimmed.replace(/^[-*]\s+/, '');
      if (!listBuffer || listBuffer.ordered) {
        flushList(idx);
        listBuffer = { ordered: false, items: [] };
      }
      listBuffer.items.push(itemText);
      return;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const itemText = trimmed.replace(/^\d+\.\s+/, '');
      if (!listBuffer || !listBuffer.ordered) {
        flushList(idx);
        listBuffer = { ordered: true, items: [] };
      }
      listBuffer.items.push(itemText);
      return;
    }

    flushList(idx);

    if (trimmed.startsWith('### ')) {
      elements.push(
        <h3 key={`h3-${idx}`} className="text-base font-semibold text-[#2D2A32] mt-5 mb-2">
          {renderInline(trimmed.slice(4), onWikiLinkClick)}
        </h3>
      );
    } else if (trimmed.startsWith('## ')) {
      elements.push(
        <h2 key={`h2-${idx}`} className="text-lg font-semibold text-[#2D2A32] mt-6 mb-2 pb-1.5 border-b border-[#E6E1EE]">
          {renderInline(trimmed.slice(3), onWikiLinkClick)}
        </h2>
      );
    } else if (trimmed.startsWith('# ')) {
      elements.push(
        <h1 key={`h1-${idx}`} className="font-editorial text-2xl font-semibold text-[#2D2A32] mt-2 mb-3">
          {renderInline(trimmed.slice(2), onWikiLinkClick)}
        </h1>
      );
    } else if (trimmed.startsWith('> ')) {
      elements.push(
        <blockquote
          key={`bq-${idx}`}
          className="my-3 px-4 py-3 bg-[#F5F2FA] border border-[#E6E1EE] rounded-md text-[14px] text-[#4A3973] italic"
        >
          {renderInline(trimmed.slice(2), onWikiLinkClick)}
        </blockquote>
      );
    } else if (/^---+$/.test(trimmed)) {
      elements.push(<hr key={`hr-${idx}`} className="my-5 border-[#E6E1EE]" />);
    } else {
      elements.push(
        <p key={`p-${idx}`} className="text-[15px] leading-[1.7] text-[#2D2A32] my-2.5">
          {renderInline(trimmed, onWikiLinkClick)}
        </p>
      );
    }
  });

  flushList(lines.length);

  return <div className="w-full">{elements}</div>;
}
