import React from 'react';

interface MarkdownMessageProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#09090B]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded border border-[#E4E4E7] bg-[#FAFAFA] px-1.5 py-0.5 font-mono text-[12px] text-[#09090B]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({ content }) => {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-list`} className="my-1.5 space-y-1 pl-4">
        {listItems.map((item, i) => (
          <li key={i} className="relative pl-2 text-sm leading-relaxed text-[#52525B]">
            <span className="absolute -left-2.5 top-2 h-1.5 w-1.5 rounded-full bg-[#09090B]" />
            {renderInline(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      listItems.push(trimmed.slice(2));
      return;
    }

    flushList(`line-${idx}`);

    if (!trimmed) {
      blocks.push(<div key={`sp-${idx}`} className="h-1.5" />);
      return;
    }

    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h4
          key={`h4-${idx}`}
          className="mt-2 text-xs font-semibold uppercase tracking-wider text-[#71717A]"
        >
          {renderInline(trimmed.slice(4))}
        </h4>
      );
      return;
    }

    if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      const headingText = trimmed.replace(/^#+\s+/, '');
      blocks.push(
        <h3 key={`h3-${idx}`} className="mt-1 text-sm font-semibold text-[#09090B]">
          {renderInline(headingText)}
        </h3>
      );
      return;
    }

    blocks.push(
      <p key={`p-${idx}`} className="text-sm leading-relaxed text-[#52525B]">
        {renderInline(trimmed)}
      </p>
    );
  });

  flushList('end');

  return <div className="space-y-1">{blocks}</div>;
};
