import React from 'react';
import SegmentedControl from './SegmentedControl';

export default function LangTabs({ activeLang, onSelectLang, skin }) {
  const options = [
    {
      value: 'en',
      label: '中英智能互译',
      icon: <span className="leaf-icon">🍃</span>
    },
    {
      value: 'ja',
      label: '中日智能互译',
      icon: <span>⛩️</span>
    }
  ];

  return (
    <SegmentedControl
      options={options}
      value={activeLang}
      onChange={onSelectLang}
      variant={skin === 'animal-island' ? 'primary' : 'modern'}
      size="large"
      className="lang-segmented-tabs"
    />
  );
}
