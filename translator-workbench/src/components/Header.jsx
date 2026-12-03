import React from 'react';

export default function Header({
  skin,
  theme,
  provider,
  sfModel,
  onToggleSkin,
  onToggleTheme,
  onOpenSettings
}) {
  const isAnimal = skin === 'animal-island';
  const isDark = theme === 'dark';

  const providerLabel = provider === 'kimi_free' 
    ? 'Kimi 网页免费版' 
    : `SiliconFlow: ${sfModel.split('/').pop() || sfModel}`;

  return (
    <header>
      <div className="logo-section">
        <div className="logo-icon">
          <svg viewBox="0 0 24 24">
            <path d="M17 8C8 10 5.9 16.17 3.82 21.34L5.71 22l1-2.3A4.49 4.49 0 0 0 8 20C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8z"/>
          </svg>
        </div>
        <div className="logo-text-group">
          <span className="logo-title">
            {isAnimal ? '动森翻译' : 'AI Translator'}
          </span>
          <span className="logo-subtitle">
            {isAnimal ? '小岛物语 · 智能语言镜像' : 'English & Japanese AI Dictionary'}
          </span>
        </div>
      </div>

      <div className="actions-section">
        {/* Active Model Indicator Tag */}
        <div
          className="provider-banner"
          onClick={onOpenSettings}
          title="点击打开设置切换服务商或模型"
          style={{ cursor: 'pointer', display: 'flex', gap: '6px', alignItems: 'center' }}
        >
          <div className="provider-indicator">
            <span className="indicator-dot" />
            <span style={{ fontWeight: 600 }}>{providerLabel}</span>
          </div>
        </div>

        {/* Skin Toggle Button */}
        <button
          className="icon-btn"
          onClick={onToggleSkin}
          title={isAnimal ? '切换到极简现代皮肤' : '切换到动森小岛皮肤'}
          aria-label="Toggle Skin"
        >
          {isAnimal ? '🍃' : '✨'}
        </button>

        {/* Theme Dark/Light Toggle */}
        <button
          className="icon-btn"
          onClick={onToggleTheme}
          title={isDark ? '切换到浅色模式' : '切换到暗色模式'}
          aria-label="Toggle Theme"
        >
          {isDark ? '☀️' : '🌙'}
        </button>

        {/* Settings Dialog Trigger */}
        <button
          className="icon-btn"
          onClick={onOpenSettings}
          title="系统与模型配置"
          aria-label="Settings"
        >
          <svg viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
          </svg>
        </button>
      </div>
    </header>
  );
}
