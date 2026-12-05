import React from 'react';

export default function LangTabs({ activeLang, onSelectLang, skin }) {
  const isAnimal = skin === 'animal-island';
  const options = [
    {
      value: 'en',
      label: '中英智能互译',
      icon: isAnimal ? <span className="leaf-icon">🍃</span> : null
    },
    {
      value: 'ja',
      label: '中日智能互译',
      icon: isAnimal ? <span>⛩️</span> : null
    }
  ];

  return (
    <div
      className={`segmented-control-track large variant-${isAnimal ? 'primary' : 'modern'} lang-segmented-tabs`}
      role="radiogroup"
      aria-label="翻译语种选择"
    >
      <div className="segmented-inner-box">
        <div
          className="segmented-indicator"
          aria-hidden="true"
          style={{
            width: '50%',
            transform: `translateX(${activeLang === 'ja' ? 100 : 0}%)`
          }}
        />
        {options.map((opt) => {
          const isSelected = opt.value === activeLang;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              className={`segmented-tab-btn ${isSelected ? 'selected' : ''}`}
              onClick={() => onSelectLang(opt.value)}
            >
              {opt.icon && <span className="tab-icon" aria-hidden="true">{opt.icon}</span>}
              <span className="tab-label">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
