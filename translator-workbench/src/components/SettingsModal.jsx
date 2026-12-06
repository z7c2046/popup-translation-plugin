import React, { useState, useEffect, useRef } from 'react';
import { Button, Switch } from 'animal-island-ui';
import SegmentedControl from './SegmentedControl';
import { ALLOWED_SF_MODELS, DEFAULT_PROMPT_EN, DEFAULT_PROMPT_JA } from '../constants/prompts';
import { parseJwt, formatExpiryCountdown } from '../services/jwt';

export default function SettingsModal({
  isOpen,
  onClose,
  config,
  onPreviewAppearance,
  onSave,
  onRenewKimi,
  isRenewingKimi,
  onToast
}) {
  const [draft, setDraft] = useState(config);
  const [openPrompt, setOpenPrompt] = useState(null); // 'en' | 'ja' | null
  const wasOpenRef = useRef(false);
  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);

  // 只在打开弹窗瞬间初始化草稿，避免实时切换皮肤/明暗时覆盖尚未保存的其他表单输入
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      previousFocusRef.current = document.activeElement;
      setDraft(JSON.parse(JSON.stringify(config)));
      requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });
    } else if (!isOpen && wasOpenRef.current) {
      previousFocusRef.current?.focus?.();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, config]);

  useEffect(() => {
    if (isOpen) setDraft(prev => ({ ...prev, skin: config.skin, theme: config.theme }));
  }, [isOpen, config.skin, config.theme]);

  // Support Escape key to dismiss settings dialog
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isAnimal = (draft?.skin || 'animal-island') === 'animal-island';

  // Expiry calculation for Kimi tokens
  const refreshExp = parseJwt(draft.kimi_free?.refreshToken)?.exp;
  const accessExp = parseJwt(draft.kimi_free?.accessToken)?.exp;
  const refreshExpiryInfo = formatExpiryCountdown(refreshExp);
  const accessExpiryInfo = formatExpiryCountdown(accessExp);

  const handleSave = () => {
    onSave(draft);
    onToast('设置已成功保存', 'success');
    onClose();
  };

  const handleResetPrompt = (lang) => {
    setDraft((prev) => ({
      ...prev,
      prompts: {
        ...prev.prompts,
        [lang]: lang === 'ja' ? DEFAULT_PROMPT_JA : DEFAULT_PROMPT_EN
      }
    }));
    onToast(`已恢复 ${lang === 'ja' ? '日文' : '英文'} 默认提示词`, 'info');
  };

  return (
    <>
      <div className="backdrop show" onClick={onClose} aria-hidden="true" />
      <div
        className="settings-sheet open"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
      >
        <div className="sheet-header">
          <div className="sheet-title" id="settings-modal-title">
            {isAnimal ? '🏝️ 小岛设置与语言模型' : '系统与模型设置'}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="sheet-close-btn"
            onClick={onClose}
            aria-label="关闭设置"
            title="关闭设置 (Esc)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="sheet-body">
          {/* UI Skin Switcher */}
          <div className="settings-group">
            <div className="settings-group-title">
              <span>{isAnimal ? '🎨 界面皮肤' : '界面皮肤'}</span>
            </div>
            <SegmentedControl
              ariaLabel="界面皮肤选择"
              options={[
                { value: 'animal-island', label: isAnimal ? '🍃 动森小岛物语' : '动森小岛物语' },
                { value: 'modern', label: isAnimal ? '✨ 现代极简' : '现代极简' },
                { value: 'mono', label: '黑白极简' }
              ]}
              value={draft.skin}
              onChange={(val) => {
                setDraft((prev) => ({ ...prev, skin: val }));
                onPreviewAppearance?.({ skin: val, theme: draft.theme });
              }}
              variant={isAnimal ? 'primary' : 'modern'}
            />
          </div>

          {/* Theme Switcher */}
          <div className="settings-group">
            <div className="settings-group-title">
              <span>{isAnimal ? '🌓 色彩外观' : '色彩外观'}</span>
            </div>
            <SegmentedControl
              ariaLabel="色彩外观模式"
              options={[
                { value: 'auto', label: '跟随系统' },
                { value: 'light', label: '浅色模式' },
                { value: 'dark', label: '深色模式' }
              ]}
              value={draft.theme}
              onChange={(val) => {
                setDraft((prev) => ({ ...prev, theme: val }));
                onPreviewAppearance?.({ skin: draft.skin, theme: val });
              }}
              variant={isAnimal ? 'gold' : 'modern'}
            />
          </div>

          {/* Translation Provider Switcher */}
          <div className="settings-group">
            <div className="settings-group-title">
              <span>AI 翻译服务商</span>
            </div>
            <SegmentedControl
              ariaLabel="AI 翻译服务商选择"
              options={[
                { value: 'siliconflow', label: '硅基流动' },
                { value: 'kimi_free', label: 'Kimi (网页免费版)' }
              ]}
              value={draft.provider}
              onChange={(val) => setDraft({ ...draft, provider: val })}
              variant={isAnimal ? 'primary' : 'modern'}
            />
          </div>

          {/* Thinking Mode Switch */}
          <div
            className="settings-group"
            style={{
              background: 'var(--input-bg)',
              padding: '14px 18px',
              borderRadius: '14px',
              border: '1px solid var(--card-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '78%' }}>
              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                快速响应模式
              </div>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: '1.45' }}>
                {draft.disableThinking !== false
                  ? '已开启快速响应：跳过思维链推理，优先保证低延迟查词与翻译'
                  : '已开启深度思考：模型会先进行多步语义推导，解析更详尽'}
              </span>
            </div>
            <Switch
              checked={draft.disableThinking !== false}
              onChange={(val) => setDraft({ ...draft, disableThinking: val })}
              checkedChildren="快速"
              unCheckedChildren="思考"
            />
          </div>

          {/* SiliconFlow Details */}
          {draft.provider === 'siliconflow' && (
            <div className="settings-group" style={{ background: 'var(--input-bg)', padding: '14px', borderRadius: '14px', border: '1px solid var(--card-border)' }}>
              <div className="form-field">
                <label htmlFor="wb-sf-key-input">SiliconFlow API Key：</label>
                <input
                  id="wb-sf-key-input"
                  type="password"
                  className="form-input"
                  value={draft.siliconflow?.key || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      siliconflow: { ...draft.siliconflow, key: e.target.value }
                    })
                  }
                  placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxx"
                />
              </div>

              <div className="form-field">
                <label htmlFor="wb-sf-model-select">免费高精度模型：</label>
                <select
                  id="wb-sf-model-select"
                  className="form-input"
                  value={draft.siliconflow?.model || ALLOWED_SF_MODELS[0]}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      siliconflow: { ...draft.siliconflow, model: e.target.value }
                    })
                  }
                >
                  {ALLOWED_SF_MODELS.map((model) => (
                    <option key={model} value={model}>
                      {model === 'Qwen/Qwen3-8B' ? 'Qwen/Qwen3-8B (极速首选)' : model}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  已锁定 4 款官方免费模型，可随时在下拉列表中切换。
                </span>
              </div>
            </div>
          )}

          {/* Kimi Free Details */}
          {draft.provider === 'kimi_free' && (
            <div className="settings-group" style={{ background: 'var(--input-bg)', padding: '14px', borderRadius: '14px', border: '1px solid var(--card-border)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="kimi-status-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>Kimi 登录凭证状态</span>
                  <Button
                    size="small"
                    type="primary"
                    onClick={onRenewKimi}
                    loading={isRenewingKimi}
                    disabled={isRenewingKimi}
                  >
                    {isRenewingKimi ? '续期中...' : '立即轮换续期 (+90天)'}
                  </Button>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                  <div>
                    <strong>主凭证有效期：</strong>{' '}
                    <span style={{ color: refreshExpiryInfo.isExpired ? 'var(--error-text)' : 'var(--success-text)', fontWeight: 700 }}>
                      {refreshExpiryInfo.text}
                    </span>
                  </div>
                  <div>
                    <strong>会话令牌有效期：</strong>{' '}
                    <span style={{ color: accessExpiryInfo.isExpired ? 'var(--error-text)' : 'var(--success-text)', fontWeight: 700 }}>
                      {accessExpiryInfo.text}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-muted)', marginTop: '4px' }}>
                    系统会在启动及过期前 3 天自动刷新凭证并保存到本地。
                  </div>
                </div>
              </div>

              <details className="advanced-settings-details">
                <summary>
                  <span>高级凭证配置（手动替换 Token）</span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>展开</span>
                </summary>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div className="form-field">
                    <label htmlFor="wb-kimi-refresh-input">Refresh Token：</label>
                    <textarea
                      id="wb-kimi-refresh-input"
                      className="form-input"
                      style={{ height: '70px', fontSize: '0.78rem', fontFamily: 'monospace', resize: 'none', borderRadius: '10px' }}
                      value={draft.kimi_free?.refreshToken || ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          kimi_free: { ...draft.kimi_free, refreshToken: e.target.value }
                        })
                      }
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="wb-kimi-access-input">Access Token (自动换取与维护)：</label>
                    <textarea
                      id="wb-kimi-access-input"
                      className="form-input"
                      style={{ height: '70px', fontSize: '0.78rem', fontFamily: 'monospace', resize: 'none', borderRadius: '10px' }}
                      value={draft.kimi_free?.accessToken || ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          kimi_free: { ...draft.kimi_free, accessToken: e.target.value }
                        })
                      }
                    />
                  </div>
                </div>
              </details>
            </div>
          )}

          {/* Notion Vocabulary Notebooks Section */}
          <div className="settings-group">
            <div className="settings-group-title">
              <span>Notion 生词本同步</span>
            </div>

            {/* English Notebook */}
            <div className="notion-config-card" style={{ background: 'var(--input-bg)', padding: '14px', borderRadius: '14px', border: '1px solid var(--card-border)', marginBottom: '10px' }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: '8px', color: 'var(--text-primary)' }}>
                英语生词本 (Notion Database)
              </div>
              <div className="form-field" style={{ marginBottom: '8px' }}>
                <label htmlFor="wb-notion-en-db">Database ID：</label>
                <input
                  id="wb-notion-en-db"
                  type="text"
                  className="form-input"
                  style={{ fontSize: '0.82rem', fontFamily: 'monospace' }}
                  value={draft.notion?.en?.databaseId || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      notion: {
                        ...draft.notion,
                        en: { ...(draft.notion?.en || {}), databaseId: e.target.value }
                      }
                    })
                  }
                  placeholder="363ef321b7b88074830cd1a63504069c"
                />
              </div>
              <div className="form-field">
                <label htmlFor="wb-notion-en-token">Notion Token：</label>
                <input
                  id="wb-notion-en-token"
                  type="password"
                  className="form-input"
                  style={{ fontSize: '0.82rem', fontFamily: 'monospace' }}
                  value={draft.notion?.en?.token || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      notion: {
                        ...draft.notion,
                        en: { ...(draft.notion?.en || {}), token: e.target.value }
                      }
                    })
                  }
                  placeholder="ntn_..."
                />
              </div>
            </div>

            {/* Japanese Notebook */}
            <div className="notion-config-card" style={{ background: 'var(--input-bg)', padding: '14px', borderRadius: '14px', border: '1px solid var(--card-border)' }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: '8px', color: 'var(--text-primary)' }}>
                日语生词本 (Notion Database)
              </div>
              <div className="form-field" style={{ marginBottom: '8px' }}>
                <label htmlFor="wb-notion-ja-db">Database ID：</label>
                <input
                  id="wb-notion-ja-db"
                  type="text"
                  className="form-input"
                  style={{ fontSize: '0.82rem', fontFamily: 'monospace' }}
                  value={draft.notion?.ja?.databaseId || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      notion: {
                        ...draft.notion,
                        ja: { ...(draft.notion?.ja || {}), databaseId: e.target.value }
                      }
                    })
                  }
                  placeholder="3f3ef321b7b88023913cf79735c61388"
                />
              </div>
              <div className="form-field">
                <label htmlFor="wb-notion-ja-token">Notion Token：</label>
                <input
                  id="wb-notion-ja-token"
                  type="password"
                  className="form-input"
                  style={{ fontSize: '0.82rem', fontFamily: 'monospace' }}
                  value={draft.notion?.ja?.token || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      notion: {
                        ...draft.notion,
                        ja: { ...(draft.notion?.ja || {}), token: e.target.value }
                      }
                    })
                  }
                  placeholder="ntn_..."
                />
              </div>
            </div>
          </div>

          {/* Advanced Prompts Section (Progressive Disclosure) */}
          <details className="advanced-settings-details">
            <summary>
              <span>高级设置：自定义翻译提示词 (Prompts)</span>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>展开</span>
            </summary>

            {/* English Prompt Foldout */}
            <div className={`prompt-foldout ${openPrompt === 'en' ? 'open' : ''}`}>
              <button
                type="button"
                className="prompt-foldout-header"
                style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left' }}
                onClick={() => setOpenPrompt(openPrompt === 'en' ? null : 'en')}
                aria-expanded={openPrompt === 'en'}
              >
                <span>英汉/汉英深度词典与纯净翻译提示词</span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </button>
              <div className="prompt-foldout-body">
                <textarea
                  aria-label="英汉翻译提示词"
                  className="prompt-textarea"
                  value={draft.prompts?.en || DEFAULT_PROMPT_EN}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      prompts: { ...draft.prompts, en: e.target.value }
                    })
                  }
                />
                <button
                  type="button"
                  style={{ marginTop: '8px', padding: '5px 12px', fontSize: '0.78rem', borderRadius: '6px', background: 'transparent', border: '1px solid var(--card-border)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                  onClick={() => handleResetPrompt('en')}
                >
                  恢复英文默认提示词
                </button>
              </div>
            </div>

            {/* Japanese Prompt Foldout */}
            <div className={`prompt-foldout ${openPrompt === 'ja' ? 'open' : ''}`} style={{ marginTop: '8px' }}>
              <button
                type="button"
                className="prompt-foldout-header"
                style={{ width: '100%', background: 'transparent', border: 'none', textAlign: 'left' }}
                onClick={() => setOpenPrompt(openPrompt === 'ja' ? null : 'ja')}
                aria-expanded={openPrompt === 'ja'}
              >
                <span>日汉/汉日深度词典与纯净互译提示词</span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </button>
              <div className="prompt-foldout-body">
                <textarea
                  aria-label="日汉翻译提示词"
                  className="prompt-textarea"
                  value={draft.prompts?.ja || DEFAULT_PROMPT_JA}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      prompts: { ...draft.prompts, ja: e.target.value }
                    })
                  }
                />
                <button
                  type="button"
                  style={{ marginTop: '8px', padding: '5px 12px', fontSize: '0.78rem', borderRadius: '6px', background: 'transparent', border: '1px solid var(--card-border)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                  onClick={() => handleResetPrompt('ja')}
                >
                  恢复日文默认提示词
                </button>
              </div>
            </div>
          </details>

          {/* Action Buttons */}
          <div className="sheet-footer" style={{ display: 'flex', gap: '12px', marginTop: '12px' }}>
            <button type="button" className="sheet-btn secondary" onClick={onClose} style={{ flex: 1 }}>
              取消
            </button>
            <button
              type="button"
              className="sheet-btn primary btn-save-settings"
              onClick={handleSave}
              style={
                isAnimal
                  ? {
                      flex: 1,
                      background: '#ffcc00',
                      borderColor: '#e0b800',
                      color: '#5C3D18',
                      fontWeight: 800,
                      boxShadow: '0 4px 0 0 #caa000'
                    }
                  : { flex: 1 }
              }
            >
              保存设置
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
