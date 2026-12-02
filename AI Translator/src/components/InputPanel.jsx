import React from 'react';
import { Button } from 'animal-island-ui';

export default function InputPanel({
  query,
  activeLang,
  isLoading,
  onChangeQuery,
  onTranslate,
  onToast
}) {
  const handleKeyDown = (e) => {
    // Ignore Enter if user is composing text in IME (Chinese/Japanese Pinyin/Kana input)
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      return;
    }

    // Ctrl + Enter (or Shift + Enter): Insert newline
    if ((e.ctrlKey || e.metaKey || e.shiftKey) && e.key === 'Enter') {
      e.preventDefault();
      const target = e.target;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const value = target.value;
      const nextValue = value.substring(0, start) + '\n' + value.substring(end);
      onChangeQuery(nextValue);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 1;
      });
      return;
    }

    // Direct Enter: Fast trigger translation
    if (e.key === 'Enter') {
      e.preventDefault();
      onTranslate();
    }
  };

  const handleInsertExample = () => {
    const example = activeLang === 'ja' ? '木漏れ日' : 'ephemeral';
    onChangeQuery(example);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onChangeQuery(text);
        if (onToast) onToast('已粘贴剪贴板内容');
      }
    } catch (err) {
      if (onToast) onToast('浏览器权限不足，请手动粘贴', 'error');
    }
  };

  const handleClear = () => {
    onChangeQuery('');
  };

  return (
    <div className="input-card">
      <div className="textarea-wrapper">
        <textarea
          value={query}
          onChange={(e) => onChangeQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            activeLang === 'ja'
              ? '输入单个日文词/中文单词，进入深度词典解析；\n输入句子或长文，自动进入纯净流畅互译...'
              : '输入单个英文/中文单词，自动进入深度词典解析；\n输入句子或长文，自动进入纯净流畅互译...'
          }
          maxLength={2000}
        />
      </div>

      <div className="input-actions">
        <span className="character-count">{query.length}/2000</span>

        <div className="quick-actions" style={{ display: 'flex', gap: '8px' }}>
          <Button size="small" type="default" onClick={handleInsertExample}>
            🎲 试一下
          </Button>

          <Button size="small" type="default" onClick={handlePaste}>
            📋 粘贴
          </Button>

          <Button size="small" type="default" onClick={handleClear}>
            ✕ 清空
          </Button>
        </div>
      </div>

      <div style={{ marginTop: '6px' }}>
        <button
          type="button"
          className="btn-translate"
          onClick={onTranslate}
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <span style={{ display: 'inline-block', animation: 'spin 1s linear infinite' }}>⏳</span>
              <span>AI 深度翻译中...</span>
            </>
          ) : (
            <>
              <span>智能翻译</span>
              <svg viewBox="0 0 24 24" style={{ width: '20px', height: '20px', stroke: 'currentColor', fill: 'none', strokeWidth: 2.5 }}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
              </svg>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
