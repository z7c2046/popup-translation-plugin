import React from 'react';
import brandMark from '../../../Popup Translator Extension/icons/icon128.png';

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
        <img src={brandMark} width="38" height="38" alt="" />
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
