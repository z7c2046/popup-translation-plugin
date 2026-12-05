import React from 'react';

export default function Header({
  skin,
  provider,
  sfModel,
  onOpenSettings
}) {
  const isAnimal = skin === 'animal-island';

  const providerLabel = provider === 'kimi_free'
    ? 'Kimi 网页免费版'
    : `SiliconFlow: ${sfModel.split('/').pop() || sfModel}`;

  return (
    <header>
      <div className="logo-section">
        <div className="logo-icon" aria-hidden="true">
          {isAnimal ? (
            <svg viewBox="0 0 24 24">
              <path d="M17 8C8 10 5.9 16.17 3.82 21.34L5.71 22l1-2.3A4.49 4.49 0 0 0 8 20C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M5 17V8.2C5 6.43 6.43 5 8.2 5H13.3M19 10.6V14.8C19 16.57 17.57 18 15.8 18H9.7L6.25 20.55C5.58 21.05 4.65 20.57 4.65 19.74V17" fill="#FFFFFF" fillOpacity="0.16" />
              <path d="M5 17V8.2C5 6.43 6.43 5 8.2 5H13.3" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
              <path d="M19 10.6V14.8C19 16.57 17.57 18 15.8 18H9.7L6.25 20.55C5.58 21.05 4.65 20.57 4.65 19.74V17" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9.1 10.3H14.7M11.9 8.6V10.3M10.1 10.5C10.55 12.35 11.85 13.7 13.85 14.5M13.7 10.5C13.25 12.35 11.95 13.7 9.95 14.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </div>
        <div className="logo-text-group">
          <span className="logo-title">
            {isAnimal ? 'Popup Translation · 小岛词典' : 'Popup Translation'}
          </span>
          <span className="logo-subtitle">
            {isAnimal ? '小岛物语 · 智能语言镜像' : 'AI 双语词典与精翻工作台'}
          </span>
        </div>
      </div>

      <div className="actions-section">
        <button
          type="button"
          className="provider-banner"
          onClick={onOpenSettings}
          title="点击打开设置切换服务商或模型"
          aria-label={`当前翻译服务：${providerLabel}，点击打开设置`}
        >
          <div className="provider-indicator">
            <span className="indicator-dot" aria-hidden="true" />
            <span style={{ fontWeight: 600 }}>{providerLabel}</span>
          </div>
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenSettings}
          title="系统与模型配置"
          aria-label="打开设置中心"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      </div>
    </header>
  );
}
