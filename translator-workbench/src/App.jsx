import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Cursor } from 'animal-island-ui';
import Header from './components/Header';
import LangTabs from './components/LangTabs';
import InputPanel from './components/InputPanel';
import DesktopTips from './components/DesktopTips';
import ResultPanel from './components/ResultPanel';
import SettingsModal from './components/SettingsModal';
import Toast from './components/Toast';
import ErrorBoundary from './components/ErrorBoundary';
import { executeTranslation, renewKimiTokens } from './services/translator';
import { tryParseDictionary } from './services/dictParser';
import { fetchBriefMeaning, getCachedBriefMeaning } from './services/briefDict';
import { playWordAudioWithYoudao } from './services/youdaoAudio';
import { parseJwt } from './services/jwt';
import { preloadNotionWords } from './services/notion';
import {
  DEFAULT_PROMPT_EN,
  DEFAULT_PROMPT_JA,
  ALLOWED_SF_MODELS,
  HARDCODED_KIMI_CONFIG
} from './constants/prompts';

const STORAGE_KEY = 'ai_translator_state';

const DEFAULT_STATE = {
  skin: 'animal-island',
  theme: 'auto',
  activeLang: 'en',
  provider: 'siliconflow',
  apiMode: 'vercel',
  siliconflow: {
    key: '',
    model: 'Qwen/Qwen3-8B',
    url: 'https://api.siliconflow.cn/v1/chat/completions'
  },
  kimi_free: {
    refreshToken: HARDCODED_KIMI_CONFIG.refreshToken,
    accessToken: HARDCODED_KIMI_CONFIG.accessToken,
    enableThinking: false
  },
  notion: {
    ja: {
      token: '',
      databaseId: ''
    },
    en: {
      token: '',
      databaseId: ''
    }
  },
  prompts: {
    en: DEFAULT_PROMPT_EN,
    ja: DEFAULT_PROMPT_JA
  },
  disableThinking: true
};

function extensionAppearance(config, previous) {
  const savedSkin = config.lexipro_ui_theme;
  const skins = { animal_island: 'animal-island', amber: 'mono', mono: 'mono', modern: 'modern', market_desk: 'modern' };
  const skin = Object.hasOwn(skins, savedSkin) ? skins[savedSkin] : previous.skin;
  const mode = skin === 'animal-island' ? config.lexipro_animal_color_mode : config.lexipro_modern_color_mode;
  return { skin, theme: ['auto', 'light', 'dark'].includes(mode) ? mode : previous.theme };
}

function loadInitialState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      const sfKey = parsed.siliconflow?.key || DEFAULT_STATE.siliconflow.key || '';

      // Auto-migrate legacy prompts to latest official prompts (including removing synonyms/antonyms & adding katakana etymology)
      const isLegacyEn =
        !parsed.prompts?.en ||
        !parsed.prompts.en.includes('Global Constraints') ||
        parsed.prompts.en.includes('* **同义词**') ||
        parsed.prompts.en.includes('同义词/近义词');
      const isLegacyJa =
        !parsed.prompts?.ja ||
        !parsed.prompts.ja.includes('Learner’s Edition') ||
        parsed.prompts.ja.includes('**同义词：**') ||
        parsed.prompts.ja.includes('**相关词汇：**');

      return {
        ...DEFAULT_STATE,
        ...parsed,
        skin: parsed.skin === 'amber' ? 'mono' : (parsed.skin || DEFAULT_STATE.skin),
        siliconflow: {
          ...DEFAULT_STATE.siliconflow,
          ...(parsed.siliconflow || {}),
          key: sfKey
        },
        kimi_free: { ...DEFAULT_STATE.kimi_free, ...(parsed.kimi_free || {}) },
        notion: {
          ja: { ...DEFAULT_STATE.notion.ja, ...(parsed.notion?.ja || {}) },
          en: { ...DEFAULT_STATE.notion.en, ...(parsed.notion?.en || {}) }
        },
        prompts: {
          en: isLegacyEn ? DEFAULT_PROMPT_EN : parsed.prompts.en,
          ja: isLegacyJa ? DEFAULT_PROMPT_JA : parsed.prompts.ja
        }
      };
    }
  } catch (e) {
    console.error('Failed to load initial state from localStorage:', e);
  }
  return DEFAULT_STATE;
}

