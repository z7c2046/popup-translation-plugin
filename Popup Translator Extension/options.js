/**
 * Popup Translation - Options Script
 * 遵循 GEMINI_TRANSLATION_UX_BLUEPRINT 规范：即时自动同步与真实保存语义、静态排版预览、双皮肤深浅自适应、本地生词本管理与连通性测试
 */

const DEFAULT_CONFIG = {
  lexipro_ui_theme: 'modern',
  lexipro_modern_color_mode: 'auto',
  lexipro_modern_background: 'dots',
  lexipro_animal_color_mode: 'light',
  lexipro_animal_background: 'default',
  lexipro_animal_bg_dark_override: false,
  lexipro_vocab_highlight_color: 'theme',
  lexipro_selection_trigger_mode: 'click',
  lexipro_chinese_selection_mode: 'word_only',
  lexipro_llm_provider: 'siliconflow',
  lexipro_sf_model: 'Qwen/Qwen2.5-7B-Instruct',
  lexipro_sf_api_key: '',
  lexipro_kimi_refresh_token: '',
  lexipro_kimi_access_token: '',
  lexipro_disable_thinking: true,
  lexipro_auto_pronounce: false,
  lexipro_excluded_sites: [],
  lexipro_notion_token: '',
  lexipro_notion_database_id: '',
  lexipro_notion_data_v5: '[]',
  lexipro_site_translation_style: 'replace',
  lexipro_site_auto_translate: false,
  lexipro_auto_translate_sites: [],
  lexipro_immersion_sites: [],
  lexipro_tts_engine: 'edge',
  lexipro_kokoro_voice: 'af_heart',
  lexipro_local_tts_url: 'http://127.0.0.1:18080'
};

// guokaigdg/animal-island-ui 官方 19 种 Background 定义
const ANIMAL_BACKGROUNDS = [
  { id: 'default', cn: '奶油色波点', color: '#725d42', wide: false },
  { id: 'grid', cn: '网格', color: '#725d42', wide: false },
  { id: 'dots-dark-green', cn: '深绿波点', color: '#3a6b3a', wide: false },
  { id: 'sprinkles', cn: '彩色针糖', color: '#725d42', wide: true },
  { id: 'sweet-corner', cn: '甜点街角', color: '#725d42', wide: true },
  { id: 'coffee-break', cn: '咖啡时光', color: '#725d42', wide: true },
  { id: 'starry-camp', cn: '暗夜波点', color: '#e2e8f8', wide: false },
  { id: 'dots-pink', cn: '应用粉', color: '#a85565', wide: false },
  { id: 'dots-purple', cn: '紫色', color: '#6a3a9a', wide: false },
  { id: 'dots-blue', cn: '应用蓝', color: '#4a5a8a', wide: false },
  { id: 'dots-yellow', cn: '应用黄', color: '#7a6528', wide: false },
  { id: 'dots-orange', cn: '应用橙', color: '#8a4a2a', wide: false },
  { id: 'dots-teal', cn: '应用青', color: '#2a6b5a', wide: false },
  { id: 'dots-green', cn: '应用绿', color: '#3a6b3a', wide: false },
  { id: 'dots-red', cn: '应用红', color: '#9a3a3a', wide: false },
  { id: 'dots-lime-green', cn: '青柠绿', color: '#5a6b28', wide: false },
  { id: 'dots-yellow-green', cn: '黄绿色', color: '#6a5a28', wide: false },
  { id: 'dots-brown', cn: '棕色', color: '#5a4a2a', wide: false },
  { id: 'dots-warm-peach-pink', cn: '暖桃粉', color: '#8a4a2a', wide: false },
  { id: 'dots-gray', cn: '白色波点', color: '#5a5a5a', wide: false }
];

function normalizeUiSkin(val) {
  if (val === 'amber') return 'mono';
  if (val === 'animal_island' || val === 'mono') return val;
  if (val === 'market_desk' || val === 'modern' || !val) return 'modern';
  return 'modern';
}

function normalizeColorMode(val) {
  if (val === 'light' || val === 'dark') return val;
  return 'auto';
}

function normalizeAnimalColorMode(val) {
  if (val === 'dark' || val === 'auto') return val;
  return 'light';
}

function normalizeAnimalBg(val) {
  return ANIMAL_BACKGROUNDS.some(bg => bg.id === val) ? val : 'default';
}

const MODERN_BACKGROUNDS = [
  { id: 'dots', cn: '极简圆点' },
  { id: 'grid', cn: '细线方格' },
  { id: 'blueprint', cn: '工程双网格' },
  { id: 'dot-grid', cn: '交点网格' },
  { id: 'diagonal', cn: '极细斜纹' },
  { id: 'diamond', cn: '菱形交叉网' },
  { id: 'lined', cn: '手账横线' },
  { id: 'checkers', cn: '微格棋盘' },
  { id: 'staggered', cn: '错位星点' },
  { id: 'solid', cn: '纯净留白' }
];

function normalizeModernBg(val) {
  return MODERN_BACKGROUNDS.some(bg => bg.id === val) ? val : 'dots';
}

function normalizeLlmProvider(val) {
  return val === 'kimi_free' ? 'kimi_free' : 'siliconflow';
}

function normalizeSelectionTriggerMode(val) {
  if (val === 'hover' || val === 'direct' || val === 'alt_select') return val;
  return 'click';
}

function normalizeChineseSelectionMode(val) {
  if (val === 'off' || val === 'always') return val;
  return 'word_only';
}

const VOCAB_HIGHLIGHT_PRESETS = [
  { id: 'theme', label: '跟随皮肤' },
  { id: '#F59E0B', label: '琥珀黄' },
  { id: '#3B82F6', label: '晴空蓝' },
  { id: '#10B981', label: '翡翠绿' },
  { id: '#EC4899', label: '樱花粉' },
  { id: '#8B5CF6', label: '薰衣草紫' },
  { id: '#F97316', label: '暖橘橙' },
  { id: '#06B6D4', label: '湖水青' }
];

function normalizeVocabHighlightColor(val) {
  if (val === undefined || val === null) return 'theme';
  const raw = String(val).trim();
  if (!raw || /^(theme|default|auto)$/i.test(raw)) return 'theme';
  const cleaned = raw.startsWith('#') ? raw.slice(1) : raw;
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned.split('').map(c => c + c).join('').toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return 'theme';
}

