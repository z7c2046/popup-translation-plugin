import React, { useState, useEffect, useRef } from 'react';
import DictionaryCard from './DictionaryCard';
import MarkdownContent from './MarkdownContent';
import ImtSpeaker from './ImtSpeaker';
import FavoriteButton from './FavoriteButton';
import { prefetchWordAudio } from '../services/youdaoAudio';

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const EMPTY_EXAMPLES = {
  en: [
    { label: 'ephemeral', text: 'ephemeral' },
    { label: 'serendipity', text: 'serendipity' },
    { label: '长句示例', text: 'Revenue for the third quarter may rise by 5% amid robust data center demand.' }
  ],
  ja: [
    { label: '木漏れ日', text: '木漏れ日' },
    { label: '懐かしい', text: '懐かしい' },
    { label: '日语例句', text: '継続は力なり。焦らず一歩ずつ進んでいこう。' }
  ]
};

export default function ResultPanel({
  outputText,
  dictData,
  isLoading,
  query,
  activeLang,
  skin,
  notionConfig,
  onToast,
  onWordClick,
  onRetry,
  onTryExample
}) {
  const isAnimal = skin === 'animal-island';
  const [isSkipped, setIsSkipped] = useState(() => !isAnimal || prefersReducedMotion());
  const [isTyping, setIsTyping] = useState(false);
  const scrollBodyRef = useRef(null);
  const userScrolledUpRef = useRef(false);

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

  // Start typewriter only in Animal Island skin when reduced motion is not requested
  useEffect(() => {
    userScrolledUpRef.current = false;
    if (outputText || dictData) {
      const shouldSkip = !isAnimal || prefersReducedMotion();
      setIsSkipped(shouldSkip);
      setIsTyping(!shouldSkip);
    }
  }, [currentTrigger, isAnimal]);

  // Silently warm Edge Neural TTS cache for the dictionary headword
  useEffect(() => {
    if (dictData?.word) {
      prefetchWordAudio(dictData.word, activeLang);
    }
  }, [dictData?.word, activeLang]);

  // Smart auto-scroll: stop following as soon as user scrolls up to read earlier content
  useEffect(() => {
    if (!isTyping || isSkipped) return;
    const el = scrollBodyRef.current;
    if (!el) return;

    const timer = setInterval(() => {
      if (el && !userScrolledUpRef.current) {
        el.scrollTop = el.scrollHeight;
      }
    }, 100);

    return () => clearInterval(timer);
  }, [isTyping, isSkipped]);

  const handleScroll = (e) => {
    const el = e.currentTarget;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    userScrolledUpRef.current = distanceFromBottom > 32;
  };

  const handleSkipTyping = (e) => {
    if (e) e.stopPropagation();
    setIsSkipped(true);
    setIsTyping(false);
  };

  // Click card body to skip typewriter animation
  const handleCardClick = (e) => {
    if (
      e.target.closest('button') ||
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

  const examples = EMPTY_EXAMPLES[activeLang === 'ja' ? 'ja' : 'en'];

  return (
    <div className="right-column">
      {/* Empty state */}
      {!outputText && !isLoading && (
        <div className="desktop-empty-placeholder visible">
          <div className="empty-icon-wrap" aria-hidden="true">
            {isAnimal ? (
              <span style={{ fontSize: '30px' }}>🏝️</span>
            ) : (
              <svg viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            )}
          </div>
          <div className="empty-title">
            {isAnimal ? '狸克的小岛词典已就绪' : 'AI 双语词典与精翻已就绪'}
          </div>
          <p className="empty-desc">
            在左侧输入单词、短语或长句。系统将自动识别单词词典拆解或整段语境润色互译，或点击下方示例直接体验：
          </p>
          <div className="empty-example-chips">
            {examples.map((item) => (
              <button
                key={item.label}
                type="button"
                className="empty-example-btn"
                onClick={() => onTryExample?.(item.text)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="result-card" aria-busy="true">
          <div className="result-header">
            <div className="result-title">
              <span>正在推导翻译与词典中...</span>
            </div>
          </div>
          <div className="skeleton" aria-hidden="true">
            <div className="skeleton-line title" />
            <div className="skeleton-line short" />
            <div className="skeleton-line" />
            <div className="skeleton-line" />
            <div className="skeleton-line xshort" />
          </div>
        </div>
      )}

      {/* Result Ready */}
      {!isLoading && outputText && (
        <div
          className="result-card"
          onClick={handleCardClick}
          style={{ cursor: isTyping ? 'pointer' : 'default' }}
        >
          <div className="result-header">
            <div className="result-title">
              <span>{isAnimal ? '🍃 译文与小岛解读' : '译文与深度解析'}</span>
              {isTyping && (
                <button
                  type="button"
                  className="typing-skip-btn"
                  onClick={handleSkipTyping}
                  title="立即显示完整译文"
                >
                  跳过动画
                </button>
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

              {onRetry && (
                <button
                  type="button"
                  className="tool-btn"
                  onClick={onRetry}
                  title="重新生成译文"
                  aria-label="重新生成译文"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M23 4v6h-6M1 20v-6h6" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
                  </svg>
                </button>
              )}

              <button
                type="button"
                className="tool-btn"
                onClick={handleCopy}
                title="复制全部译文"
                aria-label="复制全部译文"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.849A1.996 1.996 0 0118.004 5.5v13a2 2 0 01-2 2H7.996a2 2 0 01-2-2V5.5c0-.825.5-1.533 1.218-1.821M15.666 3.849c-.27-.61-.885-1.04-1.61-1.04h-4.11c-.726 0-1.341.43-1.61 1.04M15.666 3.849A2 2 0 0013.946 3h-3.89a2 2 0 00-1.72.849" />
                </svg>
              </button>
            </div>
          </div>

          <div
            className="result-body-scrollable"
            ref={scrollBodyRef}
            onScroll={handleScroll}
          >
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

          <div className="ai-disclaimer-footer">
            <span>由 AI 模型生成 · 释义与例句仅供参考，请结合上下文核对</span>
          </div>
        </div>
      )}
    </div>
  );
}
