import React from 'react';
import { Typewriter } from 'animal-island-ui';
import ImtSpeaker from './ImtSpeaker';

// Helper to make each word in a sentence interactively clickable and hoverable
function renderClickableSentence(text, onWordClick) {
  if (!text) return text;

  // Match English words (e.g. "The", "beauty", "don't")
  const regex = /([a-zA-Z]+(?:'[a-zA-Z]+)?)/g;
  const parts = text.split(regex);
  if (parts.length <= 1) return text;

  return parts.map((part, index) => {
    // Odd index is a matched word
    if (index % 2 === 1) {
      return (
        <span
          key={`w-${index}`}
          className="clickable-word"
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            onWordClick?.(part, e, 'click');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onWordClick?.(part, e, 'click');
            }
          }}
          onMouseEnter={(e) => {
            onWordClick?.(part, e, 'hover');
          }}
          onMouseLeave={(e) => {
            onWordClick?.(part, e, 'leave');
          }}
          title="点击查看 AI 解释"
        >
          {part}
        </span>
      );
    }
    return part;
  });
}

export default function DictionaryCard({
  dict,
  activeLang = 'en',
  isSkipped = false,
  onDone,
  onWordClick
}) {
  if (!dict) return null;

  const cardInner = (
    <>
      <div className="dict-header-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span className="dict-word">{dict.word}</span>
          <ImtSpeaker word={dict.word} activeLang={activeLang} />
        </div>
        <span className="dict-badge">
          {activeLang === 'ja' ? '日汉词典' : '英汉词典'}
        </span>
      </div>

      {dict.pronunciation && (
        <div className="dict-pronunciation">
          <span>{dict.pronunciationLabel || (activeLang === 'ja' ? '读音' : '音标')}:</span>
          <span className="dict-pron-value">{dict.pronunciation}</span>
        </div>
      )}

      {dict.meanings && (
        <div className="dict-meaning">
          {dict.meanings}
        </div>
      )}

      {(dict.examples?.length > 0 || dict.synonyms || dict.antonyms) && (
        <div className="dict-details-box">
          {dict.examples?.length > 0 && (
            <div className="dict-detail-section">
              <div className="dict-section-title">
                <span className="dict-bullet">●</span>
                <span>例句与语境</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {dict.examples.map((item, idx) => (
                  <div key={idx} className="dict-example-item">
                    <span className="dict-example-num">{idx + 1}.</span>
                    <div style={{ flex: 1 }}>
                      <div className="dict-example-original" style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                        <span>{renderClickableSentence(item.original, onWordClick)}</span>
                        <ImtSpeaker word={item.original} activeLang={activeLang} />
                      </div>
                      {item.lines?.map((line, lIdx) => (
                        <div key={lIdx} className="dict-example-subline">
                          {renderClickableSentence(line, onWordClick)}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {dict.synonyms && (
            <div className="dict-detail-section">
              <div className="dict-section-title">
                <span className="dict-bullet">●</span>
                <span>{activeLang === 'ja' ? '近义/关联词' : '同义词'}</span>
              </div>
              <div className="dict-vocab-value">
                {renderClickableSentence(dict.synonyms, onWordClick)}
              </div>
            </div>
          )}

          {dict.antonyms && (
            <div className="dict-detail-section">
              <div className="dict-section-title">
                <span className="dict-bullet">●</span>
                <span>反义词</span>
              </div>
              <div className="dict-vocab-value">
                {renderClickableSentence(dict.antonyms, onWordClick)}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="dict-card">
      {isSkipped ? (
        cardInner
      ) : (
        <Typewriter
          speed={20}
          trigger={dict.word + '_' + (dict.examples?.length || 0)}
          autoPlay={true}
          onDone={onDone}
        >
          {cardInner}
        </Typewriter>
      )}
    </div>
  );
}