export default function App() {
  const [state, setState] = useState(loadInitialState);
  const [query, setQuery] = useState('');
  const [outputText, setOutputText] = useState('');
  const [dictData, setDictData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isRenewingKimi, setIsRenewingKimi] = useState(false);
  const [toast, setToast] = useState({ message: '', type: 'info', visible: false });

  // Floating word tooltip for quick lookup
  const [wordTooltip, setWordTooltip] = useState(null); // { word, x, y }

  // Sync settings from Chrome Extension chrome.storage.local on mount (when running inside extension)
  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    chrome.storage.local.get({
      lexipro_ui_theme: '',
      lexipro_modern_color_mode: '',
      lexipro_animal_color_mode: '',
      lexipro_llm_provider: '',
      lexipro_sf_model: '',
      lexipro_sf_api_key: '',
      lexipro_kimi_refresh_token: '',
      lexipro_kimi_access_token: '',
      lexipro_disable_thinking: null,
      lexipro_notion_token: '',
      lexipro_notion_database_id: ''
    }).then((extCfg) => {
      setState((prev) => {
        return {
          ...prev,
          apiMode: 'extension',
          ...extensionAppearance(extCfg, prev),
          provider: extCfg.lexipro_llm_provider || prev.provider,
          disableThinking: extCfg.lexipro_disable_thinking !== null
            ? Boolean(extCfg.lexipro_disable_thinking)
            : prev.disableThinking,
          siliconflow: {
            ...prev.siliconflow,
            model: extCfg.lexipro_sf_model || prev.siliconflow?.model,
            key: extCfg.lexipro_sf_api_key || prev.siliconflow?.key
          },
          kimi_free: {
            ...prev.kimi_free,
            refreshToken: extCfg.lexipro_kimi_refresh_token || prev.kimi_free?.refreshToken,
            accessToken: extCfg.lexipro_kimi_access_token || prev.kimi_free?.accessToken
          },
          notion: {
            ...prev.notion,
            en: {
              token: extCfg.lexipro_notion_token || prev.notion?.en?.token || '',
              databaseId: extCfg.lexipro_notion_database_id || prev.notion?.en?.databaseId || ''
            }
          }
        };
      });
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
    const appearanceKeys = { lexipro_ui_theme: 'modern', lexipro_modern_color_mode: 'auto', lexipro_animal_color_mode: 'light' };
    let revision = 0;
    const onChanged = async (changes, area) => {
      if (area !== 'local' || !Object.keys(appearanceKeys).some(key => key in changes)) return;
      const current = ++revision;
      const config = await chrome.storage.local.get(appearanceKeys).catch(() => null);
      if (config && revision === current) setState(prev => ({ ...prev, ...extensionAppearance(config, prev) }));
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      revision++;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  // Measure left column height to keep right result card strictly aligned
  const leftColumnRef = useRef(null);

  useEffect(() => {
    const el = leftColumnRef.current;
    if (!el) return;

    const updateHeight = () => {
      const h = el.offsetHeight;
      if (h > 0) {
        document.documentElement.style.setProperty('--left-column-height', `${h}px`);
      }
    };

    updateHeight();
    const ro = new ResizeObserver(() => {
      updateHeight();
    });
    ro.observe(el);
    window.addEventListener('resize', updateHeight);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateHeight);
    };
  }, []);

  const toastTimerRef = useRef(null);
  const abortControllerRef = useRef(null);

  const dismissToast = useCallback(() => {
    clearTimeout(toastTimerRef.current);
    setToast((prev) => ({ ...prev, visible: false }));
  }, []);

  const showToast = useCallback((message, type = 'info') => {
    clearTimeout(toastTimerRef.current);
    setToast({ message, type, visible: true });
    const duration = type === 'error' ? 5000 : 2800;
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, duration);
  }, []);

  // Sync state to localStorage & document attributes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}

    // Apply skin
    document.documentElement.setAttribute('data-skin', state.skin);

    // Apply theme
    const activeTheme =
      state.theme === 'auto'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : state.theme;
    document.documentElement.setAttribute('data-theme', activeTheme);
  }, [state]);

  // Handle system color-scheme change when theme === 'auto'
  useEffect(() => {
    if (state.theme !== 'auto') return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => {
      document.documentElement.setAttribute('data-theme', e.matches ? 'dark' : 'light');
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [state.theme]);

  // Proactive Kimi Token Check on boot (auto-renew if < 3 days remaining)
  useEffect(() => {
    async function checkAndRenewTokens() {
      if (state.provider !== 'kimi_free' || !state.kimi_free?.refreshToken) return;
      const parsed = parseJwt(state.kimi_free.refreshToken);
      if (!parsed?.exp) return;

      const secondsRemaining = parsed.exp - Math.floor(Date.now() / 1000);
      const daysRemaining = secondsRemaining / (60 * 60 * 24);

      if (daysRemaining < 3) {
        console.log(`[Kimi Proactive Renew] Refresh token expires in ${daysRemaining.toFixed(1)} days. Renewing now...`);
        try {
          const res = await renewKimiTokens(state.kimi_free.refreshToken);
          if (res?.refreshToken && res?.accessToken) {
            setState((prev) => ({
              ...prev,
              kimi_free: {
                ...prev.kimi_free,
                refreshToken: res.refreshToken,
                accessToken: res.accessToken
              }
            }));
            showToast('Kimi 凭证已平滑自动续期 (+90天)', 'success');
          }
        } catch (err) {
          console.warn('[Kimi Proactive Renew Error]', err);
        }
      }
    }

    checkAndRenewTokens();
  }, [state.provider, state.kimi_free?.refreshToken, showToast]);

  // Preload Notion vocabulary cache on startup and when active language changes
  useEffect(() => {
    const creds = state.notion?.[state.activeLang];
    preloadNotionWords(state.activeLang, creds);
  }, [state.activeLang, state.notion]);

  // Manual Kimi Token Renewal
  const handleRenewKimi = async () => {
    if (!state.kimi_free?.refreshToken) {
      showToast('缺少 Refresh Token，无法续期', 'error');
      return;
    }
    setIsRenewingKimi(true);
    try {
      const res = await renewKimiTokens(state.kimi_free.refreshToken);
      if (res?.refreshToken && res?.accessToken) {
        setState((prev) => ({
          ...prev,
          kimi_free: {
            ...prev.kimi_free,
            refreshToken: res.refreshToken,
            accessToken: res.accessToken
          }
        }));
        showToast('Kimi 凭证已成功轮换续期 90 天！', 'success');
      } else {
        throw new Error('未返回有效 Token');
      }
    } catch (err) {
      showToast(`续期失败: ${err.message}`, 'error');
    } finally {
      setIsRenewingKimi(false);
    }
  };

  // Run translation
  const handleCancelTranslate = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    showToast('已停止本次翻译生成', 'info');
  }, [showToast]);

  const handleTranslate = async (overrideQuery = null) => {
    const textToTranslate = overrideQuery !== null ? overrideQuery : query;
    const trimmed = textToTranslate.trim();
    if (!trimmed) {
      showToast('请输入需要翻译的单词或文本', 'info');
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setWordTooltip(null);

    try {
      const res = await executeTranslation({
        provider: state.provider,
        query: trimmed,
        activeLang: state.activeLang,
        prompts: state.prompts,
        siliconflow: state.siliconflow,
        kimi_free: state.kimi_free,
        apiMode: state.apiMode,
        disableThinking: state.disableThinking !== false,
        signal: controller.signal
      });

      if (controller.signal.aborted) return;

      setOutputText(res.content);

      // Check if result is structured dictionary
      const parsedDict = tryParseDictionary(res.content, trimmed);
      setDictData(parsedDict);

      // Save automatically renewed Kimi tokens if returned
      if (res.updatedAccessToken || res.updatedRefreshToken) {
        setState((prev) => ({
          ...prev,
          kimi_free: {
            ...prev.kimi_free,
            accessToken: res.updatedAccessToken || prev.kimi_free.accessToken,
            refreshToken: res.updatedRefreshToken || prev.kimi_free.refreshToken
          }
        }));
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }
      showToast(`翻译异常: ${err.message}`, 'error');
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsLoading(false);
      }
    }
  };

  const syncExtensionAppearance = useCallback((skin, theme) => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    const mappedSkin = skin === 'animal-island' ? 'animal_island' : skin;
    const patch = { lexipro_ui_theme: mappedSkin };
    if (mappedSkin !== 'animal_island') {
      patch.lexipro_modern_color_mode = theme || 'auto';
    } else {
      patch.lexipro_animal_color_mode = theme || 'light';
    }
    chrome.storage.local.set(patch).catch(() => {});
  }, []);

  // Apply skin/theme changes immediately from SettingsModal (所见即所得)
  const handlePreviewAppearance = useCallback(({ skin, theme }) => {
    setState((prev) => {
      const nextSkin = skin || prev.skin;
      const nextTheme = theme || prev.theme;
      syncExtensionAppearance(nextSkin, nextTheme);
      return { ...prev, skin: nextSkin, theme: nextTheme };
    });
  }, [syncExtensionAppearance]);

  // Switch language
  const handleSelectLang = (lang) => {
    if (lang === state.activeLang) return;
    setState((prev) => ({ ...prev, activeLang: lang }));
    setQuery('');
    setOutputText('');
    setDictData(null);
  };

  // Interactive word lookup tooltip timers and handlers
  const hoverTimerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const briefLookupSeqRef = useRef(0);

  const openWordTooltip = (pos, lookupLang) => {
    const cached = getCachedBriefMeaning(pos.word, lookupLang);
    if (cached !== undefined) {
      setWordTooltip({
        ...pos,
        briefMeaning: cached,
        briefLoading: false
      });
      return;
    }

    const seq = ++briefLookupSeqRef.current;
    setWordTooltip({
      ...pos,
      briefMeaning: '',
      briefLoading: true
    });

    fetchBriefMeaning(pos.word, lookupLang).then((meaning) => {
      if (seq !== briefLookupSeqRef.current) return;
      setWordTooltip((prev) => {
        if (!prev || prev.word !== pos.word) return prev;
        return {
          ...prev,
          briefMeaning: meaning || '',
          briefLoading: false
        };
      });
    });
  };

  const handleWordClick = (word, e, mode = 'click') => {
    if (!word) return;
    const cleanWord = word.trim().replace(/^[^\w\u4e00-\u9fa5\u3040-\u30ff]+|[^\w\u4e00-\u9fa5\u3040-\u30ff]+$/g, '');
    if (!cleanWord || cleanWord.length > 40) return;

    const el = e.currentTarget || e.target;
    if (!el || typeof el.getBoundingClientRect !== 'function') return;

    const rect = el.getBoundingClientRect();
    const tooltipHeight = 42;
    const tooltipWidth = 250;

    // 智能下方/上方判断：优先展示在单词下方；下方没有余量展示在上方；上方无余量展示在下方
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    let placement = 'bottom';
    let y = 0;

    if (spaceBelow >= tooltipHeight + 14) {
      // 下方空间充足 -> 紧贴单词下方
      placement = 'bottom';
      y = rect.bottom + 6;
    } else if (spaceAbove >= tooltipHeight + 14) {
      // 下方无余量，上方充足 -> 紧贴单词上方
      placement = 'top';
      y = rect.top - 6;
    } else {
      // 两边都紧凑时，选空间更大的一侧
      if (spaceBelow >= spaceAbove) {
        placement = 'bottom';
        y = rect.bottom + 6;
      } else {
        placement = 'top';
        y = rect.top - 6;
      }
    }

    // 水平位置：居中对齐单词，并做视口左右边缘防溢出处理
    const rawX = rect.left + rect.width / 2;
    const minX = tooltipWidth / 2 + 14;
    const maxX = window.innerWidth - tooltipWidth / 2 - 14;
    const x = Math.max(minX, Math.min(rawX, maxX));
    const arrowOffset = rawX - x; // 箭头微调偏移量

    const pos = {
      word: cleanWord,
      x,
      y,
      placement,
      arrowOffset
    };

    const lookupLang = /[a-zA-Z]/.test(cleanWord) ? 'en' : state.activeLang;

    if (mode === 'hover') {
      clearTimeout(closeTimerRef.current);
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = setTimeout(() => {
        openWordTooltip(pos, lookupLang);
      }, 100);
    } else if (mode === 'leave') {
      clearTimeout(hoverTimerRef.current);
      // 留出充分的桥接时间（450ms），确保鼠标从单词划入气泡不消失
      closeTimerRef.current = setTimeout(() => {
        setWordTooltip(null);
      }, 450);
    } else {
      // 点击直接打开
      clearTimeout(hoverTimerRef.current);
      clearTimeout(closeTimerRef.current);
      openWordTooltip(pos, lookupLang);
    }
  };

  const handleKeepTooltip = () => {
    clearTimeout(closeTimerRef.current);
  };

  const handleLeaveTooltip = () => {
    closeTimerRef.current = setTimeout(() => {
      setWordTooltip(null);
    }, 300);
  };

  const handleWordTranslate = (wordToTranslate) => {
    setWordTooltip(null);
    setQuery(wordToTranslate);
    handleTranslate(wordToTranslate);
  };

  const appShell = (
    <div className="app-container">
      {/* Top Navigation & App Bar */}
      <Header
        skin={state.skin}
        provider={state.provider}
        sfModel={state.siliconflow?.model || ALLOWED_SF_MODELS[0]}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {/* Main Responsive Split Grid */}
      <main>
        {/* Left Column: Language selector, input, desktop hints */}
        <div className="left-column" ref={leftColumnRef}>
          <LangTabs
            activeLang={state.activeLang}
            skin={state.skin}
            onSelectLang={handleSelectLang}
          />

          <InputPanel
            query={query}
            activeLang={state.activeLang}
            isLoading={isLoading}
            onChangeQuery={setQuery}
            onTranslate={(overrideQuery) =>
              handleTranslate(typeof overrideQuery === 'string' ? overrideQuery : null)
            }
            onCancelTranslate={handleCancelTranslate}
            onToast={showToast}
          />

          <DesktopTips skin={state.skin} />
        </div>

        {/* Right Column: Result Card, dictionary view, copy & pronunciation */}
        <ErrorBoundary>
          <ResultPanel
            outputText={outputText}
            dictData={dictData}
            isLoading={isLoading}
            query={query}
            activeLang={state.activeLang}
            skin={state.skin}
            notionConfig={state.notion}
            onToast={showToast}
            onWordClick={handleWordClick}
            onRetry={() => handleTranslate()}
            onTryExample={(exampleText) => {
              setQuery(exampleText);
              handleTranslate(exampleText);
            }}
          />
        </ErrorBoundary>
      </main>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        config={state}
        onPreviewAppearance={handlePreviewAppearance}
        onSave={(updatedConfig) => {
          setState(updatedConfig);
          if (typeof chrome !== 'undefined' && chrome.storage?.local) {
            const mappedSkin = updatedConfig.skin === 'animal-island' ? 'animal_island' : updatedConfig.skin;
            const patch = {
              lexipro_ui_theme: mappedSkin,
              lexipro_llm_provider: updatedConfig.provider === 'kimi_free' ? 'kimi_free' : 'siliconflow',
              lexipro_disable_thinking: updatedConfig.disableThinking !== false,
              lexipro_sf_model: updatedConfig.siliconflow?.model || 'Qwen/Qwen3-8B',
              lexipro_sf_api_key: updatedConfig.siliconflow?.key || '',
              lexipro_kimi_refresh_token: updatedConfig.kimi_free?.refreshToken || '',
              lexipro_kimi_access_token: updatedConfig.kimi_free?.accessToken || '',
              lexipro_notion_token: updatedConfig.notion?.en?.token || '',
              lexipro_notion_database_id: updatedConfig.notion?.en?.databaseId || ''
            };
            if (mappedSkin !== 'animal_island') {
              patch.lexipro_modern_color_mode = updatedConfig.theme || 'auto';
            } else {
              patch.lexipro_animal_color_mode = updatedConfig.theme || 'light';
            }
            chrome.storage.local.set(patch).catch(() => {});
          }
        }}
        onRenewKimi={handleRenewKimi}
        isRenewingKimi={isRenewingKimi}
        onToast={showToast}
      />

      {/* Floating Word Lookup Tooltip (rendered to document.body to avoid parent container transform/filter offset) */}
      {wordTooltip &&
        createPortal(
          <div
            className={`word-floating-tooltip placement-${wordTooltip.placement || 'bottom'}`}
            style={{
              position: 'fixed',
              left: `${wordTooltip.x}px`,
              top: `${wordTooltip.y}px`
            }}
            onMouseEnter={handleKeepTooltip}
            onMouseLeave={handleLeaveTooltip}
          >
            <div className="word-tooltip-content">
              {wordTooltip.briefMeaning ? (
                <span className="tooltip-word-label tooltip-brief-meaning">{wordTooltip.briefMeaning}</span>
              ) : wordTooltip.briefLoading ? (
                <span className="tooltip-word-label tooltip-brief-loading">查词中…</span>
              ) : null}
              <button
                className="tooltip-btn tooltip-btn-speak"
                onClick={() => playWordAudioWithYoudao(wordTooltip.word, state.activeLang)}
              >
                <span>🔊 读音</span>
              </button>
              <button
                className="tooltip-btn tooltip-btn-translate"
                onClick={() => handleWordTranslate(wordTooltip.word)}
              >
                <svg viewBox="0 0 24 24" style={{ width: '13px', height: '13px', fill: 'currentColor' }}>
                  <path d="M19 12l2.5-2.5L19 7l-2.5 2.5L19 12zm-8-3L8.5 3 6 9 0 11.5 6 14l2.5 6 2.5-6 6-2.5-6-2.5z" />
                </svg>
                <span>AI 解释</span>
              </button>
            </div>
            <div
              className="tooltip-arrow"
              style={{
                marginLeft: `${wordTooltip.arrowOffset || 0}px`
              }}
            />
          </div>,
          document.body
        )}

      {/* Global Toast Notification */}
      <Toast
        message={toast.message}
        type={toast.type}
        visible={toast.visible}
        onDismiss={dismissToast}
      />
    </div>
  );

  return state.skin === 'animal-island' ? (
    <Cursor
      forceAll={false}
      style={{
        width: '100%',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      {appShell}
    </Cursor>
  ) : (
    appShell
  );
}
