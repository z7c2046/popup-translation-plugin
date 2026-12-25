import React from 'react';

export default function InputPanel({
  query,
  activeLang,
  isLoading,
  onChangeQuery,
  onTranslate,
  onCancelTranslate,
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
      if (!isLoading) {
        onTranslate();
      }
    }
  };

  const handleInsertExample = () => {
    const example = activeLang === 'ja' ? '木漏れ日' : 'ephemeral';
    onChangeQuery(example);
    if (!isLoading) {
      onTranslate?.(example);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        const nextText = text.slice(0, 2000);
        onChangeQuery(nextText);
        if (nextText.trim()) {
          if (onToast) onToast('已粘贴并开始翻译');
          onTranslate?.(nextText);
        } else if (onToast) {
          onToast('剪贴板仅包含空白字符');
        }
      } else if (onToast) {
        onToast('剪贴板为空');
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
          aria-label={activeLang === 'ja' ? '待翻译的日语或中文文本' : '待翻译的英语或中文文本'}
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

        <div className="quick-actions">
          <button type="button" className="action-chip" onClick={handleInsertExample}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
            </svg>
            <span>试一下</span>
          </button>

          <button type="button" className="action-chip" onClick={handlePaste}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
            </svg>
            <span>粘贴</span>
          </button>

          <button type="button" className="action-chip" onClick={handleClear}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
            <span>清空</span>
          </button>
        </div>
      </div>

      <div style={{ marginTop: '6px' }}>
        {isLoading ? (
          <button
            type="button"
            className="btn-translate is-loading-cancel"
            onClick={onCancelTranslate}
            aria-label="停止当前 AI 翻译生成"
          >
            <svg viewBox="0 0 24 24" style={{ width: '18px', height: '18px', fill: 'currentColor', stroke: 'none' }} aria-hidden="true">
              <rect x="6" y="6" width="12" height="12" rx="2" />
            </svg>
            <span>停止生成</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn-translate"
            onClick={() => onTranslate?.()}
          >
            <span>智能翻译</span>
            <svg viewBox="0 0 24 24" style={{ width: '20px', height: '20px', stroke: 'currentColor', fill: 'none', strokeWidth: 2.5 }} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
