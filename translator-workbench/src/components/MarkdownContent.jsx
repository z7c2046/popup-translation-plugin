import React, { useMemo } from 'react';
import { Typewriter } from 'animal-island-ui';

function renderTextWithClickableWords(text, onWordClick) {
  if (!text || typeof text !== 'string') return text;
  const regex = /([a-zA-Z]+(?:'[a-zA-Z]+)?)/g;
  const parts = text.split(regex);
  if (parts.length <= 1) return text;

  return parts.map((part, index) => {
    if (index % 2 === 1) {
      return (
        <span
          key={`w-${index}`}
          className="clickable-word"
          onClick={(e) => {
            e.stopPropagation();
            onWordClick?.(part, e, 'click');
          }}
          onMouseEnter={(e) => onWordClick?.(part, e, 'hover')}
          onMouseLeave={(e) => onWordClick?.(part, e, 'leave')}
        >
          {part}
        </span>
      );
    }
    return part;
  });
}

function parseInlines(text, onWordClick) {
  if (!text) return text;
  const parts = [];
  let keyIdx = 0;
  const regex = /(\*\*(.*?)\*\*|`([^`]+)`)/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(renderTextWithClickableWords(text.substring(lastIndex, match.index), onWordClick));
    }
    if (match[2] !== undefined) {
      parts.push(
        <strong key={`b-${keyIdx++}`}>
          {renderTextWithClickableWords(match[2], onWordClick)}
        </strong>
      );
    } else if (match[3] !== undefined) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          style={{
            background: 'rgba(0,0,0,0.06)',
            padding: '2px 5px',
            borderRadius: '4px',
            fontSize: '0.9em',
            fontFamily: 'monospace'
          }}
        >
          {match[3]}
        </code>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(renderTextWithClickableWords(text.substring(lastIndex), onWordClick));
  }

  return parts.length > 0 ? parts : text;
}

function parseMarkdownToReact(md, onWordClick) {
  if (!md) return null;
  const lines = md.split('\n');
  return lines.map((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      return <div key={idx} style={{ height: '8px' }} />;
    }
    if (line === '---') {
      return (
        <hr
          key={idx}
          style={{
            border: 'none',
            borderTop: '1.5px solid var(--divider-color)',
            margin: '12px 0'
          }}
        />
      );
    }
    if (line.startsWith('### ')) {
      return (
        <h3 key={idx} style={{ margin: '10px 0 6px', fontSize: '1.2rem', fontWeight: 800 }}>
          {parseInlines(line.substring(4), onWordClick)}
        </h3>
      );
    }
    if (line.startsWith('#### ')) {
      return (
        <h4
          key={idx}
          style={{
            margin: '8px 0 4px',
            fontSize: '1.08rem',
            fontWeight: 700,
            color: 'var(--accent-primary)'
          }}
        >
          {parseInlines(line.substring(5), onWordClick)}
        </h4>
      );
    }
    return (
      <p key={idx} style={{ margin: '6px 0', lineHeight: 1.75 }}>
        {parseInlines(line, onWordClick)}
      </p>
    );
  });
}

export default function MarkdownContent({
  content,
  onWordClick,
  isSkipped = false,
  onDone
}) {
  if (!content) return null;

  const handleClick = (e) => {
    // If clicked on an imt-speaker, let it handle itself
    if (e.target.closest('.imt-speaker')) return;

    if (onWordClick) {
      const selection = window.getSelection().toString().trim();
      if (selection && selection.length < 50) {
        onWordClick(selection, e, 'click');
      }
    }
  };

  const reactNodes = useMemo(() => parseMarkdownToReact(content, onWordClick), [content, onWordClick]);

  return (
    <div
      className="markdown-body translation-body-content"
      style={{
        lineHeight: 1.75,
        fontSize: '1.25rem',
        fontWeight: 700,
        wordBreak: 'break-word',
        userSelect: 'text'
      }}
      onClick={handleClick}
    >
      {isSkipped ? (
        reactNodes
      ) : (
        <Typewriter
          speed={20}
          trigger={content}
          autoPlay={true}
          onDone={onDone}
        >
          {reactNodes}
        </Typewriter>
      )}
    </div>
  );
}
