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

  // 只在打开弹窗瞬间初始化草稿，避免实时切换皮肤/明暗时覆盖尚未保存的其他表单输入
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setDraft(JSON.parse(JSON.stringify(config)));
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, config]);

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
      <div className="backdrop show" onClick={onClose} />
      <div className="settings-sheet open">
        <div className="sheet-header">
          <div className="sheet-title">
            {isAnimal ? '🏝️ 小岛设置 & 语言模型中心' : '⚙️ 系统配置 & 语言模型中心'}
          </div>
          <button className="sheet-close-btn" onClick={onClose} aria-label="Close settings">
            <svg viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="sheet-body">
          {/* UI Skin Switcher */}
          <div className="settings-group">
            <div className="settings-group-title">
              <span>🎨 UI 界面皮肤</span>
            </div>
            <SegmentedControl
              options={[
                { value: 'animal-island', label: '🍃 动森小岛物语' },
                { value: 'modern', label: '✨ 现代极简' }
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
              <span>🌓 色彩外观主题</span>
            </div>
            <SegmentedControl
              options={[
                { value: 'auto', label: '🖥️ 跟随系统' },
                { value: 'light', label: '☀️ 浅色明亮' },
                { value: 'dark', label: '🌙 深色夜间' }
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
              <span>🤖 翻译推理引擎 (Provider)</span>
            </div>
            <SegmentedControl
              options={[
                { value: 'siliconflow', label: '⚡ 硅基流动' },
                { value: 'kimi_free', label: '🌙 Kimi (免费版)' }
              ]}
              value={draft.provider}
              onChange={(val) => setDraft({ ...draft, provider: val })}
              variant={isAnimal ? 'primary' : 'modern'}
            />
          </div>

          {/* Thinking Mode Switch (animal-island-ui Switch) */}
          <div
            className="settings-group"
            style={{
              background: 'var(--input-bg)',
              padding: '14px 18px',
              borderRadius: '18px',
              border: '1px solid var(--card-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '78%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                <span>🧠 关闭深度思考 (Fast Mode)</span>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: '1.45' }}>
                {draft.disableThinking !== false
                  ? '已关闭深度思考：跳过思维链推理，享受毫秒级极速翻译响应'
                  : '已开启深度思考：模型将先进行多步思维链推理，解析更深入'}
              </span>
            </div>
            <Switch
              checked={draft.disableThinking !== false}
              onChange={(val) => setDraft({ ...draft, disableThinking: val })}
              checkedChildren="已关闭"
              unCheckedChildren="深度思考"
            />
          </div>

          {/* SiliconFlow Details */}
          {draft.provider === 'siliconflow' && (
            <div className="settings-group" style={{ background: 'var(--input-bg)', padding: '14px', borderRadius: '16px', border: '1px solid var(--card-border)' }}>
              <div className="form-field">
                <label>SiliconFlow API Key：</label>
                <input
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
                <label>免费高精度模型：</label>
                <select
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
                      {model === 'Qwen/Qwen3-8B' ? '🌟 Qwen/Qwen3-8B (极速首选)' : model}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  * 已锁定精选 4 款官方免费模型，关闭深度思考以保障极致响应速度。
                </span>
              </div>
            </div>
          )}

          {/* Kimi Free Details */}
          {draft.provider === 'kimi_free' && (
            <div className="settings-group" style={{ background: 'var(--input-bg)', padding: '14px', borderRadius: '16px', border: '1px solid var(--card-border)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="kimi-status-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>🔄 Kimi 双 Token 自动轮换续期状态</span>
                  <Button
                    size="small"
                    type="primary"
                    onClick={onRenewKimi}
                    loading={isRenewingKimi}
                    disabled={isRenewingKimi}
                  >
                    {isRenewingKimi ? '续期中...' : '🔄 立即轮换续期 (+90天)'}
                  </Button>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                  <div>
                    <strong>Refresh Token (主凭证):</strong>{' '}
                    <span style={{ color: refreshExpiryInfo.isExpired ? '#ef4444' : '#10b981', fontWeight: 600 }}>
                      {refreshExpiryInfo.text}
                    </span>
                  </div>
                  <div>
                    <strong>Access Token (会话):</strong>{' '}
                    <span style={{ color: accessExpiryInfo.isExpired ? '#ef4444' : '#10b981', fontWeight: 600 }}>
                      {accessExpiryInfo.text}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-muted)', marginTop: '4px' }}>
                    💡 系统支持平滑轮换：每次启动及过期前 3 天均会自动请求接口更新并存入浏览器缓存。
                  </div>
                </div>
              </div>

              <div className="form-field">
                <label>Refresh Token：</label>
                <textarea
                  className="form-input"
                  style={{ height: '70px', fontSize: '0.75rem', fontFamily: 'monospace', resize: 'none' }}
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
                <label>Access Token (自动换取与维护)：</label>
                <textarea
                  className="form-input"
                  style={{ height: '70px', fontSize: '0.75rem', fontFamily: 'monospace', resize: 'none' }}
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
          )}

          {/* Notion Vocabulary Notebooks Section */}
          <div className="settings-group">
            <div className="settings-group-title">
              <span>⭐ Notion 智能生词本同步</span>
            </div>

            {/* English Notebook */}
            <div className="notion-config-card" style={{ background: 'var(--input-bg)', padding: '14px', borderRadius: '16px', border: '1px solid var(--card-border)', marginBottom: '10px' }}>
              <div style={{ fontWeight: 700, fontSize: '0.86rem', marginBottom: '8px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>🇬🇧 英语生词本 (Notion Database)</span>
              </div>
              <div className="form-field" style={{ marginBottom: '8px' }}>
                <label style={{ fontSize: '0.78rem' }}>Database ID：</label>
                <input
                  type="text"
                  className="form-input"
                  style={{ fontSize: '0.78rem', fontFamily: 'monospace' }}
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
                <label style={{ fontSize: '0.78rem' }}>Notion Token：</label>
                <input
                  type="password"
                  className="form-input"
                  style={{ fontSize: '0.78rem', fontFamily: 'monospace' }}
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
            <div className="notion-config-card" style={{ background: 'var(--input-bg)', padding: '14px', borderRadius: '16px', border: '1px solid var(--card-border)' }}>
              <div style={{ fontWeight: 700, fontSize: '0.86rem', marginBottom: '8px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>🇯🇵 日语生词本 (Notion Database)</span>
              </div>
              <div className="form-field" style={{ marginBottom: '8px' }}>
                <label style={{ fontSize: '0.78rem' }}>Database ID：</label>
                <input
                  type="text"
                  className="form-input"
                  style={{ fontSize: '0.78rem', fontFamily: 'monospace' }}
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
                <label style={{ fontSize: '0.78rem' }}>Notion Token：</label>
                <input
                  type="password"
                  className="form-input"
                  style={{ fontSize: '0.78rem', fontFamily: 'monospace' }}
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

          {/* Prompts Section */}
          <div className="settings-group">
            <div className="settings-group-title">
              <span>📝 深度语言学提示词 (Prompts)</span>
            </div>

            {/* English Prompt Foldout */}
            <div className={`prompt-foldout ${openPrompt === 'en' ? 'open' : ''}`}>
              <div
                className="prompt-foldout-header"
                onClick={() => setOpenPrompt(openPrompt === 'en' ? null : 'en')}
              >
                <span>英汉/汉英深度词典与纯净翻译提示词</span>
                <svg viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </div>
              <div className="prompt-foldout-body">
                <textarea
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
                  style={{ marginTop: '8px', padding: '4px 10px', fontSize: '0.75rem', borderRadius: '6px', background: 'transparent', border: '1px solid var(--card-border)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                  onClick={() => handleResetPrompt('en')}
                >
                  恢复英文默认提示词
                </button>
              </div>
            </div>

            {/* Japanese Prompt Foldout */}
            <div className={`prompt-foldout ${openPrompt === 'ja' ? 'open' : ''}`} style={{ marginTop: '8px' }}>
              <div
                className="prompt-foldout-header"
                onClick={() => setOpenPrompt(openPrompt === 'ja' ? null : 'ja')}
              >
                <span>日汉/汉日深度词典与纯净互译提示词</span>
                <svg viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </div>
              <div className="prompt-foldout-body">
                <textarea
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
                  style={{ marginTop: '8px', padding: '4px 10px', fontSize: '0.75rem', borderRadius: '6px', background: 'transparent', border: '1px solid var(--card-border)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                  onClick={() => handleResetPrompt('ja')}
                >
                  恢复日文默认提示词
                </button>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="sheet-footer" style={{ display: 'flex', gap: '12px', marginTop: '12px' }}>
            <Button size="middle" type="default" onClick={onClose} style={{ flex: 1 }}>
              取消
            </Button>
            <Button
              size="middle"
              type="primary"
              className="sheet-btn primary btn-save-settings"
              onClick={handleSave}
              style={{
                flex: 1,
                background: '#ffcc00',
                borderColor: '#e0b800',
                color: '#725d42',
                fontWeight: 800,
                boxShadow: '0 4px 0 0 #caa000'
              }}
            >
              保存设置
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
