/**
 * Popup Translation - Popup Script
 * 按网站独立控制沉浸式翻译与自动翻译，内置快捷查词与生词收藏闭环
 */

document.addEventListener('DOMContentLoaded', async () => {
  const envBadge = document.getElementById('env-badge');
  const siteHostname = document.getElementById('site-hostname');
  const siteCard = document.getElementById('site-card');
  const connStatusMsg = document.getElementById('conn-status-msg');
  const specialBox = document.getElementById('special-action-box');
  const generalImmersionBox = document.getElementById('general-immersion-box');
  const btnEnableImmersion = document.getElementById('btn-enable-immersion');
  const btnDisableImmersion = document.getElementById('btn-disable-immersion');
  const btnSiteTranslate = document.getElementById('btn-site-translate');
  const btnSiteTranslateText = document.getElementById('btn-site-translate-text');
  const btnOpenOptions = document.getElementById('btn-open-options');
  const quickThemeSelect = document.getElementById('quick-theme-select');
  const quickColorModeRow = document.getElementById('quick-color-mode-row');
  const quickColorModeSelect = document.getElementById('quick-color-mode-select');
  const quickAnimalColorRow = document.getElementById('quick-animal-color-row');
  const quickAnimalColorSelect = document.getElementById('quick-animal-color-select');
  const quickHighlightColorBadge = document.getElementById('quick-highlight-color-badge');
  const quickHighlightColorSwatches = document.getElementById('quick-highlight-color-swatches');
  const quickHighlightColorPicker = document.getElementById('quick-highlight-color-picker');
  const quickStyleSelect = document.getElementById('quick-style-select');
  const quickAutoCheck = document.getElementById('quick-auto-check');
  const quickExcludeCheck = document.getElementById('quick-exclude-check');

  // AI 智能翻译工作台入口引用
  const btnOpenTranslator = document.getElementById('btn-open-translator');

  // 域名匹配判断
  function matchesPattern(host, pat) {
    if (!host || !pat) return false;
    let cleanPat = String(pat).toLowerCase().trim();
    cleanPat = cleanPat.replace(/^[a-zA-Z]+:\/\//, '').split('/')[0].split(':')[0].trim();
    if (!cleanPat) return false;
    if (cleanPat.startsWith('*.')) {
      const root = cleanPat.slice(2);
      return host === root || host.endsWith('.' + root);
    }
    return host === cleanPat || host.endsWith('.' + cleanPat);
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    }[s]));
  }

  function normalizeWord(word) {
    return String(word || '').toLowerCase().trim();
  }

  // 皮肤与配色模式归一化（兼容历史 market_desk 配置）
  function normalizeUiSkin(val) {
    if (val === 'amber') return 'mono';
    if (val === 'animal_island' || val === 'mono') return val;
    return 'modern';
  }

  function normalizeColorMode(val) {
    if (val === 'light' || val === 'dark') return val;
    return 'auto';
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
    if (typeof val !== 'string') return 'theme';
    const trimmed = val.trim();
    if (!trimmed || trimmed === 'theme' || trimmed === 'default') return 'theme';
    const cleaned = trimmed.startsWith('#') ? trimmed : '#' + trimmed;
    if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
      return ('#' + cleaned[1] + cleaned[1] + cleaned[2] + cleaned[2] + cleaned[3] + cleaned[3]).toUpperCase();
    }
    if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
      return cleaned.toUpperCase();
    }
    return 'theme';
  }

  const colorMediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function resolveTheme(mode) {
    if (mode === 'dark') return 'dark';
    if (mode === 'light') return 'light';
    return (colorMediaQuery && colorMediaQuery.matches) ? 'dark' : 'light';
  }

  // 读取并初始化配置
  const hasChromeStorage = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  const DEFAULT_POPUP_CFG = {
    lexipro_ui_theme: 'modern',
    lexipro_modern_color_mode: 'auto',
    lexipro_animal_color_mode: 'light',
    lexipro_animal_background: 'default',
    lexipro_vocab_highlight_color: 'theme',
    lexipro_site_translation_style: 'replace',
    lexipro_site_auto_translate: false,
    lexipro_auto_translate_sites: [],
    lexipro_immersion_sites: [],
    lexipro_excluded_sites: [],
    lexipro_llm_provider: 'siliconflow',
    lexipro_sf_model: 'Qwen/Qwen2.5-7B-Instruct',
    lexipro_sf_api_key: '',
    lexipro_kimi_refresh_token: '',
    lexipro_kimi_access_token: '',
    lexipro_disable_thinking: true,
    lexipro_tts_engine: 'local_service',
    lexipro_kokoro_voice: 'af_heart',
    lexipro_local_tts_url: 'http://127.0.0.1:18080',
    lexipro_notion_token: '',
    lexipro_notion_database_id: '',
    lexipro_notion_data_v5: '[]'
  };

  let storedConfig = { ...DEFAULT_POPUP_CFG };
  if (hasChromeStorage) {
    storedConfig = await chrome.storage.local.get(DEFAULT_POPUP_CFG);
  } else {
    try {
      for (const k of Object.keys(DEFAULT_POPUP_CFG)) {
        const raw = localStorage.getItem(k);
        if (raw !== null) storedConfig[k] = JSON.parse(raw);
      }
    } catch (e) {}
  }

  let currentSkin = normalizeUiSkin(storedConfig.lexipro_ui_theme);
  let currentColorMode = normalizeColorMode(storedConfig.lexipro_modern_color_mode);
  let currentAnimalColorMode = normalizeColorMode(storedConfig.lexipro_animal_color_mode || 'light');
  let currentAnimalBg = storedConfig.lexipro_animal_background || 'default';
  let currentVocabHighlightColor = normalizeVocabHighlightColor(storedConfig.lexipro_vocab_highlight_color);

  function syncAppearanceControls() {
    const isAnimal = currentSkin === 'animal_island';
    if (quickColorModeRow) quickColorModeRow.style.display = isAnimal ? 'none' : '';
    if (quickAnimalColorRow) quickAnimalColorRow.style.display = isAnimal ? '' : 'none';
    if (quickColorModeSelect) quickColorModeSelect.value = currentColorMode;
    if (quickAnimalColorSelect) quickAnimalColorSelect.value = currentAnimalColorMode;
  }

  function syncHighlightColorUI(colorVal) {
    const normalized = normalizeVocabHighlightColor(colorVal);
    currentVocabHighlightColor = normalized;
    const preset = VOCAB_HIGHLIGHT_PRESETS.find(p => p.id === normalized);
    if (quickHighlightColorBadge) {
      quickHighlightColorBadge.textContent = preset ? preset.label : normalized;
    }
    if (quickHighlightColorPicker) {
      quickHighlightColorPicker.value = normalized === 'theme' ? '#F59E0B' : normalized;
    }
    if (quickHighlightColorSwatches) {
      quickHighlightColorSwatches.querySelectorAll('.hl-swatch-btn').forEach((btn) => {
        const selected = btn.dataset.color === normalized;
        btn.classList.toggle('is-selected', selected);
        btn.setAttribute('aria-checked', selected ? 'true' : 'false');
      });
    }
  }

  function applyPopupSkin() {
    const resolvedTheme = currentSkin !== 'animal_island'
      ? resolveTheme(currentColorMode)
      : resolveTheme(currentAnimalColorMode);
    document.body.setAttribute('data-skin', currentSkin);
    document.body.setAttribute('data-theme', resolvedTheme);
    if (currentSkin === 'animal_island' && resolvedTheme !== 'dark') {
      document.body.setAttribute('data-animal-bg', currentAnimalBg || 'default');
    } else {
      document.body.removeAttribute('data-animal-bg');
    }
    syncAppearanceControls();
  }

  function savePopupPatch(patch) {
    Object.assign(storedConfig, patch);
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

  function openOptionsTab(hash = '') {
    const suffix = hash ? `#${hash.replace(/^#/, '')}` : '';
    if (suffix && typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
      const targetUrl = chrome.runtime.getURL(`options.html${suffix}`);
      if (chrome.tabs && typeof chrome.tabs.create === 'function') {
        chrome.tabs.create({ url: targetUrl }).then(() => window.close()).catch(() => {
          window.open(targetUrl, '_blank', 'noopener');
        });
      } else {
        window.open(targetUrl, '_blank', 'noopener');
      }
      return;
    }
    if (chrome?.runtime?.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else if (chrome?.runtime?.getURL) {
      window.open(chrome.runtime.getURL(`options.html${suffix}`));
    }
  }

  applyPopupSkin();
  syncHighlightColorUI(currentVocabHighlightColor);

  colorMediaQuery?.addEventListener?.('change', () => {
    if (
      (currentSkin !== 'animal_island' && currentColorMode === 'auto') ||
      (currentSkin === 'animal_island' && currentAnimalColorMode === 'auto')
    ) {
      applyPopupSkin();
    }
  });

  if (quickThemeSelect) {
    quickThemeSelect.value = currentSkin;
    quickThemeSelect.addEventListener('change', async (e) => {
      const val = normalizeUiSkin(e.target.value);
      currentSkin = val;
      applyPopupSkin();
      await savePopupPatch({ lexipro_ui_theme: val });
      if (activeTab?.id && typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.sendMessage(activeTab.id, { type: 'SET_THEME', theme: val }).catch(() => {});
      }
    });
  }

  if (quickColorModeSelect) {
    quickColorModeSelect.value = currentColorMode;
    quickColorModeSelect.addEventListener('change', async (e) => {
      const val = normalizeColorMode(e.target.value);
      currentColorMode = val;
      applyPopupSkin();
      await savePopupPatch({ lexipro_modern_color_mode: val });
    });
  }

  if (quickAnimalColorSelect) {
    quickAnimalColorSelect.value = currentAnimalColorMode;
    quickAnimalColorSelect.addEventListener('change', async (e) => {
      const val = normalizeColorMode(e.target.value);
      currentAnimalColorMode = val;
      applyPopupSkin();
      await savePopupPatch({ lexipro_animal_color_mode: val });
    });
  }

  quickHighlightColorSwatches?.querySelectorAll('.hl-swatch-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const val = normalizeVocabHighlightColor(btn.dataset.color);
      syncHighlightColorUI(val);
      await savePopupPatch({ lexipro_vocab_highlight_color: val });
    });
  });

  quickHighlightColorPicker?.addEventListener('input', (e) => {
    syncHighlightColorUI(e.target.value);
  });

  quickHighlightColorPicker?.addEventListener('change', async (e) => {
    const val = normalizeVocabHighlightColor(e.target.value);
    syncHighlightColorUI(val);
    await savePopupPatch({ lexipro_vocab_highlight_color: val });
  });

  if (quickStyleSelect) {
    quickStyleSelect.value = storedConfig.lexipro_site_translation_style || 'replace';
    quickStyleSelect.addEventListener('change', async (e) => {
      const val = e.target.value;
      await savePopupPatch({ lexipro_site_translation_style: val });
      if (activeTab?.id && typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.sendMessage(activeTab.id, { type: 'SET_DISPLAY_MODE', mode: val }).catch(() => {});
      }
    });
  }

  if (hasChromeStorage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      let dirty = false;
      for (const [k, change] of Object.entries(changes)) {
        storedConfig[k] = change.newValue;
      }
      if (changes.lexipro_ui_theme) {
        currentSkin = normalizeUiSkin(changes.lexipro_ui_theme.newValue);
        if (quickThemeSelect) quickThemeSelect.value = currentSkin;
        dirty = true;
      }
      if (changes.lexipro_modern_color_mode) {
        currentColorMode = normalizeColorMode(changes.lexipro_modern_color_mode.newValue);
        dirty = true;
      }
      if (changes.lexipro_animal_color_mode) {
        currentAnimalColorMode = normalizeColorMode(changes.lexipro_animal_color_mode.newValue || 'light');
        dirty = true;
      }
      if (changes.lexipro_animal_background) {
        currentAnimalBg = changes.lexipro_animal_background.newValue || 'default';
        dirty = true;
      }
      if (changes.lexipro_vocab_highlight_color) {
        syncHighlightColorUI(changes.lexipro_vocab_highlight_color.newValue);
      }
      if (dirty) applyPopupSkin();
    });
  }

  // ==================== AI 智能翻译工作台跳转入口 ====================
  function openAiTranslatorWorkbench() {
    const targetUrl = (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function')
      ? chrome.runtime.getURL('translator/index.html')
      : 'translator/index.html';
    if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.create === 'function') {
      chrome.tabs.create({ url: targetUrl }).then(() => window.close()).catch(() => {
        window.open(targetUrl, '_blank', 'noopener');
      });
    } else {
      window.open(targetUrl, '_blank', 'noopener');
    }
  }

  btnOpenTranslator?.addEventListener('click', openAiTranslatorWorkbench);

  // 获取当前活跃标签页
  let activeTab = null;
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tabs?.[0] || null;
  } catch (e) {}

  const rawUrl = activeTab?.url || '';
  let urlObj = null;
  try {
    urlObj = new URL(rawUrl);
  } catch (e) {}

  const isWebPage = Boolean(urlObj && (urlObj.protocol === 'http:' || urlObj.protocol === 'https:'));
  const hostname = isWebPage ? urlObj.hostname.toLowerCase() : '';

  if (siteHostname) {
    if (hostname) {
      siteHostname.innerText = hostname;
    } else if (urlObj?.protocol === 'chrome-extension:') {
      siteHostname.innerText = '扩展程序页面';
    } else {
      siteHostname.innerText = '浏览器内部页';
    }
    siteHostname.title = rawUrl;
  }

  const isReddit = hostname === 'reddit.com' || hostname.endsWith('.reddit.com');
  const isReuters = hostname === 'reuters.com' || hostname.endsWith('.reuters.com');

  let currentExcludedSites = Array.isArray(storedConfig.lexipro_excluded_sites) ? storedConfig.lexipro_excluded_sites : [];
  let isCurrentExcluded = Boolean(hostname && currentExcludedSites.some(pat => matchesPattern(hostname, pat)));

  let currentAutoTranslateSites = Array.isArray(storedConfig.lexipro_auto_translate_sites) ? storedConfig.lexipro_auto_translate_sites : [];
  let isCurrentAutoTranslate = Boolean(hostname && currentAutoTranslateSites.some(pat => matchesPattern(hostname, pat)));

  let currentImmersionSites = Array.isArray(storedConfig.lexipro_immersion_sites) ? storedConfig.lexipro_immersion_sites : [];
  let isUserImmersion = Boolean(hostname && currentImmersionSites.some(pat => matchesPattern(hostname, pat)));
  let isImmersionActive = !isCurrentExcluded && (isReddit || isReuters || isUserImmersion || isCurrentAutoTranslate);

  let pageState = null;
  if (activeTab?.id && isImmersionActive) {
    try {
      pageState = await chrome.tabs.sendMessage(activeTab.id, { type: 'GET_PAGE_STATE' });
    } catch (e) {
      pageState = null;
    }
  }

  // 生词高亮与沉浸式排除开关
  if (quickExcludeCheck) {
    quickExcludeCheck.checked = isCurrentExcluded;
    quickExcludeCheck.disabled = !isWebPage;
    quickExcludeCheck.addEventListener('change', async (e) => {
      if (!hostname) return;
      const isChecked = e.target.checked;
      isCurrentExcluded = isChecked;

      if (isChecked) {
        if (!currentExcludedSites.some(p => matchesPattern(hostname, p))) {
          currentExcludedSites.push(hostname);
        }
        currentImmersionSites = currentImmersionSites.filter(p => !matchesPattern(hostname, p));
        currentAutoTranslateSites = currentAutoTranslateSites.filter(p => !matchesPattern(hostname, p));
        isCurrentAutoTranslate = false;
        if (quickAutoCheck) quickAutoCheck.checked = false;
        await chrome.storage.local.set({
          lexipro_excluded_sites: currentExcludedSites,
          lexipro_immersion_sites: currentImmersionSites,
          lexipro_auto_translate_sites: currentAutoTranslateSites
        });
        isUserImmersion = false;
        isImmersionActive = false;
        if (activeTab?.id) {
          chrome.tabs.sendMessage(activeTab.id, { type: 'DISABLE_IMMERSION_FOR_SITE' }).catch(() => {});
        }
      } else {
        currentExcludedSites = currentExcludedSites.filter(p => !matchesPattern(hostname, p));
        await chrome.storage.local.set({ lexipro_excluded_sites: currentExcludedSites });
        isImmersionActive = isReddit || isReuters || isUserImmersion || isCurrentAutoTranslate;
      }

      renderPageState();
    });
  }

  // 进站自动翻译开关（修复联动死锁：勾选自动翻译时自动联动开启当前站点沉浸式权限并即时启动翻译）
  if (quickAutoCheck) {
    quickAutoCheck.checked = isCurrentAutoTranslate;
    quickAutoCheck.disabled = !isWebPage;
    quickAutoCheck.addEventListener('change', async (e) => {
      if (!hostname) return;
      const isChecked = e.target.checked;
      isCurrentAutoTranslate = isChecked;

      if (isChecked) {
        if (!currentAutoTranslateSites.some(p => matchesPattern(hostname, p))) {
          currentAutoTranslateSites.push(hostname);
        }
        if (!isReddit && !isReuters && !currentImmersionSites.some(p => matchesPattern(hostname, p))) {
          currentImmersionSites.push(hostname);
          isUserImmersion = true;
        }
        if (isCurrentExcluded) {
          currentExcludedSites = currentExcludedSites.filter(p => !matchesPattern(hostname, p));
          isCurrentExcluded = false;
          if (quickExcludeCheck) quickExcludeCheck.checked = false;
        }
        isImmersionActive = true;
        await chrome.storage.local.set({
          lexipro_auto_translate_sites: currentAutoTranslateSites,
          lexipro_immersion_sites: currentImmersionSites,
          lexipro_excluded_sites: currentExcludedSites
        });
        if (activeTab?.id) {
          chrome.tabs.sendMessage(activeTab.id, { type: 'ENABLE_IMMERSION_FOR_SITE', autoStart: true }).catch(() => {});
        }
      } else {
        currentAutoTranslateSites = currentAutoTranslateSites.filter(p => !matchesPattern(hostname, p));
        await chrome.storage.local.set({ lexipro_auto_translate_sites: currentAutoTranslateSites });
      }

      renderPageState();
    });
  }

  // 通用网页按需开启沉浸式翻译
  btnEnableImmersion?.addEventListener('click', async () => {
    if (!hostname) return;
    if (!currentImmersionSites.some(p => matchesPattern(hostname, p))) {
      currentImmersionSites.push(hostname);
    }
    await chrome.storage.local.set({ lexipro_immersion_sites: currentImmersionSites });
    isUserImmersion = true;
    isImmersionActive = true;
    if (activeTab?.id) {
      chrome.tabs.sendMessage(activeTab.id, { type: 'ENABLE_IMMERSION_FOR_SITE' }).catch(() => {});
    }
    renderPageState();
  });

  // 关闭当前网页的沉浸式翻译
  btnDisableImmersion?.addEventListener('click', async () => {
    if (!hostname) return;
    currentImmersionSites = currentImmersionSites.filter(p => !matchesPattern(hostname, p));
    currentAutoTranslateSites = currentAutoTranslateSites.filter(p => !matchesPattern(hostname, p));
    isCurrentAutoTranslate = false;
    if (quickAutoCheck) quickAutoCheck.checked = false;
    await chrome.storage.local.set({
      lexipro_immersion_sites: currentImmersionSites,
      lexipro_auto_translate_sites: currentAutoTranslateSites
    });
    isUserImmersion = false;
    isImmersionActive = isReddit || isReuters;
    if (activeTab?.id) {
      chrome.tabs.sendMessage(activeTab.id, { type: 'DISABLE_IMMERSION_FOR_SITE' }).catch(() => {});
    }
    renderPageState();
  });

  function renderPageState() {
    if (!isWebPage) {
      envBadge.innerText = '系统/扩展页';
      envBadge.className = 'badge badge-gray';
      specialBox.style.display = 'none';
      if (generalImmersionBox) generalImmersionBox.style.display = 'none';
      connStatusMsg.style.display = 'none';
      if (siteCard) siteCard.style.display = 'none';
      return;
    }

    if (isCurrentExcluded) {
      envBadge.innerText = '已排除高亮';
      envBadge.className = 'badge badge-gray';
      specialBox.style.display = 'none';
      if (generalImmersionBox) generalImmersionBox.style.display = 'none';
      connStatusMsg.style.display = 'none';
      if (siteCard) siteCard.style.display = 'none';
      return;
    }

    if (siteCard) siteCard.style.display = '';

    if (isReddit) {
      envBadge.innerText = 'Reddit 增强';
      envBadge.className = 'badge badge-orange';
    } else if (isReuters) {
      envBadge.innerText = '路透社增强';
      envBadge.className = 'badge badge-orange';
    } else if (isUserImmersion || isCurrentAutoTranslate) {
      envBadge.innerText = '沉浸式已开启';
      envBadge.className = 'badge badge-green';
    } else {
      envBadge.innerText = '轻量查词模式';
      envBadge.title = '通用网页 (轻量查词模式)';
      envBadge.className = 'badge badge-green';
    }

    if (isImmersionActive) {
      specialBox.style.display = 'block';
      if (generalImmersionBox) generalImmersionBox.style.display = 'none';

      if (btnDisableImmersion) {
        btnDisableImmersion.style.display = (!isReddit && !isReuters && (isUserImmersion || isCurrentAutoTranslate)) ? 'inline-flex' : 'none';
      }

      if (!pageState) {
        connStatusMsg.style.display = 'none';
        btnSiteTranslateText.innerText = '翻译全部';
      } else {
        connStatusMsg.style.display = 'none';
        if (pageState.jobState === 'running') {
          btnSiteTranslateText.innerText = `正在翻译 (${pageState.translatedCount}/${pageState.totalCount})`;
        } else if (pageState.failedCount > 0) {
          btnSiteTranslateText.innerText = `重试失败段落 (${pageState.failedCount})`;
        } else if (pageState.jobState === 'completed') {
          btnSiteTranslateText.innerText = pageState.isShowingOriginal ? '返回中文译文' : '查看英文原文';
        } else {
          btnSiteTranslateText.innerText = '翻译全部';
        }
      }
    } else {
      specialBox.style.display = 'none';
      if (generalImmersionBox) generalImmersionBox.style.display = 'block';
      connStatusMsg.style.display = 'none';
    }
  }

  renderPageState();

  // 触发站点翻译或模式切换操作
  btnSiteTranslate?.addEventListener('click', async () => {
    if (!activeTab?.id) return;

    if (!pageState) {
      try {
        await chrome.tabs.sendMessage(activeTab.id, { type: 'START_PAGE_TRANSLATION' });
        btnSiteTranslateText.innerText = '已启动翻译...';
      } catch (err) {
        if (connStatusMsg) {
          connStatusMsg.style.display = 'block';
          connStatusMsg.innerText = '请刷新网页后重试。';
        }
      }
      return;
    }

    try {
      if (pageState.failedCount > 0) {
        await chrome.tabs.sendMessage(activeTab.id, { type: 'RETRY_FAILED' });
        btnSiteTranslateText.innerText = '正在重试...';
      } else if (pageState.jobState === 'completed') {
        const res = await chrome.tabs.sendMessage(activeTab.id, { type: 'TOGGLE_ORIGINAL' });
        pageState.isShowingOriginal = Boolean(res?.isShowingOriginal);
        renderPageState();
      } else {
        await chrome.tabs.sendMessage(activeTab.id, { type: 'START_PAGE_TRANSLATION' });
        btnSiteTranslateText.innerText = '已启动翻译...';
      }
    } catch (err) {
      if (connStatusMsg) {
        connStatusMsg.style.display = 'block';
        connStatusMsg.innerText = '页面通信中断，请刷新后重试。';
      }
    }
  });

  // 打开设置页
  btnOpenOptions?.addEventListener('click', () => openOptionsTab());
});