function buildVocabHighlightPalette(hex, isDark = false) {
  const normalized = normalizeVocabHighlightColor(hex);
  if (normalized === 'theme') return null;
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);

  const toHex = (c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0');
  const rgbHex = (rgb) => `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
  const mix = (a, target, t) => [
    a[0] + (target[0] - a[0]) * t,
    a[1] + (target[1] - a[1]) * t,
    a[2] + (target[2] - a[2]) * t
  ];
  const linearize = (ch) => {
    const s = ch / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = (rgb) => 0.2126 * linearize(rgb[0]) + 0.7152 * linearize(rgb[1]) + 0.0722 * linearize(rgb[2]);
  const contrast = (c1, c2) => {
    const l1 = lum(c1);
    const l2 = lum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  const base = [r, g, b];
  const surface = isDark ? [24, 24, 27] : [255, 255, 255];
  const bgTop = isDark ? mix(base, surface, 0.72) : mix(base, surface, 0.84);
  const bgBottom = isDark ? mix(base, surface, 0.80) : mix(base, surface, 0.72);
  const hoverTop = isDark ? mix(base, surface, 0.64) : mix(base, surface, 0.76);
  const hoverBottom = isDark ? mix(base, surface, 0.72) : mix(base, surface, 0.62);

  const bgCheck = mix(bgTop, bgBottom, 0.5);
  const textAnchor = isDark ? [255, 255, 255] : [15, 23, 42];
  let textRgb = mix(base, textAnchor, isDark ? 0.62 : 0.60);
  for (let step = 0.68; step <= 1.0 && contrast(textRgb, bgCheck) < 4.55; step += 0.04) {
    textRgb = mix(base, textAnchor, Math.min(1, step));
  }
  if (contrast(textRgb, bgCheck) < 4.5) {
    textRgb = textAnchor;
  }

  const underlineRgb = isDark ? mix(base, [255, 255, 255], 0.14) : mix(base, [15, 23, 42], 0.18);
  const hoverUnderlineRgb = isDark ? mix(base, [255, 255, 255], 0.28) : mix(base, [15, 23, 42], 0.30);

  return {
    hex: normalized,
    bg: `linear-gradient(180deg, ${rgbHex(bgTop)}, ${rgbHex(bgBottom)})`,
    hoverBg: `linear-gradient(180deg, ${rgbHex(hoverTop)}, ${rgbHex(hoverBottom)})`,
    text: rgbHex(textRgb),
    shadow: `inset 0 0 0 1px rgba(${r}, ${g}, ${b}, ${isDark ? '0.52' : '0.48'}), inset 0 -2px 0 ${rgbHex(underlineRgb)}`,
    hoverShadow: `inset 0 0 0 1px rgba(${r}, ${g}, ${b}, ${isDark ? '0.85' : '0.82'}), inset 0 -2px 0 ${rgbHex(hoverUnderlineRgb)}`
  };
}

document.addEventListener('DOMContentLoaded', async () => {
  const themeSelect = document.getElementById('ui-theme-select');
  const selectionTriggerSelect = document.getElementById('selection-trigger-select');
  const chineseSelectionSelect = document.getElementById('chinese-selection-select');
  const llmProviderSelect = document.getElementById('llm-provider-select');
  const sfActiveBadge = document.getElementById('sf-active-badge');
  const kimiActiveBadge = document.getElementById('kimi-active-badge');
  const modelSelect = document.getElementById('sf-model-select');
  const keyInput = document.getElementById('sf-key-input');
  const btnToggleKey = document.getElementById('btn-toggle-sf-key');
  const kimiRefreshInput = document.getElementById('kimi-refresh-token-input');
  const kimiAccessInput = document.getElementById('kimi-access-token-input');
  const btnToggleKimiRefresh = document.getElementById('btn-toggle-kimi-refresh');
  const btnToggleKimiAccess = document.getElementById('btn-toggle-kimi-access');
  const thinkingCheck = document.getElementById('disable-thinking-check');
  const autoPronounceCheck = document.getElementById('auto-pronounce-check');
  const excludedSitesInput = document.getElementById('excluded-sites-input');
  const autoTranslateSitesInput = document.getElementById('auto-translate-sites-input');
  const immersionSitesInput = document.getElementById('immersion-sites-input');
  const notionTokenInput = document.getElementById('notion-token-input');
  const notionDbInput = document.getElementById('notion-db-input');
  const siteStyleSelect = document.getElementById('site-style-select');
  const ttsEngineSelect = document.getElementById('tts-engine-select');
  const kokoroOptionsGroup = document.getElementById('kokoro-options-group');
  const kokoroVoiceSelect = document.getElementById('kokoro-voice-select');
  const kokoroStatusBadge = document.getElementById('kokoro-status-badge');
  const btnPreloadKokoro = document.getElementById('btn-preload-kokoro');
  const btnTestKokoro = document.getElementById('btn-test-kokoro');
  const kokoroMsg = document.getElementById('kokoro-msg');

  const localServiceGroup = document.getElementById('local-service-group');
  const edgeTtsGroup = document.getElementById('edge-tts-group');
  const btnTestEdgeEn = document.getElementById('btn-test-edge-en');
  const btnTestEdgeJa = document.getElementById('btn-test-edge-ja');
  const localServiceUrlInput = document.getElementById('local-service-url');
  const localServiceStatusBadge = document.getElementById('local-service-status-badge');
  const btnCheckLocalService = document.getElementById('btn-check-local-service');
  const btnTestLocalService = document.getElementById('btn-test-local-service');
  const btnTestLocalMelo = document.getElementById('btn-test-local-melo');

  const btnTestSf = document.getElementById('btn-test-sf');
  const testSfResult = document.getElementById('test-sf-result');
  const btnTestKimi = document.getElementById('btn-test-kimi');
  const testKimiResult = document.getElementById('test-kimi-result');
  const btnToggleNotionToken = document.getElementById('btn-toggle-notion-token');
  const btnTestNotion = document.getElementById('btn-test-notion');
  const testNotionResult = document.getElementById('test-notion-result');
  const btnSave = document.getElementById('btn-save');
  const btnSaveLabel = document.getElementById('btn-save-label');
  const btnReset = document.getElementById('btn-reset');
  const saveMsg = document.getElementById('save-msg');
  const previewBox = document.getElementById('preview-box');
  const pageBackdrop = document.querySelector('.page-backdrop');
  const modernColorModeGroup = document.getElementById('modern-color-mode-group');
  const modernColorIndicator = document.getElementById('modern-color-indicator');
  const modernColorButtons = Array.from(document.querySelectorAll('#modern-color-mode-control .segmented-tab-btn'));
  const modernBgGroup = document.getElementById('modern-bg-group');
  const modernBgGrid = document.getElementById('modern-bg-grid');
  const modernBgCurrentBadge = document.getElementById('modern-bg-current-badge');
  const animalBgGroup = document.getElementById('animal-bg-group');
  const animalColorIndicator = document.getElementById('animal-color-indicator');
  const animalColorButtons = Array.from(document.querySelectorAll('#animal-color-mode-control .segmented-tab-btn'));
  const animalWallpaperSubbox = document.getElementById('animal-wallpaper-subbox');
  const animalBgGrid = document.getElementById('animal-bg-grid');
  const animalBgCurrentBadge = document.getElementById('animal-bg-current-badge');
  const vocabHighlightSwatches = document.getElementById('vocab-highlight-swatches');
  const vocabHighlightColorPicker = document.getElementById('vocab-highlight-color-picker');
  const vocabHighlightHexInput = document.getElementById('vocab-highlight-hex-input');
  const vocabHighlightColorBadge = document.getElementById('vocab-highlight-color-badge');
  const btnResetHighlightColor = document.getElementById('btn-reset-highlight-color');
  const activePanelTitle = document.getElementById('active-panel-title');
  const panelSubtitle = document.getElementById('panel-subtitle');
  const adminShell = document.querySelector('.admin-shell');
  const navTabs = Array.from(document.querySelectorAll('.sidebar-nav .nav-item'));
  const settingsPanels = Array.from(document.querySelectorAll('.settings-panel'));

  // 新手引导与本地生词本管理引用
  const onboardingAiBanner = document.getElementById('onboarding-ai-banner');
  const btnBannerGoAi = document.getElementById('btn-banner-go-ai');
  const localVocabCountBadge = document.getElementById('local-vocab-count-badge');
  const btnExportVocabCsv = document.getElementById('btn-export-vocab-csv');
  const vocabSearchInput = document.getElementById('vocab-search-input');
  const localVocabListEl = document.getElementById('local-vocab-list');

  let currentColorMode = 'auto';
  let currentModernBg = 'dots';
  let currentAnimalColorMode = 'light';
  let currentAnimalBg = 'default';
  let currentAnimalBgDarkOverride = false;
  let currentVocabHighlightColor = 'theme';
  let hasUnsavedTextEdits = false;
  let saveMsgTimer = null;

  const colorMediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function resolveModernTheme(mode) {
    if (mode === 'dark') return 'dark';
    if (mode === 'light') return 'light';
    return (colorMediaQuery && colorMediaQuery.matches) ? 'dark' : 'light';
  }

  function showSaveFeedback(text = '● 已自动保存', isDirty = false) {
    hasUnsavedTextEdits = Boolean(isDirty);
    if (btnSaveLabel) {
      btnSaveLabel.textContent = hasUnsavedTextEdits ? '保存未提交更改 *' : '保存全部设置';
    }
    if (!saveMsg) return;
    if (saveMsgTimer) clearTimeout(saveMsgTimer);
    saveMsg.innerText = text;
    saveMsg.className = isDirty ? 'save-msg text-warning' : 'save-msg text-success';
    if (!isDirty) {
      saveMsgTimer = setTimeout(() => {
        if (!hasUnsavedTextEdits) saveMsg.innerText = '';
      }, 2400);
    }
  }

  function saveStoragePatch(patch) {
    if (hasChromeStorage) {
      return chrome.storage.local.set(patch).catch(() => {});
    }
    try {
      for (const [k, v] of Object.entries(patch)) {
        localStorage.setItem(k, JSON.stringify(v));
      }
    } catch (e) {}
    return Promise.resolve();
  }

  function getEffectiveAnimalBg() {
    const isSystemDark = typeof resolveModernTheme === 'function' && resolveModernTheme('auto') === 'dark';
    const hasOverride = typeof currentAnimalBgDarkOverride !== 'undefined' && Boolean(currentAnimalBgDarkOverride);
    if (!hasOverride) return isSystemDark ? 'starry-camp' : 'dots-gray';
    return normalizeAnimalBg(currentAnimalBg);
  }

  function renderAnimalBgPicker() {
    if (!animalBgGrid) return;
    animalBgGrid.innerHTML = '';
    const effectiveBg = getEffectiveAnimalBg();
    ANIMAL_BACKGROUNDS.forEach((bg) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `aiu-bg-tile aiu-bg-${bg.id}${bg.wide ? ' is-wide' : ''}`;
      btn.dataset.bg = bg.id;
      btn.style.color = bg.color;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', bg.id === effectiveBg ? 'true' : 'false');
      if (bg.id === effectiveBg) {
        btn.classList.add('is-selected');
      }
      btn.innerHTML = `
        <span class="aiu-bg-tile-check" aria-hidden="true">✓</span>
        <span class="aiu-bg-tile-cn">${bg.cn}</span>
        <span class="aiu-bg-tile-id">${bg.id}</span>
      `;
      btn.addEventListener('click', async () => {
        currentAnimalBg = normalizeAnimalBg(bg.id);
        if (typeof currentAnimalBgDarkOverride !== 'undefined') {
          currentAnimalBgDarkOverride = true;
        }
        applySkinToDocument();
        await saveStoragePatch({
          lexipro_animal_background: currentAnimalBg,
          lexipro_animal_bg_dark_override: true
        });
      });
      animalBgGrid.appendChild(btn);
    });
  }

  function renderModernBgPicker() {
    if (!modernBgGrid) return;
    modernBgGrid.innerHTML = '';
    MODERN_BACKGROUNDS.forEach((bg) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pt-mbg-tile';
      btn.dataset.modernBg = bg.id;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', bg.id === currentModernBg ? 'true' : 'false');
      if (bg.id === currentModernBg) {
        btn.classList.add('selected');
      }
      btn.innerHTML = `
        <span class="pt-mbg-swatch" data-modern-bg="${bg.id}" aria-hidden="true"></span>
        <span class="pt-mbg-label">${bg.cn}</span>
      `;
      btn.addEventListener('click', async () => {
        currentModernBg = normalizeModernBg(bg.id);
        applySkinToDocument();
        await saveStoragePatch({ lexipro_modern_background: currentModernBg });
        showSaveFeedback('● 已自动保存');
      });
      modernBgGrid.appendChild(btn);
    });
  }

  function syncSegmentedControl() {
    const modes = ['auto', 'light', 'dark'];
    const idx = Math.max(0, modes.indexOf(currentColorMode));
    if (modernColorIndicator) {
      modernColorIndicator.style.transform = `translateX(${idx * 100}%)`;
    }
    modernColorButtons.forEach((btn) => {
      const isSelected = btn.dataset.mode === currentColorMode;
      btn.classList.toggle('selected', isSelected);
      btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
    });

    if (typeof animalColorButtons !== 'undefined' && Array.isArray(animalColorButtons)) {
      const animalModes = ['light', 'dark', 'auto'];
      const aIdx = Math.max(0, animalModes.indexOf(typeof currentAnimalColorMode !== 'undefined' ? currentAnimalColorMode : 'light'));
      if (typeof animalColorIndicator !== 'undefined' && animalColorIndicator) {
        animalColorIndicator.style.transform = `translateX(${aIdx * 100}%)`;
      }
      animalColorButtons.forEach((btn) => {
        const isSel = btn.dataset.animalMode === (typeof currentAnimalColorMode !== 'undefined' ? currentAnimalColorMode : 'light');
        btn.classList.toggle('selected', isSel);
        btn.setAttribute('aria-checked', isSel ? 'true' : 'false');
      });
    }
  }

  function applySkinToDocument() {
    const skin = normalizeUiSkin(themeSelect ? themeSelect.value : 'modern');
    // 动森经典保持清爽浅色卡片，系统深色模式仅自动切换背景壁纸为露营星夜（用户可随时手动更改）
    const resolvedTheme = skin !== 'animal_island'
      ? resolveModernTheme(currentColorMode)
      : 'light';
    const effectiveAnimalBg = getEffectiveAnimalBg();

    document.body.setAttribute('data-skin', skin);
    document.body.setAttribute('data-theme', resolvedTheme);

    if (pageBackdrop) {
      if (skin === 'animal_island') {
        pageBackdrop.setAttribute('data-animal-bg', effectiveAnimalBg);
      } else {
        pageBackdrop.removeAttribute('data-animal-bg');
      }
      if (skin !== 'animal_island') {
        pageBackdrop.setAttribute('data-modern-bg', typeof currentModernBg !== 'undefined' ? currentModernBg : 'dots');
      } else {
        pageBackdrop.removeAttribute('data-modern-bg');
      }
    }

    if (modernColorModeGroup) {
      modernColorModeGroup.style.display = skin !== 'animal_island' ? 'block' : 'none';
    }
    if (typeof modernBgGroup !== 'undefined' && modernBgGroup) {
      modernBgGroup.style.display = skin !== 'animal_island' ? 'block' : 'none';
    }
    if (animalBgGroup) {
      animalBgGroup.style.display = skin === 'animal_island' ? 'block' : 'none';
    }
    if (typeof animalWallpaperSubbox !== 'undefined' && animalWallpaperSubbox) {
      animalWallpaperSubbox.style.opacity = '1';
    }

    syncSegmentedControl();

    if (typeof modernBgGrid !== 'undefined' && modernBgGrid) {
      const effModernBg = typeof currentModernBg !== 'undefined' ? currentModernBg : 'dots';
      const mMeta = MODERN_BACKGROUNDS.find(b => b.id === effModernBg) || MODERN_BACKGROUNDS[0];
      if (typeof modernBgCurrentBadge !== 'undefined' && modernBgCurrentBadge) {
        modernBgCurrentBadge.textContent = mMeta.cn;
      }
      modernBgGrid.querySelectorAll('.pt-mbg-tile').forEach((tile) => {
        const isSel = tile.dataset.modernBg === effModernBg;
        tile.classList.toggle('selected', isSel);
        tile.setAttribute('aria-checked', isSel ? 'true' : 'false');
      });
    }

    if (animalBgGrid) {
      const bgMeta = ANIMAL_BACKGROUNDS.find(b => b.id === effectiveAnimalBg) || ANIMAL_BACKGROUNDS[0];
      if (animalBgCurrentBadge) {
        animalBgCurrentBadge.textContent = bgMeta.cn;
      }
      animalBgGrid.querySelectorAll('.aiu-bg-tile').forEach((tile) => {
        const isSel = tile.dataset.bg === effectiveAnimalBg;
        tile.classList.toggle('is-selected', isSel);
        tile.setAttribute('aria-checked', isSel ? 'true' : 'false');
      });
    }
  }

  // 侧边栏分栏导航切换与 URL Hash 记忆
  function switchPanel(panelName, { updateHash = true } = {}) {
    const targetPanel = document.getElementById(`panel-${panelName}`);
    const targetTab = document.getElementById(`tab-${panelName}`);
    if (!targetPanel || !targetTab) return;

    navTabs.forEach((tab) => {
      const isTarget = tab === targetTab;
      tab.classList.toggle('is-active', isTarget);
      tab.setAttribute('aria-selected', isTarget ? 'true' : 'false');
    });

    settingsPanels.forEach((panel) => {
      panel.classList.toggle('is-active', panel === targetPanel);
    });

    if (activePanelTitle) {
      activePanelTitle.textContent = targetPanel.dataset.title || targetTab.textContent.trim();
    }
    if (panelSubtitle) {
      panelSubtitle.textContent = targetPanel.dataset.subtitle || '';
    }

    const workspaceBody = document.querySelector('.workspace-body');
    if (workspaceBody) workspaceBody.scrollTop = 0;

    if (updateHash && window.location.hash !== `#${panelName}`) {
      try {
        history.replaceState(null, '', `#${panelName}`);
      } catch (e) {}
    }
  }

  navTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      switchPanel(tab.dataset.panel);
    });
    tab.addEventListener('keydown', (e) => {
      let nextIdx = -1;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        nextIdx = (index + 1) % navTabs.length;
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        nextIdx = (index - 1 + navTabs.length) % navTabs.length;
      }
      if (nextIdx >= 0) {
        e.preventDefault();
        const nextTab = navTabs[nextIdx];
        nextTab.focus();
        switchPanel(nextTab.dataset.panel);
      }
    });
  });

  const initialPanel = window.location.hash.replace(/^#/, '');
  if (initialPanel && document.getElementById(`panel-${initialPanel}`)) {
    switchPanel(initialPanel, { updateHash: false });
  }
  window.addEventListener('hashchange', () => {
    const nextPanel = window.location.hash.replace(/^#/, '');
    if (nextPanel && document.getElementById(`panel-${nextPanel}`)) {
      switchPanel(nextPanel, { updateHash: false });
    }
  });
  if (adminShell) {
    void adminShell.offsetHeight;
    requestAnimationFrame(() => {
      adminShell.classList.add('is-ready');
    });
  }

  // 支持 Ctrl+S / Cmd+S 快捷保存与未保存离开提示
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      btnSave?.click();
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (hasUnsavedTextEdits) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // 规范化提取 32 位 Notion Database ID (去横杠与 URL 前后缀)
  function cleanDatabaseId(raw) {
    if (!raw) return '';
    const trimmed = String(raw).trim();
    const match = trimmed.match(/([a-f0-9]{32})/i) || trimmed.match(/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i);
    if (match) {
      return match[1].replace(/-/g, '');
    }
    return trimmed;
  }

  // 解析并清洗排除网站域名列表
  function parseExcludedSites(rawText) {
    if (!rawText) return [];
    const lines = String(rawText).split(/[\n,;]+/);
    const result = [];
    for (const line of lines) {
      let clean = line.trim().toLowerCase();
      clean = clean.replace(/^[a-zA-Z]+:\/\//, '').split('/')[0].split(':')[0].trim();
      if (clean && !result.includes(clean)) {
        result.push(clean);
      }
    }
    return result;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    }[s]));
  }

  // 读取配置
  const hasChromeStorage = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  let stored = { ...DEFAULT_CONFIG };
  if (hasChromeStorage) {
    stored = await chrome.storage.local.get(DEFAULT_CONFIG);
  } else {
    try {
      for (const k of Object.keys(DEFAULT_CONFIG)) {
        const raw = localStorage.getItem(k);
        if (raw !== null) stored[k] = JSON.parse(raw);
      }
    } catch (e) {}
  }

  // ==================== 本地生词本解析、渲染、删除与 CSV 导出 ====================
  let localVocabItems = [];
  function loadLocalVocabFromRaw(rawVal) {
    if (Array.isArray(rawVal)) {
      localVocabItems = rawVal;
      return;
    }
    if (typeof rawVal === 'string' && rawVal.trim()) {
      try {
        const parsed = JSON.parse(rawVal);
        localVocabItems = Array.isArray(parsed) ? parsed : [];
        return;
      } catch (e) {}
    }
    localVocabItems = [];
  }

  function renderLocalVocabManager() {
    if (localVocabCountBadge) {
      localVocabCountBadge.textContent = `${localVocabItems.length} 词`;
    }
    if (!localVocabListEl) return;

    const keyword = (vocabSearchInput?.value || '').trim().toLowerCase();
    const filtered = keyword
      ? localVocabItems.filter(it =>
          String(it.originalWord || it.word || '').toLowerCase().includes(keyword) ||
          String(it.exp || '').toLowerCase().includes(keyword)
        )
      : localVocabItems;

    if (filtered.length === 0) {
      localVocabListEl.innerHTML = `
        <div class="vocab-empty-state">
          ${localVocabItems.length === 0
            ? '生词本暂为空。在网页划词弹窗或右上角快捷查词框中点击星标，即可一键加入生词本并在网页自动高亮。'
            : '没有找到匹配的生词。'}
        </div>
      `;
      return;
    }

    localVocabListEl.innerHTML = filtered.slice().reverse().map((item) => {
      const displayWord = escapeHtml(item.originalWord || item.word || '');
      const keyWord = escapeHtml(String(item.word || '').toLowerCase());
      const meaning = escapeHtml(item.exp || '暂无释义');
      return `
        <div class="vocab-row-item" data-word="${keyWord}">
          <div class="vocab-row-main">
            <span class="vocab-row-word">${displayWord}</span>
            <span class="vocab-row-exp">${meaning}</span>
          </div>
          <div class="vocab-row-actions">
            <button type="button" class="vocab-row-btn vocab-play-btn" data-play="${displayWord}" title="朗读单词" aria-label="朗读单词">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
              </svg>
            </button>
            <button type="button" class="vocab-row-btn vocab-del-btn" data-del="${keyWord}" title="移除该生词" aria-label="移除该生词">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                <path d="M10 11v6"/>
                <path d="M14 11v6"/>
              </svg>
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  localVocabListEl?.addEventListener('click', async (e) => {
    const playBtn = e.target.closest('.vocab-play-btn');
    if (playBtn) {
      const text = playBtn.getAttribute('data-play');
      if (text) {
        const url = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(text)}&type=2`;
        if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
          chrome.runtime.sendMessage({ type: 'LOCAL_TTS_PLAY', url }, (res) => {
            if ((!res || !res.success) && window.speechSynthesis) {
              window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
            }
          });
        }
      }
      return;
    }

    const delBtn = e.target.closest('.vocab-del-btn');
    if (delBtn) {
      const targetWord = String(delBtn.getAttribute('data-del') || '').toLowerCase();
      if (!targetWord) return;
      const idx = localVocabItems.findIndex(it => String(it.word || '').toLowerCase() === targetWord);
      if (idx >= 0) {
        const removed = localVocabItems.splice(idx, 1)[0];
        const notionToken = notionTokenInput?.value.trim() || '';
        const notionDb = cleanDatabaseId(notionDbInput?.value || '');
        if (notionToken && notionDb && removed?.id && !String(removed.id).startsWith('local_') && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
          chrome.runtime.sendMessage({
            type: 'GM_XHR',
            details: {
              url: `https://api.notion.com/v1/pages/${removed.id}`,
              method: 'PATCH',
              headers: {
                'Authorization': `Bearer ${notionToken}`,
                'Notion-Version': '2022-06-28',
                'Content-Type': 'application/json'
              },
              data: JSON.stringify({ archived: true })
            }
          }).catch(() => {});
        }
        await saveStoragePatch({ lexipro_notion_data_v5: JSON.stringify(localVocabItems) });
        renderLocalVocabManager();
        showSaveFeedback('● 已移除生词');
      }
    }
  });

  vocabSearchInput?.addEventListener('input', renderLocalVocabManager);

  btnExportVocabCsv?.addEventListener('click', () => {
    if (!localVocabItems.length) {
      showSaveFeedback('生词本为空，暂无可导出项');
      return;
    }
    const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = ['Word,Meaning', ...localVocabItems.map(it => `${csvEscape(it.originalWord || it.word)},${csvEscape(it.exp || '')}`)];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `popup-translation-vocab-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showSaveFeedback(`● 已导出 ${localVocabItems.length} 个生词`);
  });

  function syncOnboardingBanner() {
    if (!onboardingAiBanner) return;
    const hasSfKey = Boolean(keyInput?.value.trim());
    const hasKimiToken = Boolean(kimiAccessInput?.value.trim() || kimiRefreshInput?.value.trim());
    onboardingAiBanner.style.display = (!hasSfKey && !hasKimiToken) ? 'flex' : 'none';
  }

  btnBannerGoAi?.addEventListener('click', () => {
    switchPanel('ai');
    const provider = normalizeLlmProvider(llmProviderSelect?.value);
    if (provider === 'kimi_free') {
      kimiRefreshInput?.focus();
    } else {
      keyInput?.focus();
    }
  });

  loadLocalVocabFromRaw(stored.lexipro_notion_data_v5);
  renderModernBgPicker();
  renderAnimalBgPicker();
  renderVocabHighlightColorPicker();
  fillForm(stored);
  renderLocalVocabManager();
  syncOnboardingBanner();
  updatePreview();

  function syncVocabHighlightColorUI() {
    const normalized = normalizeVocabHighlightColor(currentVocabHighlightColor);
    currentVocabHighlightColor = normalized;
    const presetMeta = VOCAB_HIGHLIGHT_PRESETS.find(p => p.id === normalized);
    if (vocabHighlightColorBadge) {
      vocabHighlightColorBadge.textContent = presetMeta ? presetMeta.label : normalized;
    }
    if (vocabHighlightColorPicker) {
      const pickerVal = normalized === 'theme' ? '#F59E0B' : normalized;
      if (vocabHighlightColorPicker.value.toUpperCase() !== pickerVal) {
        vocabHighlightColorPicker.value = pickerVal;
      }
    }
    if (vocabHighlightHexInput && document.activeElement !== vocabHighlightHexInput) {
      vocabHighlightHexInput.value = normalized === 'theme' ? '' : normalized;
    }
    if (vocabHighlightSwatches) {
      vocabHighlightSwatches.querySelectorAll('.hl-swatch-btn').forEach((btn) => {
        const active = btn.dataset.color === normalized;
        btn.classList.toggle('is-selected', active);
        btn.setAttribute('aria-checked', active ? 'true' : 'false');
      });
    }
  }

  function renderVocabHighlightColorPicker() {
    if (!vocabHighlightSwatches) return;
    vocabHighlightSwatches.innerHTML = '';
    VOCAB_HIGHLIGHT_PRESETS.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hl-swatch-btn${preset.id === 'theme' ? ' hl-swatch-theme' : ''}`;
      btn.dataset.color = preset.id;
      btn.title = preset.label;
      btn.setAttribute('aria-label', preset.label);
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', currentVocabHighlightColor === preset.id ? 'true' : 'false');
      if (preset.id === 'theme') {
        btn.textContent = preset.label;
      } else {
        btn.style.background = preset.id;
      }
      if (currentVocabHighlightColor === preset.id) {
        btn.classList.add('is-selected');
      }
      btn.addEventListener('click', async () => {
        currentVocabHighlightColor = normalizeVocabHighlightColor(preset.id);
        syncVocabHighlightColorUI();
        updatePreview();
        await saveStoragePatch({ lexipro_vocab_highlight_color: currentVocabHighlightColor });
        showSaveFeedback('● 已自动保存');
      });
      vocabHighlightSwatches.appendChild(btn);
    });
  }

  vocabHighlightColorPicker?.addEventListener('input', () => {
    currentVocabHighlightColor = normalizeVocabHighlightColor(vocabHighlightColorPicker.value);
    syncVocabHighlightColorUI();
    updatePreview();
  });

  vocabHighlightColorPicker?.addEventListener('change', async () => {
    currentVocabHighlightColor = normalizeVocabHighlightColor(vocabHighlightColorPicker.value);
    syncVocabHighlightColorUI();
    updatePreview();
    await saveStoragePatch({ lexipro_vocab_highlight_color: currentVocabHighlightColor });
    showSaveFeedback('● 已自动保存');
  });

  vocabHighlightHexInput?.addEventListener('input', async () => {
    const raw = vocabHighlightHexInput.value.trim();
    if (!raw) {
      currentVocabHighlightColor = 'theme';
      syncVocabHighlightColorUI();
      updatePreview();
      await saveStoragePatch({ lexipro_vocab_highlight_color: 'theme' });
      showSaveFeedback('● 已自动保存');
      return;
    }
    const clean = raw.startsWith('#') ? raw.slice(1) : raw;
    if (/^[0-9a-fA-F]{3}$/.test(clean) || /^[0-9a-fA-F]{6}$/.test(clean)) {
      currentVocabHighlightColor = normalizeVocabHighlightColor(raw);
      syncVocabHighlightColorUI();
      updatePreview();
      await saveStoragePatch({ lexipro_vocab_highlight_color: currentVocabHighlightColor });
      showSaveFeedback('● 已自动保存');
    }
  });

  vocabHighlightHexInput?.addEventListener('blur', () => {
    syncVocabHighlightColorUI();
  });

  btnResetHighlightColor?.addEventListener('click', async () => {
    currentVocabHighlightColor = 'theme';
    syncVocabHighlightColorUI();
    updatePreview();
    await saveStoragePatch({ lexipro_vocab_highlight_color: 'theme' });
    showSaveFeedback('● 已恢复默认高亮配色');
  });

  const EYE_OPEN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  function updateEngineBadges() {
    const provider = normalizeLlmProvider(llmProviderSelect ? llmProviderSelect.value : 'siliconflow');
    if (sfActiveBadge) {
      sfActiveBadge.style.display = provider === 'siliconflow' ? 'inline-flex' : 'none';
    }
    if (kimiActiveBadge) {
      kimiActiveBadge.style.display = provider === 'kimi_free' ? 'inline-flex' : 'none';
    }
  }

  llmProviderSelect?.addEventListener('change', async () => {
    updateEngineBadges();
    const val = normalizeLlmProvider(llmProviderSelect.value);
    await saveStoragePatch({ lexipro_llm_provider: val });
    showSaveFeedback('● 已自动保存');
  });

  function toggleEyeInput(inputEl, btnEl) {
    if (!inputEl || !btnEl) return;
    if (inputEl.type === 'password') {
      inputEl.type = 'text';
      btnEl.innerHTML = EYE_OFF_SVG;
    } else {
      inputEl.type = 'password';
      btnEl.innerHTML = EYE_OPEN_SVG;
    }
  }

  // 密码显示/隐藏切换
  btnToggleKey.addEventListener('click', () => {
    toggleEyeInput(keyInput, btnToggleKey);
  });

  btnToggleKimiRefresh?.addEventListener('click', () => {
    toggleEyeInput(kimiRefreshInput, btnToggleKimiRefresh);
  });

  btnToggleKimiAccess?.addEventListener('click', () => {
    toggleEyeInput(kimiAccessInput, btnToggleKimiAccess);
  });

  // 本地实时排版效果预览 (零网络消耗)
  function updatePreview() {
    if (!previewBox) return;
    const style = siteStyleSelect.value || 'replace';
    const skin = normalizeUiSkin(themeSelect ? themeSelect.value : 'modern');
    const isAnimal = skin === 'animal_island';
    const isAnimalDark = false;
    const isDark = isAnimal ? false : (resolveModernTheme(currentColorMode) === 'dark');

    const origColor = skin === 'mono' ? 'var(--pt-secondary)' : isAnimal
      ? (isAnimalDark ? '#b8a489' : '#9b8567')
      : (isDark ? '#9ca3af' : '#64748b');
    const transColor = skin === 'mono' ? 'var(--pt-text)' : isAnimal
      ? (isAnimalDark ? '#f3e7d3' : '#725d42')
      : (isDark ? '#f3f4f6' : '#0f172a');
    const accentColor = skin === 'mono' ? 'var(--pt-accent-ink)' : isAnimal
      ? (isAnimalDark ? '#5eead4' : '#0b8079')
      : (isDark ? '#818cf8' : '#4f46e5');
    const cardBg = skin === 'mono' ? 'var(--pt-card)' : isAnimal
      ? (isAnimalDark ? '#2b251e' : '#fff8e4')
      : (isDark ? 'rgba(28, 31, 38, 0.9)' : '#ffffff');
    const cardBorder = skin === 'mono' ? 'var(--pt-edge)' : isAnimal
      ? (isAnimalDark ? '#4a3f32' : '#d8c8ab')
      : (isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)');
    const leftAccent = skin === 'mono' ? 'var(--pt-accent)' : isAnimal
      ? '#19c8b9'
      : (isDark ? '#6366f1' : '#4f46e5');
    const pillBg = skin === 'mono' ? 'var(--pt-tint)' : isAnimal
      ? (isAnimalDark ? 'rgba(25, 200, 185, 0.16)' : '#e8faf5')
      : (isDark ? 'rgba(99, 102, 241, 0.16)' : '#f8fafc');
    const pillBorder = skin === 'mono' ? 'var(--pt-edge)' : isAnimal
      ? (isAnimalDark ? 'rgba(45, 212, 191, 0.38)' : '#82d5bb')
      : (isDark ? 'rgba(99, 102, 241, 0.35)' : '#e2e8f0');

    const items = [
      {
        orig: 'Revenue for the third quarter may rise by 5% amid robust data center demand.',
        trans: '得益于数据中心强劲的需求，第三季度营收可能增长 5%。'
      },
      {
        orig: 'I keep holding my shares because the chip supply cycle is clearly turning upward.',
        trans: '我继续持有股票，因为芯片供应周期显然正在向上反转。'
      }
    ];

    const dividerColor = skin === 'mono' ? 'var(--pt-line)' : (isDark ? 'rgba(255,255,255,0.08)' : '#E3E8F0');
    const dividerCss = isAnimal
      ? `padding-bottom: 12px; margin-bottom: 12px; border-bottom: 1.5px dashed ${isAnimalDark ? '#453b2f' : '#d8c8ab'};`
      : `padding-bottom: 12px; margin-bottom: 12px; border-bottom: 1px solid ${dividerColor};`;

    const customHlPalette = buildVocabHighlightPalette(currentVocabHighlightColor, isDark);
    const hlSampleStyle = customHlPalette
      ? `background: ${customHlPalette.bg}; color: ${customHlPalette.text}; box-shadow: ${customHlPalette.shadow};`
      : (skin === 'mono'
        ? 'background: var(--pt-tint); color: var(--pt-accent-ink); box-shadow: inset 0 -1px var(--pt-accent);'
        : isAnimal
          ? (isAnimalDark
            ? 'background: #3d3218; color: #fde047; box-shadow: inset 0 0 0 1px rgba(250, 204, 21, 0.5), inset 0 -2px 0 #ca8a04;'
            : 'background: #fff8d7; color: #725d42; box-shadow: inset 0 0 0 1px rgba(247, 205, 103, .92), inset 0 -2px 0 #d4b15a;')
          : (isDark
            ? 'background: linear-gradient(180deg, #3a3016, #2b2310); color: #fde047; box-shadow: inset 0 0 0 1px rgba(250, 204, 21, 0.5), inset 0 -2px 0 #ca8a04;'
            : 'background: linear-gradient(180deg, #fffdf0, #fef3c7); color: #78350f; box-shadow: inset 0 0 0 1px rgba(245, 158, 11, 0.55), inset 0 -2px 0 #d97706;'));
    const hlPreviewHtml = `
      <div class="preview-hl-bar">
        <span class="preview-hl-label">生词高亮预览：</span>
        <span class="preview-vocab-hl" style="${hlSampleStyle}">robust</span>
        <span class="preview-vocab-hl" style="${hlSampleStyle}">demand</span>
      </div>
    `;

    if (style === 'replace') {
      previewBox.innerHTML = items.map((it, idx) => `
        <div style="${idx < items.length - 1 ? dividerCss : ''} font-size: 13.5px; line-height: 1.65; color: ${transColor};">
          <span>${it.trans}</span>
          <span style="display: inline-flex; align-items: center; gap: 3px; margin-left: 6px; padding: 1px 7px; font-size: 11px; border-radius: 999px; border: 1px solid ${pillBorder}; background: ${pillBg}; color: ${accentColor}; font-weight: 600; cursor: pointer;">⇄ 原文</span>
        </div>
      `).join('') + hlPreviewHtml;
    } else if (style === 'underline') {
      previewBox.innerHTML = items.map((it, idx) => `
        <div style="${idx < items.length - 1 ? dividerCss : ''} font-size: 13.5px; line-height: 1.55;">
          <div style="color: ${origColor};">${it.orig}</div>
          <div style="border-left: 2.5px solid ${leftAccent}; border-bottom: 1px dashed ${leftAccent}; color: ${transColor}; padding: 1px 0 2px 9px; margin-top: 6px;">${it.trans}</div>
        </div>
      `).join('') + hlPreviewHtml;
    } else if (style === 'card') {
      previewBox.innerHTML = items.map((it, idx) => `
        <div style="${idx < items.length - 1 ? dividerCss : ''} font-size: 13.5px;">
          <div style="color: ${origColor}; margin-bottom: 5px;">${it.orig}</div>
          <div style="background: ${cardBg}; border: 1px solid ${cardBorder}; border-left: 3.5px solid ${leftAccent}; border-radius: ${isAnimal ? '12px' : '8px'}; padding: 7px 11px; color: ${transColor};">
            <span style="font-size: 10.5px; font-weight: bold; color: ${accentColor}; margin-right: 6px;">[译文]</span>${it.trans}
          </div>
        </div>
      `).join('') + hlPreviewHtml;
    }
  }

  // 下拉框与开关即时自动保存（消除保存割裂感）
  siteStyleSelect.addEventListener('change', async () => {
    updatePreview();
    await saveStoragePatch({ lexipro_site_translation_style: siteStyleSelect.value });
    showSaveFeedback('● 已自动保存');
  });

  selectionTriggerSelect?.addEventListener('change', async () => {
    const mode = normalizeSelectionTriggerMode(selectionTriggerSelect.value);
    await saveStoragePatch({ lexipro_selection_trigger_mode: mode });
    showSaveFeedback('● 已自动保存');
  });

  chineseSelectionSelect?.addEventListener('change', async () => {
    const mode = normalizeChineseSelectionMode(chineseSelectionSelect.value);
    await saveStoragePatch({ lexipro_chinese_selection_mode: mode });
    showSaveFeedback('● 已自动保存');
  });

  modelSelect?.addEventListener('change', async () => {
    await saveStoragePatch({ lexipro_sf_model: modelSelect.value });
    showSaveFeedback('● 已自动保存');
  });

  thinkingCheck?.addEventListener('change', async () => {
    await saveStoragePatch({
      lexipro_disable_thinking: thinkingCheck.checked,
      lexipro_kimi_thinking: !thinkingCheck.checked
    });
    showSaveFeedback('● 已自动保存');
  });

  autoPronounceCheck?.addEventListener('change', async () => {
    await saveStoragePatch({ lexipro_auto_pronounce: Boolean(autoPronounceCheck.checked) });
    showSaveFeedback('● 已自动保存');
  });

  kokoroVoiceSelect?.addEventListener('change', async () => {
    await saveStoragePatch({ lexipro_kokoro_voice: kokoroVoiceSelect.value });
    showSaveFeedback('● 已自动保存');
  });

  // 文本输入框变更时显示未保存提示
  [keyInput, kimiRefreshInput, kimiAccessInput, notionTokenInput, notionDbInput, localServiceUrlInput, excludedSitesInput, autoTranslateSitesInput, immersionSitesInput]
    .filter(Boolean)
    .forEach((el) => {
      el.addEventListener('input', () => {
        showSaveFeedback('○ 有未保存的文本更改，请点击右上角保存', true);
      });
    });

  themeSelect.addEventListener('change', async () => {
    const chosenSkin = normalizeUiSkin(themeSelect.value);
    themeSelect.value = chosenSkin;
    applySkinToDocument();
    updatePreview();
    await saveStoragePatch({ lexipro_ui_theme: chosenSkin });
    showSaveFeedback('● 已自动保存');
  });

  modernColorButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      currentColorMode = normalizeColorMode(btn.dataset.mode);
      applySkinToDocument();
      updatePreview();
      await saveStoragePatch({ lexipro_modern_color_mode: currentColorMode });
      showSaveFeedback('● 已自动保存');
    });
  });

  animalColorButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      currentAnimalColorMode = normalizeAnimalColorMode(btn.dataset.animalMode);
      applySkinToDocument();
      updatePreview();
      await saveStoragePatch({ lexipro_animal_color_mode: currentAnimalColorMode });
      showSaveFeedback('● 已自动保存');
    });
  });

  colorMediaQuery?.addEventListener?.('change', () => {
    const skin = normalizeUiSkin(themeSelect?.value);
    if (skin !== 'animal_island' && currentColorMode === 'auto') {
      applySkinToDocument();
      updatePreview();
    } else if (skin === 'animal_island') {
      currentAnimalBgDarkOverride = false;
      saveStoragePatch({ lexipro_animal_bg_dark_override: false });
      applySkinToDocument();
      updatePreview();
    }
  });

  if (hasChromeStorage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      let skinDirty = false;
      if (changes.lexipro_ui_theme) {
        const nextSkin = normalizeUiSkin(changes.lexipro_ui_theme.newValue);
        if (themeSelect && themeSelect.value !== nextSkin) {
          themeSelect.value = nextSkin;
          skinDirty = true;
        }
      }
      if (changes.lexipro_modern_color_mode) {
        currentColorMode = normalizeColorMode(changes.lexipro_modern_color_mode.newValue);
        skinDirty = true;
      }
      if (changes.lexipro_modern_background) {
        currentModernBg = normalizeModernBg(changes.lexipro_modern_background.newValue);
        skinDirty = true;
      }
      if (changes.lexipro_animal_color_mode) {
        currentAnimalColorMode = normalizeAnimalColorMode(changes.lexipro_animal_color_mode.newValue);
        skinDirty = true;
      }
      if (changes.lexipro_animal_background) {
        currentAnimalBg = normalizeAnimalBg(changes.lexipro_animal_background.newValue);
        skinDirty = true;
      }
      if (changes.lexipro_animal_bg_dark_override) {
        currentAnimalBgDarkOverride = Boolean(changes.lexipro_animal_bg_dark_override.newValue);
        skinDirty = true;
      }
      if (changes.lexipro_vocab_highlight_color) {
        currentVocabHighlightColor = normalizeVocabHighlightColor(changes.lexipro_vocab_highlight_color.newValue);
        syncVocabHighlightColorUI();
        skinDirty = true;
      }
      if (skinDirty) {
        applySkinToDocument();
        updatePreview();
      }
      if (changes.lexipro_notion_data_v5) {
        loadLocalVocabFromRaw(changes.lexipro_notion_data_v5.newValue);
        renderLocalVocabManager();
      }
      if (changes.lexipro_selection_trigger_mode && selectionTriggerSelect) {
        selectionTriggerSelect.value = normalizeSelectionTriggerMode(changes.lexipro_selection_trigger_mode.newValue);
      }
      if (changes.lexipro_chinese_selection_mode && chineseSelectionSelect) {
        chineseSelectionSelect.value = normalizeChineseSelectionMode(changes.lexipro_chinese_selection_mode.newValue);
      }
      if (changes.lexipro_llm_provider && llmProviderSelect) {
        llmProviderSelect.value = normalizeLlmProvider(changes.lexipro_llm_provider.newValue);
        updateEngineBadges();
      }
      if (changes.lexipro_sf_model && modelSelect && changes.lexipro_sf_model.newValue) {
        modelSelect.value = changes.lexipro_sf_model.newValue;
      }
      if (changes.lexipro_disable_thinking && thinkingCheck) {
        thinkingCheck.checked = changes.lexipro_disable_thinking.newValue !== false;
      }
      if (changes.lexipro_auto_pronounce && autoPronounceCheck) {
        autoPronounceCheck.checked = Boolean(changes.lexipro_auto_pronounce.newValue);
      }
      if (changes.lexipro_sf_api_key && keyInput && document.activeElement !== keyInput) {
        keyInput.value = changes.lexipro_sf_api_key.newValue || '';
        syncOnboardingBanner();
      }
      if (changes.lexipro_kimi_refresh_token && kimiRefreshInput && document.activeElement !== kimiRefreshInput) {
        kimiRefreshInput.value = changes.lexipro_kimi_refresh_token.newValue || '';
        syncOnboardingBanner();
      }
      if (changes.lexipro_kimi_access_token && kimiAccessInput && document.activeElement !== kimiAccessInput) {
        kimiAccessInput.value = changes.lexipro_kimi_access_token.newValue || '';
        syncOnboardingBanner();
      }
      if (changes.lexipro_notion_token && notionTokenInput && document.activeElement !== notionTokenInput) {
        notionTokenInput.value = changes.lexipro_notion_token.newValue || '';
      }
      if (changes.lexipro_notion_database_id && notionDbInput && document.activeElement !== notionDbInput) {
        notionDbInput.value = changes.lexipro_notion_database_id.newValue || '';
      }
    });
  }

  // 语音引擎与伴侣服务状态联动
  function updateTtsUI() {
    if (!ttsEngineSelect) return;
    if (ttsEngineSelect.value === 'kokoro') {
      ttsEngineSelect.value = 'local_service';
    }
    const isKokoro = ttsEngineSelect.value === 'kokoro';
    const isLocalService = ttsEngineSelect.value === 'local_service';
    const isEdge = ttsEngineSelect.value === 'edge';

    if (kokoroOptionsGroup) kokoroOptionsGroup.style.display = isKokoro ? 'block' : 'none';
    if (localServiceGroup) localServiceGroup.style.display = isLocalService ? 'block' : 'none';
    if (edgeTtsGroup) edgeTtsGroup.style.display = isEdge ? 'block' : 'none';

    if (isKokoro) {
      queryKokoroStatus();
    } else if (isLocalService) {
      checkLocalServiceStatus(false);
    }
  }

  // 探测本地原生 Sherpa-ONNX 伴侣服务运行状态
  async function checkLocalServiceStatus(isManual = false) {
    if (!localServiceStatusBadge) return;
    const baseUrl = (localServiceUrlInput?.value || 'http://127.0.0.1:18080').trim().replace(/\/+$/, '');
    localServiceStatusBadge.innerText = '○ 检测中...';
    localServiceStatusBadge.style.background = '#EEF2FF';
    localServiceStatusBadge.style.color = '#4F46E5';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);

    try {
      const res = await fetch(`${baseUrl}/health`, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const hasKokoro = data.features?.kokoro?.ready;
        const hasMelo = data.features?.melo?.ready;
        let featText = '服务在线';
        if (hasKokoro && hasMelo) featText = '双引擎在线';
        else if (hasKokoro) featText = 'Kokoro 在线';
        else if (hasMelo) featText = 'MeloTTS 在线';

        localServiceStatusBadge.innerText = `● ${featText}`;
        localServiceStatusBadge.style.background = '#E6F7EE';
        localServiceStatusBadge.style.color = '#0F7652';
        return true;
      } else {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch (e) {
      clearTimeout(timer);
      localServiceStatusBadge.innerText = '○ 未启动服务';
      localServiceStatusBadge.style.background = '#FEF2F2';
      localServiceStatusBadge.style.color = '#DC2626';
      if (isManual) {
        alert('未检测到本地原生发音服务。\n\n请双击项目根目录的「本地语音服务.exe」启动。');
      }
      return false;
    }
  }

  btnCheckLocalService?.addEventListener('click', () => {
    checkLocalServiceStatus(true);
  });

  btnTestLocalService?.addEventListener('click', async () => {
    const baseUrl = (localServiceUrlInput?.value || 'http://127.0.0.1:18080').trim().replace(/\/+$/, '');
    const voice = kokoroVoiceSelect?.value || 'af_heart';
    const testUrl = `${baseUrl}/tts?text=${encodeURIComponent('Welcome! Experience native neural speech with Kokoro.')}&voice=${encodeURIComponent(voice)}&speed=1.0`;

    try {
      const audio = new Audio(testUrl);
      await audio.play();
    } catch (e) {
      checkLocalServiceStatus(true);
    }
  });

  btnTestLocalMelo?.addEventListener('click', async () => {
    const baseUrl = (localServiceUrlInput?.value || 'http://127.0.0.1:18080').trim().replace(/\/+$/, '');
    const testUrl = `${baseUrl}/tts?text=${encodeURIComponent('你好，欢迎使用本地原生语音服务，这是MeloTTS中文发音。')}&speed=1.0`;

    try {
      const audio = new Audio(testUrl);
      await audio.play();
    } catch (e) {
      checkLocalServiceStatus(true);
    }
  });

  function queryKokoroStatus() {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return;
    chrome.runtime.sendMessage({ type: 'KOKORO_TTS_GET_STATUS' })
      .then(res => {
        if (res && res.success && kokoroStatusBadge) {
          if (res.state === 'ready') {
            kokoroStatusBadge.innerText = '✅ 离线模型已就绪';
            kokoroStatusBadge.style.background = '#ECFDF5';
            kokoroStatusBadge.style.color = '#059669';
          } else if (res.state === 'loading') {
            kokoroStatusBadge.innerText = `⏳ 正在下载模型 (${res.progress || 0}%)...`;
            kokoroStatusBadge.style.background = '#EFF6FF';
            kokoroStatusBadge.style.color = '#2563EB';
          } else if (res.state === 'error') {
            kokoroStatusBadge.innerText = '⚠️ 加载失败，点击重试';
            kokoroStatusBadge.style.background = '#FEF2F2';
            kokoroStatusBadge.style.color = '#DC2626';
          } else {
            kokoroStatusBadge.innerText = '未下载 (首次使用自动下载 ~80MB)';
            kokoroStatusBadge.style.background = '#F1F5F9';
            kokoroStatusBadge.style.color = '#64748B';
          }
        }
      })
      .catch(() => {});
  }

  btnTestEdgeEn?.addEventListener('click', async () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        const res = await chrome.runtime.sendMessage({
          type: 'EDGE_TTS_PLAY',
          text: 'Hello, welcome to unified Microsoft neural speech.',
          langHint: 'en'
        });
        if (!res || !res.success) {
          showSaveFeedback('微软语音暂时不可用，请检查网络连接');
        }
      } catch (e) {}
    }
  });

  btnTestEdgeJa?.addEventListener('click', async () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        const res = await chrome.runtime.sendMessage({
          type: 'EDGE_TTS_PLAY',
          text: 'おはようございます、今日も日本語の勉強を頑張りましょう。',
          langHint: 'ja'
        });
        if (!res || !res.success) {
          showSaveFeedback('微软日语语音暂时不可用，请检查网络连接');
        }
      } catch (e) {}
    }
  });

  ttsEngineSelect?.addEventListener('change', async () => {
    updateTtsUI();
    const eng = (ttsEngineSelect && ttsEngineSelect.value !== 'kokoro') ? ttsEngineSelect.value : 'edge';
    await saveStoragePatch({ lexipro_tts_engine: eng, lexipro_tts_migrated_edge_v1: true });
    showSaveFeedback('● 已自动保存');
  });

  // 监听来自 Offscreen 的下载进度更新
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.type === 'KOKORO_STATUS_UPDATE' && kokoroStatusBadge) {
        if (msg.state === 'ready') {
          kokoroStatusBadge.innerText = '✅ 离线模型已就绪';
          kokoroStatusBadge.style.background = '#ECFDF5';
          kokoroStatusBadge.style.color = '#059669';
          if (kokoroMsg) kokoroMsg.innerText = '离线语音包已准备就绪！';
        } else if (msg.state === 'loading') {
          kokoroStatusBadge.innerText = `⏳ 正在下载模型 (${msg.progress || 0}%)...`;
          kokoroStatusBadge.style.background = '#EFF6FF';
          kokoroStatusBadge.style.color = '#2563EB';
          if (kokoroMsg) kokoroMsg.innerText = `下载进度: ${msg.progress || 0}%`;
        } else if (msg.state === 'error') {
          kokoroStatusBadge.innerText = '⚠️ 模型下载失败';
          kokoroStatusBadge.style.background = '#FEF2F2';
          kokoroStatusBadge.style.color = '#DC2626';
          if (kokoroMsg) kokoroMsg.innerText = msg.error || '下载失败，请检查网络';
        }
      }
    });
  }

  // 预热/预下载按钮
  btnPreloadKokoro?.addEventListener('click', async () => {
    if (kokoroMsg) kokoroMsg.innerText = '正在启动后台下载，请稍候...';
    try {
      const res = await chrome.runtime.sendMessage({ type: 'KOKORO_TTS_PRELOAD' });
      if (res && res.success) {
        if (kokoroMsg) kokoroMsg.innerText = '✅ Kokoro 离线模型已成功预热！';
      } else {
        if (kokoroMsg) kokoroMsg.innerText = '❌ 预热失败: ' + (res?.error || '未知错误');
      }
    } catch (e) {
      if (kokoroMsg) kokoroMsg.innerText = '❌ 预热失败: ' + e.message;
    }
  });

  // 试听发音
  btnTestKokoro?.addEventListener('click', async () => {
    const voice = kokoroVoiceSelect?.value || 'af_heart';
    if (kokoroMsg) kokoroMsg.innerText = '正在合成试听语音...';
    try {
      const res = await chrome.runtime.sendMessage({
        type: 'KOKORO_TTS_PLAY',
        text: 'Welcome! Experience natural neural speech with Kokoro.',
        voice: voice
      });
      if (res && res.success) {
        if (kokoroMsg) kokoroMsg.innerText = '正在播放试听发音...';
      } else {
        if (kokoroMsg) kokoroMsg.innerText = '❌ 发音失败: ' + (res?.error || '未知错误');
      }
    } catch (e) {
      if (kokoroMsg) kokoroMsg.innerText = '❌ 发音失败: ' + e.message;
    }
  });

  // 测试 API 连通性
  btnTestSf.addEventListener('click', async () => {
    const sfApiKey = keyInput.value.trim();
    if (!sfApiKey) {
      testSfResult.innerText = '○ 请先填写 SiliconFlow API Key';
      testSfResult.className = 'test-result text-error';
      return;
    }

    testSfResult.innerText = '正在测试连接...';
    testSfResult.className = 'test-result';

    const testBody = {
      model: modelSelect.value,
      messages: [
        { role: 'system', content: 'You are a professional translator. Return only the translated text.' },
        { role: 'user', content: 'Translate to Chinese: The system is ready.' }
      ],
      temperature: 0.1
    };

    if (thinkingCheck.checked) {
      testBody.enable_thinking = false;
      testBody.thinking = { type: 'disabled' };
    }

    try {
      const res = await chrome.runtime.sendMessage({
        type: 'GM_XHR',
        details: {
          url: 'https://api.siliconflow.cn/v1/chat/completions',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${sfApiKey}`
          },
          data: JSON.stringify(testBody)
        }
      });

      if (res && res.success && res.response?.status >= 200 && res.response?.status < 300) {
        const json = JSON.parse(res.response.responseText);
        const trans = json.choices?.[0]?.message?.content || '';
        await saveStoragePatch({ lexipro_sf_api_key: sfApiKey });
        syncOnboardingBanner();
        testSfResult.innerText = `● 连接成功并已保存 Key！响应: "${trans.trim()}"`;
        testSfResult.className = 'test-result text-success';
      } else {
        throw new Error(res?.response?.responseText || res?.error || '请求失败');
      }
    } catch (err) {
      testSfResult.innerText = `○ 连接失败: ${err.message || err}`;
      testSfResult.className = 'test-result text-error';
    }
  });

  function createKimiTestHeaders(token) {
    const trafficId = Array.from({ length: 20 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'Origin': 'https://kimi.moonshot.cn',
      'Referer': 'https://kimi.moonshot.cn/',
      'X-Traffic-Id': trafficId
    };
  }

  async function refreshKimiTestToken(refreshToken) {
    const res = await chrome.runtime.sendMessage({
      type: 'GM_XHR',
      details: {
        url: 'https://kimi.moonshot.cn/api/auth/token/refresh',
        method: 'GET',
        headers: createKimiTestHeaders(refreshToken),
        timeout: 20000
      }
    });

    if (res && res.success && res.response?.status === 200) {
      const data = JSON.parse(res.response.responseText || '{}');
      if (data.access_token) {
        return {
          accessToken: data.access_token,
          refreshToken: data.refresh_token || refreshToken
        };
      }
    }

    const status = res?.response?.status;
    let detail = '';
    try {
      const errJson = JSON.parse(res?.response?.responseText || '{}');
      detail = errJson.message || errJson.msg || '';
    } catch (e) {}
    throw new Error(`Refresh Token 刷新失败 (HTTP ${status || 'Error'})${detail ? `：${detail}` : ''}`);
  }

  async function createKimiTestChat(accessToken) {
    const res = await chrome.runtime.sendMessage({
      type: 'GM_XHR',
      details: {
        url: 'https://kimi.moonshot.cn/api/chat',
        method: 'POST',
        headers: createKimiTestHeaders(accessToken),
        data: JSON.stringify({
          name: 'Popup Translation Test',
          is_example: false
        }),
        timeout: 20000
      }
    });

    if (res && res.success && res.response?.status === 200) {
      const data = JSON.parse(res.response.responseText || '{}');
      if (data.id) {
        return { ok: true, chatId: data.id };
      }
    }

    const status = res?.response?.status;
    let detail = '';
    try {
      const errJson = JSON.parse(res?.response?.responseText || '{}');
      detail = errJson.message || errJson.msg || errJson.error_msg || '';
    } catch (e) {}
    return {
      ok: false,
      status,
      error: res?.error || `HTTP ${status || 'Error'}${detail ? `：${detail}` : ''}`
    };
  }

  // 测试 Kimi 网页版 Token 连通性
  btnTestKimi?.addEventListener('click', async () => {
    if (!testKimiResult) return;
    let refreshToken = kimiRefreshInput ? kimiRefreshInput.value.trim() : '';
    let accessToken = kimiAccessInput ? kimiAccessInput.value.trim() : '';

    if (!accessToken && !refreshToken) {
      testKimiResult.innerText = '○ 请先填写 Kimi Access Token 或 Refresh Token';
      testKimiResult.className = 'test-result text-error';
      return;
    }

    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
      testKimiResult.innerText = '○ 请在 Chrome 扩展环境下测试连通性';
      testKimiResult.className = 'test-result text-error';
      return;
    }

    testKimiResult.innerText = '正在验证 Kimi Token 连通性...';
    testKimiResult.className = 'test-result';

    let refreshed = false;
    try {
      if (!accessToken && refreshToken) {
        const nextTokens = await refreshKimiTestToken(refreshToken);
        accessToken = nextTokens.accessToken;
        refreshToken = nextTokens.refreshToken;
        refreshed = true;
      }

      let chatRes = await createKimiTestChat(accessToken);
      if (!chatRes.ok && chatRes.status === 401 && refreshToken) {
        const nextTokens = await refreshKimiTestToken(refreshToken);
        accessToken = nextTokens.accessToken;
        refreshToken = nextTokens.refreshToken;
        refreshed = true;
        chatRes = await createKimiTestChat(accessToken);
      }

      if (!chatRes.ok) {
        throw new Error(chatRes.error || 'Kimi 会话创建失败');
      }

      if (kimiAccessInput) kimiAccessInput.value = accessToken;
      if (kimiRefreshInput) kimiRefreshInput.value = refreshToken;
      await saveStoragePatch({
        lexipro_kimi_access_token: accessToken,
        lexipro_kimi_refresh_token: refreshToken
      });
      syncOnboardingBanner();

      testKimiResult.innerText = refreshed
        ? '● 连接成功！已自动刷新并保存最新 Token'
        : '● 连接成功！Kimi Token 状态有效并已保存';
      testKimiResult.className = 'test-result text-success';
    } catch (err) {
      testKimiResult.innerText = `○ 连接失败: ${err.message || err}`;
      testKimiResult.className = 'test-result text-error';
    }
  });

  // Notion Token 密码显示/隐藏切换
  btnToggleNotionToken?.addEventListener('click', () => {
    if (notionTokenInput.type === 'password') {
      notionTokenInput.type = 'text';
      btnToggleNotionToken.innerHTML = EYE_OFF_SVG;
    } else {
      notionTokenInput.type = 'password';
      btnToggleNotionToken.innerHTML = EYE_OPEN_SVG;
    }
  });

  // 测试 Notion 知识库 API 连通性
  btnTestNotion?.addEventListener('click', async () => {
    const rawToken = notionTokenInput.value.trim();
    const rawDb = cleanDatabaseId(notionDbInput.value);
    notionDbInput.value = rawDb;

    if (!rawToken || !rawDb) {
      testNotionResult.innerText = '○ 请先填写完整的 Notion Token 与 Database ID';
      testNotionResult.className = 'test-result text-error';
      return;
    }

    testNotionResult.innerText = '正在测试连接 Notion API...';
    testNotionResult.className = 'test-result';

    try {
      const res = await chrome.runtime.sendMessage({
        type: 'GM_XHR',
        details: {
          url: `https://api.notion.com/v1/databases/${rawDb}`,
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${rawToken}`,
            'Notion-Version': '2022-06-28',
            'Content-Type': 'application/json'
          }
        }
      });

      if (res && res.success && res.response?.status >= 200 && res.response?.status < 300) {
        let dbTitle = '未命名数据库';
        try {
          const json = JSON.parse(res.response.responseText);
          const titleArr = json.title || [];
          dbTitle = titleArr.map(t => t.plain_text).join('') || '未命名生词库';
        } catch (e) {}
        testNotionResult.innerText = `● 连接成功！已连通知识库: 「${dbTitle}」`;
        testNotionResult.className = 'test-result text-success';
      } else {
        const status = res?.response?.status;
        let errMsg = `连接失败 (HTTP ${status || 'Error'})`;
        if (status === 401) {
          errMsg = 'Token 无效或已失效 (HTTP 401 Unauthorized)';
        } else if (status === 404) {
          errMsg = '未找到该数据库 (HTTP 404)。请确保在 Notion 页面右上角将此数据库 Connect/Share 给了您创建的 Integration！';
        }
        throw new Error(errMsg);
      }
    } catch (err) {
      testNotionResult.innerText = `○ ${err.message || err}`;
      testNotionResult.className = 'test-result text-error';
    }
  });

  // 保存配置（遵循蓝图 P1-13：真实保存，清空即清空，不暗中回填内置 Key）
  btnSave.addEventListener('click', async () => {
    const cleanedDbId = cleanDatabaseId(notionDbInput.value);
    notionDbInput.value = cleanedDbId;

    const excludedSites = parseExcludedSites(excludedSitesInput ? excludedSitesInput.value : '');
    if (excludedSitesInput) {
      excludedSitesInput.value = excludedSites.join('\n');
    }

    const autoTranslateSites = parseExcludedSites(autoTranslateSitesInput ? autoTranslateSitesInput.value : '');
    if (autoTranslateSitesInput) {
      autoTranslateSitesInput.value = autoTranslateSites.join('\n');
    }

    // 自动将进站自动翻译域名合并进沉浸式站点名单，防止因未开启沉浸式导致自动翻译不生效
    const rawImmersionSites = parseExcludedSites(immersionSitesInput ? immersionSitesInput.value : '');
    const mergedImmersionSites = [...rawImmersionSites];
    for (const host of autoTranslateSites) {
      if (host && host !== 'reddit.com' && host !== 'reuters.com' && !mergedImmersionSites.includes(host)) {
        mergedImmersionSites.push(host);
      }
    }
    if (immersionSitesInput) {
      immersionSitesInput.value = mergedImmersionSites.join('\n');
    }

    const toSave = {
      lexipro_ui_theme: normalizeUiSkin(themeSelect ? themeSelect.value : 'modern'),
      lexipro_modern_color_mode: currentColorMode,
      lexipro_modern_background: currentModernBg,
      lexipro_animal_color_mode: 'light',
      lexipro_animal_background: currentAnimalBg,
      lexipro_animal_bg_dark_override: currentAnimalBgDarkOverride,
      lexipro_vocab_highlight_color: normalizeVocabHighlightColor(currentVocabHighlightColor),
      lexipro_selection_trigger_mode: normalizeSelectionTriggerMode(selectionTriggerSelect?.value),
      lexipro_chinese_selection_mode: normalizeChineseSelectionMode(chineseSelectionSelect?.value),
      lexipro_llm_provider: normalizeLlmProvider(llmProviderSelect ? llmProviderSelect.value : 'siliconflow'),
      lexipro_sf_model: modelSelect.value,
      lexipro_sf_api_key: keyInput.value.trim(),
      lexipro_kimi_refresh_token: kimiRefreshInput ? kimiRefreshInput.value.trim() : '',
      lexipro_kimi_access_token: kimiAccessInput ? kimiAccessInput.value.trim() : '',
      lexipro_disable_thinking: thinkingCheck.checked,
      lexipro_kimi_thinking: !thinkingCheck.checked,
      lexipro_auto_pronounce: autoPronounceCheck ? autoPronounceCheck.checked : false,
      lexipro_excluded_sites: excludedSites,
      lexipro_auto_translate_sites: autoTranslateSites,
      lexipro_immersion_sites: mergedImmersionSites,
      lexipro_notion_token: notionTokenInput.value.trim(),
      lexipro_notion_database_id: cleanedDbId,
      lexipro_site_translation_style: siteStyleSelect.value,
      lexipro_site_auto_translate: false,
      lexipro_tts_engine: (ttsEngineSelect && ttsEngineSelect.value !== 'kokoro') ? ttsEngineSelect.value : 'edge',
      lexipro_tts_migrated_edge_v1: true,
      lexipro_kokoro_voice: kokoroVoiceSelect ? kokoroVoiceSelect.value : 'af_heart',
      lexipro_local_tts_url: (localServiceUrlInput?.value || 'http://127.0.0.1:18080').trim()
    };

    await saveStoragePatch(toSave);
    applySkinToDocument();
    syncOnboardingBanner();
    updatePreview();
    showSaveFeedback('● 已保存全部设置', false);
  });

  // 恢复出厂默认配置
  btnReset.addEventListener('click', async () => {
    if (confirm('确定要恢复出厂默认设置吗？')) {
      const keepVocab = JSON.stringify(localVocabItems);
      const resetPayload = { ...DEFAULT_CONFIG, lexipro_notion_data_v5: keepVocab };
      await saveStoragePatch(resetPayload);
      fillForm(resetPayload);
      syncOnboardingBanner();
      updatePreview();
      showSaveFeedback('已恢复出厂默认设置', false);
    }
  });

  function fillForm(cfg) {
    if (themeSelect) themeSelect.value = normalizeUiSkin(cfg.lexipro_ui_theme);
    currentColorMode = normalizeColorMode(cfg.lexipro_modern_color_mode);
    currentModernBg = normalizeModernBg(cfg.lexipro_modern_background);
    currentAnimalColorMode = 'light';
    currentAnimalBg = normalizeAnimalBg(cfg.lexipro_animal_background);
    currentAnimalBgDarkOverride = Boolean(cfg.lexipro_animal_bg_dark_override);
    currentVocabHighlightColor = normalizeVocabHighlightColor(cfg.lexipro_vocab_highlight_color);
    syncVocabHighlightColorUI();
    if (selectionTriggerSelect) selectionTriggerSelect.value = normalizeSelectionTriggerMode(cfg.lexipro_selection_trigger_mode);
    if (chineseSelectionSelect) chineseSelectionSelect.value = normalizeChineseSelectionMode(cfg.lexipro_chinese_selection_mode);
    if (llmProviderSelect) llmProviderSelect.value = normalizeLlmProvider(cfg.lexipro_llm_provider);
    modelSelect.value = cfg.lexipro_sf_model || DEFAULT_CONFIG.lexipro_sf_model;
    keyInput.value = cfg.lexipro_sf_api_key || '';
    if (kimiRefreshInput) kimiRefreshInput.value = cfg.lexipro_kimi_refresh_token || '';
    if (kimiAccessInput) kimiAccessInput.value = cfg.lexipro_kimi_access_token || '';
    thinkingCheck.checked = cfg.lexipro_disable_thinking !== false;
    updateEngineBadges();
    if (autoPronounceCheck) autoPronounceCheck.checked = Boolean(cfg.lexipro_auto_pronounce);
    if (excludedSitesInput) {
      const list = Array.isArray(cfg.lexipro_excluded_sites) ? cfg.lexipro_excluded_sites : [];
      excludedSitesInput.value = list.join('\n');
    }
    if (autoTranslateSitesInput) {
      const autoList = Array.isArray(cfg.lexipro_auto_translate_sites) ? cfg.lexipro_auto_translate_sites : [];
      autoTranslateSitesInput.value = autoList.join('\n');
    }
    if (immersionSitesInput) {
      const immList = Array.isArray(cfg.lexipro_immersion_sites) ? cfg.lexipro_immersion_sites : [];
      immersionSitesInput.value = immList.join('\n');
    }
    notionTokenInput.value = cfg.lexipro_notion_token || '';
    notionDbInput.value = cfg.lexipro_notion_database_id || '';
    siteStyleSelect.value = cfg.lexipro_site_translation_style || 'replace';
    let savedEngine = cfg.lexipro_tts_engine || 'edge';
    if (savedEngine === 'kokoro') savedEngine = 'local_service';
    if (ttsEngineSelect) ttsEngineSelect.value = savedEngine;
    if (kokoroVoiceSelect) kokoroVoiceSelect.value = cfg.lexipro_kokoro_voice || 'af_heart';
    if (localServiceUrlInput) localServiceUrlInput.value = cfg.lexipro_local_tts_url || 'http://127.0.0.1:18080';
    applySkinToDocument();
    updateTtsUI();
  }
});
