// Renders the markdown subset used in recipe headers: paragraphs, "- " bullets,
// `code` and **bold**. Anything else is shown as plain text.
import { Fragment, type ReactNode } from 'react';

function renderInline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return <code key={index}>{part.slice(1, -1)}</code>;
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

export function MarkdownLite({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let bullets: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push(<p key={`p${blocks.length}`}>{renderInline(paragraph.join(' '))}</p>);
    paragraph = [];
  };
  const flushBullets = () => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={`ul${blocks.length}`}>
        {bullets.map((bullet, index) => (
          <li key={index}>{renderInline(bullet)}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('- ')) {
      flushParagraph();
      bullets.push(line.slice(2).trim());
      continue;
    }
    if (line === '') {
      flushParagraph();
      flushBullets();
      continue;
    }
    if (bullets.length > 0) flushBullets();
    paragraph.push(line);
  }
  flushParagraph();
  flushBullets();

  return <>{blocks}</>;
}

/** Splits a header description into its one-line summary and everything after it. */
export function splitSummary(description: string): { summary: string; rest: string } {
  const parts = description.split(/\n\s*\n/);
  return { summary: parts[0] ?? '', rest: parts.slice(1).join('\n\n').trim() };
}
