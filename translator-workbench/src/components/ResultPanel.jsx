import React, { useState, useEffect, useRef } from 'react';
import DictionaryCard from './DictionaryCard';
import MarkdownContent from './MarkdownContent';
import ImtSpeaker from './ImtSpeaker';
import FavoriteButton from './FavoriteButton';

export default function ResultPanel({
  outputText,
  dictData,
  isLoading,
  query,
  activeLang,
  skin,
  notionConfig,
  onToast,
  onWordClick
}) {
  const isAnimal = skin === 'animal-island';
  const [isSkipped, setIsSkipped] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const scrollBodyRef = useRef(null);

  const wordToSpeak = dictData?.word || query.trim() || '';
  const wordToCollect = dictData?.word || query.trim() || '';
  const meaningToCollect = typeof dictData?.meanings === 'string'
    ? dictData.meanings
    : Array.isArray(dictData?.meanings)
    ? dictData.meanings.join('； ')
    : (outputText?.trim() || '');
  const currentTrigger = dictData
    ? (dictData.word + '_' + (dictData.examples?.length || 0))
    : outputText;

  // Restart typewriter animation whenever new translation results arrive
  useEffect(() => {
    if (outputText || dictData) {
      setIsSkipped(false);
      setIsTyping(true);
    }
  }, [currentTrigger]);

  // Gentle auto-scroll follow while typing
  useEffect(() => {
    if (!isTyping || isSkipped) return;
    const el = scrollBodyRef.current;
    if (!el) return;

    const timer = setInterval(() => {
      if (el) {
        // Keep smooth view of newly typed text at bottom
        el.scrollTop = el.scrollHeight;
      }
    }, 100);

    return () => clearInterval(timer);
  }, [isTyping, isSkipped]);

  // Click card to skip typewriter animation and immediately show full text
  const handleCardClick = (e) => {
    // Ignore clicks on actionable items like speakers, copy buttons, favorite buttons, or links
    if (
      e.target.closest('.tool-btn') ||
      e.target.closest('.imt-speaker') ||
      e.target.closest('.favorite-star-btn') ||
      e.target.closest('a')
    ) {
      return;
    }
    if (isTyping) {
      setIsSkipped(true);
      setIsTyping(false);
    }
  };

  const handleCopy = async () => {
    if (!outputText) return;
    try {
      await navigator.clipboard.writeText(outputText);
      onToast('已复制翻译内容到剪贴板', 'success');
    } catch (e) {
      onToast('复制失败，请手动选取复制', 'error');
    }
  };

  return (
    <div className="right-column">
      {/* If empty and not loading */}
      {!outputText && !isLoading && (
        <div className="desktop-empty-placeholder visible">
          <div className="empty-icon-wrap">
            <span style={{ fontSize: '32px' }}>🏝️</span>
          </div>
          <div className="empty-title">
            {isAnimal ? '狸克的小岛词典已就绪' : 'AI 智能语言解析已就绪'}
          </div>
          <p className="empty-desc">
            在左侧输入单词、短语或篇章。AI 将依据语境进行深度语法解析、词典例句拆解与纯净润色互译。
          </p>
          <div className="empty-feature-tags">
            <span className="feat-tag">📖 {activeLang === 'ja' ? '日汉精修词典' : '英汉精修词典'}</span>
            <span className="feat-tag">🔊 微软神经语音</span>
            <span className="feat-tag">📝 双语语境例句</span>
            <span className="feat-tag">⚡ 毫秒级流式响应</span>
            <span className="feat-tag">🍃 动森专属物语设计</span>
          </div>
        </div>
      )}

      {/* When Loading */}
      {isLoading && (
        <div className="result-card">
          <div className="result-header">
            <div className="result-title">
              <span style={{ display: 'inline-block', animation: 'spin 1.5s linear infinite' }}>🍃</span>
              <span>正在推导翻译与词典中...</span>
            </div>
          </div>
          <div className="skeleton">
            <div className="skeleton-line title" />
            <div className="skeleton-line short" />
            <div className="skeleton-line" />
            <div className="skeleton-line" />
            <div className="skeleton-line xshort" />
          </div>
        </div>
      )}

      {/* When Result Ready */}
      {!isLoading && outputText && (
        <div
          className="result-card"
          onClick={handleCardClick}
          style={{ cursor: isTyping ? 'pointer' : 'default' }}
          title={isTyping ? '点击卡片可直接跳过打字，显示完整译文' : undefined}
        >
          <div className="result-header">
            <div className="result-title">
              <span>{isAnimal ? '🍃 译文与小岛解读' : '🍃 译文与深度解析'}</span>
              {isTyping && (
                <span className="typing-badge" title="正在以动森物语打字机输出，点击卡片可跳过">
                  🍃 打印中...
                </span>
              )}
            </div>
            <div className="result-tools" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FavoriteButton
                word={wordToCollect}
                meaning={meaningToCollect}
                activeLang={activeLang}
                skin={skin}
                notionConfig={notionConfig}
                onToast={onToast}
              />

              <ImtSpeaker word={wordToSpeak} activeLang={activeLang} />

              <button
                className="tool-btn"
                onClick={handleCopy}
                title="复制全部译文"
                aria-label="Copy result"
              >
                <svg viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.849A1.996 1.996 0 0118.004 5.5v13a2 2 0 01-2 2H7.996a2 2 0 01-2-2V5.5c0-.825.5-1.533 1.218-1.821M15.666 3.849c-.27-.61-.885-1.04-1.61-1.04h-4.11c-.726 0-1.341.43-1.61 1.04M15.666 3.849A2 2 0 0013.946 3h-3.89a2 2 0 00-1.72.849" />
                </svg>
              </button>
            </div>
          </div>

          <div className="result-body-scrollable" ref={scrollBodyRef}>
            {dictData ? (
              <DictionaryCard
                dict={dictData}
                activeLang={activeLang}
                isSkipped={isSkipped}
                onDone={() => setIsTyping(false)}
                onWordClick={onWordClick}
              />
            ) : (
              <MarkdownContent
                content={outputText}
                onWordClick={onWordClick}
                isSkipped={isSkipped}
                onDone={() => setIsTyping(false)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
