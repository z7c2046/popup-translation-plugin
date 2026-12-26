    // ================= 油猴专属：全功能控制与生词本中心 (1:1 还原扩展 Popup + Options) =================
    (function setupUserscriptControlCenter() {
        if (isChromeExtensionRuntime()) return;

        let centerHost = null;
        let centerShadow = null;
        let activeCenterTab = 'site';
        let vocabFilterKeyword = '';

        function normalizeDomainListText(rawText) {
            const seen = new Set();
            const list = [];
            String(rawText || '').split(/[\n,;，；]+/).forEach((raw) => {
                let s = raw.trim().toLowerCase();
                if (!s) return;
                s = s.replace(/^https?:\/\//i, '').split('/')[0].replace(/:\d+$/, '');
                if (s && !seen.has(s)) {
                    seen.add(s);
                    list.push(s);
                }
            });
            return list;
        }

        function setStorageAndSync(key, value) {
            GM_setValue(key, value);
            if (typeof window.__lexipro_onStorageChange === 'function') {
                window.__lexipro_onStorageChange(key, value);
            }
        }

        function readLocalVocabList() {
            try {
                const raw = GM_getValue(CACHE_KEYS.data, '[]');
                const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
                return Array.isArray(parsed) ? parsed.filter((it) => it && it.word) : [];
            } catch (e) {
                return [];
            }
        }

        function extractCleanNotionDbId(raw) {
            const val = String(raw || '').trim();
            const m = val.match(/([a-f0-9]{32})/i) || val.match(/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i);
            return m ? m[1].replace(/-/g, '') : val;
        }

        function getResolvedCenterThemeAttr() {
            const skin = normalizeUiSkin(GM_getValue('lexipro_ui_theme', currentUiSkin || 'modern'));
            if (skin === 'animal_island') {
                return { skin, mode: 'light', resolved: 'light' };
            }
            const mode = normalizeColorMode(GM_getValue('lexipro_modern_color_mode', currentModernColorMode || 'auto'));
            const resolved = mode === 'auto'
                ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
                : mode;
            return { skin, mode, resolved };
        }

        function applyCenterHostTheme() {
            if (!centerHost) return;
            const { skin, resolved } = getResolvedCenterThemeAttr();
            centerHost.setAttribute('data-skin', skin);
            centerHost.setAttribute('data-theme', resolved);
        }

        skinMediaQuery?.addEventListener?.('change', applyCenterHostTheme);

        function closeUserscriptControlCenter() {
            if (centerHost && centerHost.parentNode) {
                centerHost.parentNode.removeChild(centerHost);
            }
            centerHost = null;
            centerShadow = null;
        }

        function exportLocalVocabCsv(list) {
            const escCsv = (v) => {
                const str = String(v || '');
                return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
            };
            const rows = [['Word', 'OriginalWord', 'Meaning', 'Lang', 'ID']];
            list.forEach((item) => {
                rows.push([
                    item.word || '',
                    item.originalWord || item.word || '',
                    item.exp || '',
                    item.lang || 'en',
                    item.id || ''
                ]);
            });
            const csvText = '\uFEFF' + rows.map((r) => r.map(escCsv).join(',')).join('\r\n');
            const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `popup-translation-vocab-${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        function testSiliconFlowInUserscript(apiKey, model, statusEl) {
            const cleanKey = String(apiKey || '').trim();
            if (!cleanKey) {
                if (statusEl) statusEl.textContent = '请先填写 SiliconFlow API Key';
                return;
            }
            if (statusEl) statusEl.textContent = '正在测试连通性...';
            GM_xmlhttpRequest({
                method: 'POST',
                url: 'https://api.siliconflow.cn/v1/chat/completions',
                headers: {
                    'Authorization': `Bearer ${cleanKey}`,
                    'Content-Type': 'application/json'
                },
                data: JSON.stringify({
                    model: model || 'Qwen/Qwen2.5-7B-Instruct',
                    messages: [{ role: 'user', content: 'Say OK' }],
                    max_tokens: 16
                }),
                timeout: 15000,
                onload: (res) => {
                    if (!statusEl) return;
                    if (res.status >= 200 && res.status < 300) {
                        statusEl.textContent = '✅ 连接成功（模型响应正常）';
                    } else {
                        statusEl.textContent = `❌ 连接失败 (HTTP ${res.status})`;
                    }
                },
                onerror: () => {
                    if (statusEl) statusEl.textContent = '❌ 网络或跨域请求失败';
                },
                ontimeout: () => {
                    if (statusEl) statusEl.textContent = '❌ 请求超时，请重试';
                }
            });
        }

        function ensureCenterMounted() {
            if (centerHost && document.documentElement.contains(centerHost)) return;
            centerHost = document.createElement('div');
            centerHost.id = 'lexipro-userscript-center-host';
            centerHost.style.cssText = 'all:initial; position:fixed; inset:0; z-index:2147483647;';
            centerShadow = centerHost.attachShadow({ mode: 'open' });
            document.documentElement.appendChild(centerHost);
            applyCenterHostTheme();
        }

        function renderControlCenter() {
            ensureCenterMounted();
            applyCenterHostTheme();

            const host = window.location.hostname || 'unknown';
            const excludedList = Array.isArray(CONFIG.excludedSites) ? CONFIG.excludedSites : [];
            const autoList = Array.isArray(CONFIG.autoTranslateSites) ? CONFIG.autoTranslateSites : [];
            const immersionList = Array.isArray(CONFIG.immersionSites) ? CONFIG.immersionSites : [];
            const isExcluded = isCurrentSiteExcluded();
            const isAuto = isCurrentSiteAutoTranslate();
            const isImmersion = Boolean(CONFIG.isSessionImmersionEnabled || isCurrentSiteImmersionEnabled());
            const displayStyle = GM_getValue('lexipro_site_translation_style', 'replace');
            const { skin, mode, resolved } = getResolvedCenterThemeAttr();
            const modernBg = normalizeModernBg(GM_getValue('lexipro_modern_background', currentModernBg || 'dots'));
            const vocabHighlightColor = normalizeVocabHighlightColor(GM_getValue('lexipro_vocab_highlight_color', currentVocabHighlightColor || 'theme'));
            const vocabHighlightMeta = VOCAB_HIGHLIGHT_PRESETS.find((p) => p.id === vocabHighlightColor);
            const customHlPalette = buildVocabHighlightPalette(vocabHighlightColor, resolved === 'dark');
            const hlPreviewStyle = customHlPalette
                ? `background:${customHlPalette.bg};color:${customHlPalette.text};box-shadow:${customHlPalette.shadow};`
                : (skin === 'mono'
                    ? 'background:var(--pt-tint);color:var(--pt-accent-ink);box-shadow:inset 0 -1px var(--pt-accent);'
                    : (resolved === 'dark'
                        ? 'background:#3d3218;color:#fde047;box-shadow:inset 0 0 0 1px rgba(250,204,21,0.5),inset 0 -2px 0 #ca8a04;'
                        : 'background:#fef3c7;color:#78350f;box-shadow:inset 0 0 0 1px rgba(245,158,11,0.55),inset 0 -2px 0 #d97706;'));
            const triggerMode = GM_getValue('lexipro_selection_trigger_mode', CONFIG.defaultTriggerMode || 'click');
            const cnMode = GM_getValue('lexipro_chinese_selection_mode', CONFIG.chineseSelectionMode || 'word_only');
            const autoPronounce = Boolean(CONFIG.autoPronounce);
            const ttsEngine = GM_getValue('lexipro_tts_engine', CONFIG.ttsEngine || 'edge');
            const localTtsUrl = GM_getValue('lexipro_local_tts_url', CONFIG.localTtsUrl || 'http://127.0.0.1:18080');
            const llmProvider = CONFIG.llmProvider || 'siliconflow';
            const sfModel = CONFIG.llmProviders?.siliconflow?.model || 'Qwen/Qwen2.5-7B-Instruct';
            const sfKey = CONFIG.llmProviders?.siliconflow?.apiKey || '';
            const kimiRefresh = CONFIG.llmProviders?.kimi_free?.refreshToken || '';
            const kimiAccess = CONFIG.llmProviders?.kimi_free?.accessToken || '';
            const disableThinking = Boolean(CONFIG.disableThinking);
            const notionToken = CONFIG.notionToken || '';
            const notionDb = CONFIG.notionDatabaseId || '';
            const vocabList = readLocalVocabList();
            const filteredVocab = vocabFilterKeyword
                ? vocabList.filter((it) => {
                    const kw = vocabFilterKeyword.toLowerCase();
                    return String(it.word || '').toLowerCase().includes(kw) || String(it.exp || '').toLowerCase().includes(kw);
                })
                : vocabList;

            const statusBadgeText = isExcluded ? '已排除高亮' : (isImmersion ? '沉浸式已开启' : '轻量查词模式');
            const statusBadgeClass = isExcluded ? 'badge-warn' : (isImmersion ? 'badge-green' : 'badge-neutral');

            centerShadow.innerHTML = `
                <style>
                    :host {
                        --us-bg: #F5F7FA;
                        --us-panel: #FFFFFF;
                        --us-card: #F8FAFC;
                        --us-input: #FFFFFF;
                        --us-border: #CBD5E1;
                        --us-lip: #94A3B8;
                        --us-text: #111827;
                        --us-muted: #595959;
                        --us-primary: #1D63ED;
                        --us-primary-lip: #1E40AF;
                        --us-green: #166534;
                        --us-red: #991B1B;
                        --us-warn-bg: linear-gradient(180deg, #FFD659, #F5B82E);
                        --us-warn-border: #D99B16;
                        --us-warn-lip: #B87F0A;
                        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
                    }
                    :host([data-skin="modern"][data-theme="dark"]) {
                        --us-bg: #0D1015;
                        --us-panel: #151921;
                        --us-card: #1B202B;
                        --us-input: #1E2430;
                        --us-border: #3E4656;
                        --us-lip: #09090B;
                        --us-text: #F3F5F8;
                        --us-muted: #A8B3C2;
                        --us-primary: #2563EB;
                        --us-primary-lip: #1E40AF;
                        --us-green: #86EFAC;
                        --us-red: #FCA5A5;
                    }
                    :host([data-skin="animal_island"]) {
                        --us-bg: #f8f8f0;
                        --us-panel: #ffffff;
                        --us-card: #ffffff;
                        --us-input: #ffffff;
                        --us-border: #dcd8d1;
                        --us-lip: #c4b89e;
                        --us-text: #794f27;
                        --us-muted: #635747;
                        --us-primary: #0F766E;
                        --us-primary-lip: #0B5C55;
                        font-family: "Nunito", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif;
                    }
                    :host([data-skin="animal_island"][data-theme="dark"]) {
                        --us-bg: #1A1C20;
                        --us-panel: #22262C;
                        --us-card: #2A2E35;
                        --us-input: #202328;
                        --us-border: #4A453E;
                        --us-lip: #14161A;
                        --us-text: #E6DAC8;
                        --us-muted: #B4A899;
                        --us-primary: #0F766E;
                        --us-primary-lip: #0B5C55;
                        --us-green: #86EFAC;
                        --us-red: #FCA5A5;
                    }
                    .us-brand-mark { width: 34px; height: 34px; background: var(--pt-site-logo) center / contain no-repeat; }
                    :host([data-skin="mono"]) {
                        --us-bg: var(--pt-bg);
                        --us-panel: var(--pt-window);
                        --us-card: var(--pt-card);
                        --us-input: var(--pt-card);
                        --us-border: var(--pt-edge);
                        --us-lip: var(--pt-lip);
                        --us-text: var(--pt-text);
                        --us-muted: var(--pt-muted);
                        --us-primary: var(--pt-strong);
                        --us-primary-lip: var(--pt-strong-lip);
                        --us-green: var(--pt-success);
                        --us-red: var(--pt-error);
                    }
                    :host([data-skin="mono"]) .us-modal { background: var(--pt-bg); border-width: 1.5px; box-shadow: var(--pt-shadow); }
                    :host([data-skin="mono"]) :is(.us-btn-primary, .us-tab.active) {
                        background: var(--pt-strong); color: var(--pt-on-strong);
                        border-color: var(--pt-strong); box-shadow: 0 3px 0 var(--pt-strong-lip);
                    }
                    :host([data-skin="mono"]) .us-btn-warn {
                        background: var(--us-warn-bg); color: #101010;
                        border-color: var(--us-warn-border); box-shadow: 0 4px 0 var(--us-warn-lip);
                    }
                    :host([data-skin="mono"]) :is(.us-card, .us-btn, .us-tab, .us-select, .us-input, .us-textarea, .us-close) {
                        border-width: 1.5px; box-shadow: 0 2px 0 var(--pt-lip);
                    }
                    :host([data-skin="mono"]) :is(.us-btn, .us-tab, .us-close):hover {
                        transform: translateY(-1px); box-shadow: 0 3px 0 var(--pt-lip);
                    }
                    :host([data-skin="mono"]) :is(.us-btn, .us-tab, .us-close):active {
                        transform: translateY(2px); box-shadow: 0 1px 0 var(--pt-lip);
                    }
                    :host([data-skin="mono"]) .us-header { border-bottom: 1.5px solid var(--pt-line); }
                    :host([data-skin="mono"]) .us-backdrop { backdrop-filter: blur(4px); }
                    :host([data-skin="mono"]) .us-toast:empty { background: transparent; }
                    * { box-sizing: border-box; margin: 0; padding: 0; }
                    .us-backdrop {
                        position: fixed; inset: 0;
                        background: rgba(0, 0, 0, 0.56);
                        backdrop-filter: blur(4px);
                        display: flex; align-items: center; justify-content: center;
                        padding: 20px;
                    }
                    .us-modal {
                        width: 100%; max-width: 820px; max-height: 88vh;
                        background: var(--us-panel);
                        color: var(--us-text);
                        border: 2.5px solid var(--us-border);
                        border-radius: 24px;
                        box-shadow: 0 8px 0 var(--us-lip), 0 24px 60px rgba(0,0,0,0.45);
                        display: flex; flex-direction: column; overflow: hidden;
                    }
                    .us-header {
                        padding: 16px 22px;
                        border-bottom: 2px dashed var(--us-border);
                        display: flex; align-items: center; justify-content: space-between; gap: 12px;
                    }
                    .us-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
                    .us-title { font-size: 16px; font-weight: 700; }
                    .us-sub { font-size: 12px; color: var(--us-muted); margin-top: 2px; font-family: ui-monospace, SFMono-Regular, Consolas, "Microsoft YaHei UI", "Microsoft YaHei", sans-serif; }
                    .us-badge {
                        display: inline-flex; align-items: center;
                        padding: 3px 10px; border-radius: 999px;
                        font-size: 12px; font-weight: 500;
                        border: 1.5px solid var(--us-border);
                        background: var(--us-card); color: var(--us-muted);
                    }
                    .us-badge.badge-green { background: #DCFCE7; border-color: #16A34A; color: #166534; }
                    .us-badge.badge-warn { background: #FEE2E2; border-color: #DC2626; color: #991B1B; }
                    :host([data-theme="dark"]) .us-badge.badge-green { background: rgba(34,197,94,0.18); border-color: #22C55E; color: #86EFAC; }
                    :host([data-theme="dark"]) .us-badge.badge-warn { background: rgba(239,68,68,0.18); border-color: #EF4444; color: #FCA5A5; }
                    .us-close {
                        width: 34px; height: 34px; border-radius: 50%;
                        border: 2px solid var(--us-border); background: var(--us-input);
                        color: var(--us-text); font-size: 16px; font-weight: 600; cursor: pointer;
                        box-shadow: 0 2px 0 var(--us-lip);
                    }
                    .us-close:active { transform: translateY(2px); box-shadow: none; }
                    .us-tabs {
                        display: flex; gap: 8px; padding: 12px 22px;
                        border-bottom: 1.5px solid var(--us-border);
                        overflow-x: auto; flex-shrink: 0;
                    }
                    .us-tab {
                        padding: 7px 14px; border-radius: 999px;
                        border: 2px solid var(--us-border); background: var(--us-card);
                        color: var(--us-muted); font-size: 13px; font-weight: 500; font-family: inherit; cursor: pointer;
                        white-space: nowrap;
                    }
                    .us-tab.active {
                        background: var(--us-primary); border-color: var(--us-primary-lip);
                        color: #FFFFFF; font-weight: 600; box-shadow: 0 3px 0 var(--us-primary-lip);
                    }
                    .us-body {
                        padding: 18px 22px 22px;
                        overflow-y: auto; display: flex; flex-direction: column; gap: 14px;
                    }
                    .us-card {
                        background: var(--us-card);
                        border: 2px solid var(--us-border);
                        border-radius: 18px; padding: 16px;
                        display: flex; flex-direction: column; gap: 12px;
                    }
                    .us-card-title { font-size: 14px; font-weight: 700; }
                    .us-row {
                        display: flex; align-items: center; justify-content: space-between; gap: 12px;
                    }
                    .us-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
                    @media (max-width: 640px) { .us-grid { grid-template-columns: 1fr; } }
                    .us-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
                    .us-label { font-size: 12.5px; font-weight: 500; color: var(--us-text); }
                    .us-hint { font-size: 12px; color: var(--us-muted); line-height: 1.45; }
                    .us-input, .us-select, .us-textarea {
                        width: 100%; background: var(--us-input); color: var(--us-text);
                        border: 2px solid var(--us-border); border-radius: 14px;
                        padding: 8px 12px; font-size: 13px; font-family: inherit;
                        box-shadow: 0 2px 0 var(--us-lip);
                    }
                    .us-select, .us-input { border-radius: 50px; }
                    .us-textarea { min-height: 82px; resize: vertical; font-family: ui-monospace, SFMono-Regular, Consolas, "Microsoft YaHei UI", "Microsoft YaHei", monospace; font-size: 12px; }
                    .us-split { display: flex; gap: 10px; }
                    .us-btn {
                        display: inline-flex; align-items: center; justify-content: center; gap: 6px;
                        padding: 9px 16px; border-radius: 50px; cursor: pointer; font-family: inherit; font-weight: 600; font-size: 13px;
                        border: 2px solid var(--us-border); background: var(--us-input); color: var(--us-text);
                        box-shadow: 0 3px 0 var(--us-lip); transition: transform 0.1s ease;
                    }
                    .us-btn:active { transform: translateY(2px); box-shadow: none; }
                    .us-btn-primary {
                        flex: 1; background: var(--us-primary); border-color: var(--us-primary-lip);
                        color: #FFFFFF; box-shadow: 0 4px 0 var(--us-primary-lip);
                    }
                    .us-btn-warn {
                        flex: 1; background: var(--us-warn-bg); border-color: var(--us-warn-border);
                        color: #101010; box-shadow: 0 4px 0 var(--us-warn-lip);
                    }
                    .us-vocab-list {
                        max-height: 240px; overflow-y: auto;
                        border: 2px solid var(--us-border); border-radius: 14px;
                        background: var(--us-input);
                    }
                    .us-vocab-row {
                        display: flex; align-items: center; justify-content: space-between; gap: 10px;
                        padding: 9px 12px; border-bottom: 1px dashed var(--us-border);
                    }
                    .us-vocab-row:last-child { border-bottom: none; }
                    .us-vocab-word { font-weight: 700; font-size: 13px; color: var(--us-primary); }
                    .us-vocab-exp { font-size: 12px; color: var(--us-muted); margin-top: 2px; word-break: break-word; }
                    .us-toast { font-size: 12.5px; font-weight: 500; color: #166534; min-height: 18px; }
                    .us-hl-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
                    .us-hl-swatch {
                        min-width: 28px; width: 28px; height: 28px; border-radius: 999px;
                        border: 2px solid var(--us-border); background: var(--us-input); color: var(--us-text);
                        font-size: 12px; font-weight: 500; font-family: inherit; cursor: pointer; padding: 0;
                        display: inline-flex; align-items: center; justify-content: center;
                    }
                    .us-hl-swatch[data-color="theme"] { width: auto; padding: 0 11px; }
                    .us-hl-swatch.is-selected { border-color: var(--us-primary); box-shadow: 0 0 0 2px var(--us-card); }
                    .us-hl-picker {
                        width: 36px; height: 28px; padding: 2px; border-radius: 8px;
                        border: 2px solid var(--us-border); background: var(--us-input); cursor: pointer;
                    }
                    .us-hl-hex { width: 100px; font-family: ui-monospace, SFMono-Regular, Consolas, "Microsoft YaHei UI", "Microsoft YaHei", monospace; text-transform: uppercase; }
                    .us-hl-preview {
                        display: inline-block; padding: 1px 8px; border-radius: 999px;
                        font-size: 12.5px; font-weight: 500;
                    }
                    :host([data-theme="dark"]) .us-toast { color: #86EFAC; }
                    button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
                        outline: 2px solid var(--us-primary);
                        outline-offset: 2px;
                    }
                    @media (prefers-reduced-motion: reduce) {
                        *, *::before, *::after {
                            animation-duration: 0.001ms !important;
                            transition-duration: 0.001ms !important;
                        }
                    }
                    @media (prefers-reduced-transparency: reduce) {
                        .us-backdrop {
                            backdrop-filter: none !important;
                            background: rgba(15, 23, 42, 0.8) !important;
                        }
                    }
                </style>
                <div class="us-backdrop" id="us-cc-backdrop">
                    <div class="us-modal" role="dialog" aria-modal="true" aria-label="油猴全功能控制中心">
                        <div class="us-header">
                            <div class="us-brand">
                                <span class="us-brand-mark" aria-hidden="true"></span>
                                <div>
                                    <div class="us-title">Popup Translation · 油猴控制与设置中心</div>
                                    <div class="us-sub">${escapeHtml(host)} · <span class="us-badge ${statusBadgeClass}">${statusBadgeText}</span></div>
                                </div>
                            </div>
                            <button type="button" class="us-close" id="us-cc-close" title="关闭 (Esc)">✕</button>
                        </div>

                        <div class="us-tabs">
                            <button type="button" class="us-tab ${activeCenterTab === 'site' ? 'active' : ''}" data-tab="site">当前网站</button>
                            <button type="button" class="us-tab ${activeCenterTab === 'reading' ? 'active' : ''}" data-tab="reading">划词与语音</button>
                            <button type="button" class="us-tab ${activeCenterTab === 'sites' ? 'active' : ''}" data-tab="sites">站点规则</button>
                            <button type="button" class="us-tab ${activeCenterTab === 'ai' ? 'active' : ''}" data-tab="ai">AI 翻译引擎</button>
                            <button type="button" class="us-tab ${activeCenterTab === 'vocab' ? 'active' : ''}" data-tab="vocab">生词本 (${vocabList.length})</button>
                        </div>

                        <div class="us-body">
                            <div class="us-toast" id="us-cc-status"></div>

                            ${activeCenterTab === 'site' ? `
                                <div class="us-card">
                                    <div class="us-card-title">沉浸式双语翻译（当前网页）</div>
                                    <div class="us-split">
                                        ${isImmersion ? `
                                            <button type="button" class="us-btn us-btn-primary" id="us-cc-translate-all">翻译全部</button>
                                            <button type="button" class="us-btn us-btn-warn" id="us-cc-exit-immersion">退出沉浸式翻译</button>
                                        ` : `
                                            <button type="button" class="us-btn us-btn-primary" id="us-cc-enable-immersion">开启此网站沉浸式双语翻译</button>
                                        `}
                                    </div>
                                    <div class="us-row">
                                        <span class="us-label">排除此网站生词高亮</span>
                                        <input type="checkbox" id="us-cc-quick-exclude" ${isExcluded ? 'checked' : ''} />
                                    </div>
                                    <div class="us-row">
                                        <span class="us-label">进站自动翻译（保存并自动开启沉浸式）</span>
                                        <input type="checkbox" id="us-cc-quick-auto" ${isAuto ? 'checked' : ''} />
                                    </div>
                                </div>
                                <div class="us-card">
                                    <div class="us-card-title">呈现样式与视觉皮肤（所见即所得）</div>
                                    <div class="us-grid">
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-display-style">译文呈现样式</label>
                                            <select class="us-select" id="us-cc-display-style">
                                                <option value="replace" ${displayStyle === 'replace' ? 'selected' : ''}>中文阅读</option>
                                                <option value="bilingual" ${displayStyle === 'bilingual' || displayStyle === 'underline' ? 'selected' : ''}>双语对照</option>
                                                <option value="card" ${displayStyle === 'card' ? 'selected' : ''}>译文卡片</option>
                                            </select>
                                        </div>
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-skin">界面视觉皮肤</label>
                                            <select class="us-select" id="us-cc-skin">
                                                <option value="animal_island" ${skin === 'animal_island' ? 'selected' : ''}>动森经典</option>
                                                <option value="modern" ${skin === 'modern' ? 'selected' : ''}>现代极简</option>
                                                <option value="mono" ${skin === 'mono' ? 'selected' : ''}>黑白极简</option>
                                            </select>
                                        </div>
                                        ${skin !== 'animal_island' ? `
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-color-mode">色彩外观主题</label>
                                            <select class="us-select" id="us-cc-color-mode">
                                                <option value="auto" ${mode === 'auto' ? 'selected' : ''}>跟随系统</option>
                                                <option value="light" ${mode === 'light' ? 'selected' : ''}>浅色模式</option>
                                                <option value="dark" ${mode === 'dark' ? 'selected' : ''}>深色模式</option>
                                            </select>
                                        </div>
                                        ` : ''}
                                        ${skin !== 'animal_island' ? `
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-modern-bg">极简背景纹理</label>
                                            <select class="us-select" id="us-cc-modern-bg">
                                                <option value="dots" ${modernBg === 'dots' ? 'selected' : ''}>极简圆点</option>
                                                <option value="grid" ${modernBg === 'grid' ? 'selected' : ''}>细线方格</option>
                                                <option value="blueprint" ${modernBg === 'blueprint' ? 'selected' : ''}>工程双网格</option>
                                                <option value="dot-grid" ${modernBg === 'dot-grid' ? 'selected' : ''}>交点网格</option>
                                                <option value="diagonal" ${modernBg === 'diagonal' ? 'selected' : ''}>极细斜纹</option>
                                                <option value="diamond" ${modernBg === 'diamond' ? 'selected' : ''}>菱形交叉网</option>
                                                <option value="lined" ${modernBg === 'lined' ? 'selected' : ''}>手账横线</option>
                                                <option value="checkers" ${modernBg === 'checkers' ? 'selected' : ''}>微格棋盘</option>
                                                <option value="staggered" ${modernBg === 'staggered' ? 'selected' : ''}>错位星点</option>
                                                <option value="solid" ${modernBg === 'solid' ? 'selected' : ''}>纯净留白</option>
                                            </select>
                                        </div>
                                        ` : ''}
                                    </div>
                                    <div class="us-field" style="margin-top: 6px;">
                                        <div class="us-row">
                                            <label class="us-label" for="us-cc-highlight-hex">生词高亮颜色</label>
                                            <span class="us-badge">${escapeHtml(vocabHighlightMeta ? vocabHighlightMeta.label : vocabHighlightColor)}</span>
                                        </div>
                                        <div class="us-hl-row">
                                            ${VOCAB_HIGHLIGHT_PRESETS.map((p) => `<button type="button" class="us-hl-swatch ${vocabHighlightColor === p.id ? 'is-selected' : ''}" data-color="${p.id}" title="${escapeHtml(p.label)}" ${p.id !== 'theme' ? `style="background:${p.id};"` : ''}>${p.id === 'theme' ? '跟随皮肤' : ''}</button>`).join('')}
                                            <input type="color" class="us-hl-picker" id="us-cc-highlight-picker" value="${vocabHighlightColor === 'theme' ? '#F59E0B' : vocabHighlightColor}" aria-label="自定义生词高亮颜色" />
                                            <input type="text" class="us-input us-hl-hex" id="us-cc-highlight-hex" maxlength="7" placeholder="#F59E0B" value="${vocabHighlightColor === 'theme' ? '' : vocabHighlightColor}" aria-label="自定义颜色十六进制值" />
                                            <span class="us-hl-preview" id="us-cc-highlight-preview" style="${hlPreviewStyle}">serendipity</span>
                                        </div>
                                    </div>
                                </div>
                            ` : ''}

                            ${activeCenterTab === 'reading' ? `
                                <div class="us-card">
                                    <div class="us-card-title">划词触发与快捷键策略</div>
                                    <div class="us-grid">
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-trigger-mode">划词触发方式</label>
                                            <select class="us-select" id="us-cc-trigger-mode">
                                                <option value="click" ${triggerMode === 'click' ? 'selected' : ''}>点击小图标触发（推荐）</option>
                                                <option value="hover" ${triggerMode === 'hover' ? 'selected' : ''}>悬停小图标触发</option>
                                                <option value="direct" ${triggerMode === 'direct' ? 'selected' : ''}>划词后直接弹出</option>
                                                <option value="alt_select" ${triggerMode === 'alt_select' ? 'selected' : ''}>仅按住 Alt 划词触发</option>
                                            </select>
                                        </div>
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-cn-mode">中文划词中译英策略</label>
                                            <select class="us-select" id="us-cc-cn-mode">
                                                <option value="word_only" ${cnMode === 'word_only' ? 'selected' : ''}>仅单个中文词语触发（防误触）</option>
                                                <option value="always" ${cnMode === 'always' ? 'selected' : ''}>始终允许中文划词</option>
                                                <option value="off" ${cnMode === 'off' ? 'selected' : ''}>关闭中文划词（保留英文/日语）</option>
                                            </select>
                                        </div>
                                    </div>
                                    <div class="us-hint">全局快捷键：Esc 关闭查词框 · Alt+T 一键全页双语翻译 · 输入框连敲 3 次空格互译。</div>
                                </div>
                                <div class="us-card">
                                    <div class="us-card-title">语音朗读引擎</div>
                                    <div class="us-row">
                                        <span class="us-label">查词结果出现时自动发音</span>
                                        <input type="checkbox" id="us-cc-auto-pronounce" ${autoPronounce ? 'checked' : ''} />
                                    </div>
                                    <div class="us-grid">
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-tts-engine">发音服务引擎</label>
                                            <select class="us-select" id="us-cc-tts-engine">
                                                <option value="edge" ${ttsEngine === 'edge' ? 'selected' : ''}>微软 Edge 神经语音（推荐 · 回退有道）</option>
                                                <option value="youdao" ${ttsEngine === 'youdao' ? 'selected' : ''}>有道在线真人语音（英/日/中）</option>
                                                <option value="local_service" ${ttsEngine === 'local_service' ? 'selected' : ''}>本地 Kokoro 语音服务</option>
                                            </select>
                                        </div>
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-local-tts-url">本地语音服务地址</label>
                                            <input type="text" class="us-input" id="us-cc-local-tts-url" value="${escapeHtml(localTtsUrl)}" />
                                        </div>
                                    </div>
                                </div>
                            ` : ''}

                            ${activeCenterTab === 'sites' ? `
                                <div class="us-card">
                                    <div class="us-card-title">网站名单管理（每行一个域名）</div>
                                    <div class="us-field">
                                        <label class="us-label" for="us-cc-immersion-sites">已开启沉浸式增强网站</label>
                                        <textarea class="us-textarea" id="us-cc-immersion-sites">${escapeHtml(immersionList.join('\n'))}</textarea>
                                    </div>
                                    <div class="us-field">
                                        <label class="us-label" for="us-cc-auto-sites">进站自动翻译名单</label>
                                        <textarea class="us-textarea" id="us-cc-auto-sites">${escapeHtml(autoList.join('\n'))}</textarea>
                                    </div>
                                    <div class="us-field">
                                        <label class="us-label" for="us-cc-excluded-sites">生词高亮排除名单</label>
                                        <textarea class="us-textarea" id="us-cc-excluded-sites">${escapeHtml(excludedList.join('\n'))}</textarea>
                                    </div>
                                    <div>
                                        <button type="button" class="us-btn us-btn-primary" id="us-cc-save-sites">保存站点规则并立即生效</button>
                                    </div>
                                </div>
                            ` : ''}

                            ${activeCenterTab === 'ai' ? `
                                <div class="us-card">
                                    <div class="us-card-title">AI 翻译服务商与推理模式</div>
                                    <div class="us-grid">
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-provider">默认 AI 服务商</label>
                                            <select class="us-select" id="us-cc-provider">
                                                <option value="siliconflow" ${llmProvider === 'siliconflow' ? 'selected' : ''}>硅基流动 (SiliconFlow)</option>
                                                <option value="kimi_free" ${llmProvider === 'kimi_free' ? 'selected' : ''}>Kimi（网页免费版）</option>
                                            </select>
                                        </div>
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-sf-model">SiliconFlow 模型</label>
                                            <select class="us-select" id="us-cc-sf-model">
                                                ${VALID_SF_MODELS.map((m) => `<option value="${m}" ${sfModel === m ? 'selected' : ''}>${m}</option>`).join('')}
                                            </select>
                                        </div>
                                    </div>
                                    <div class="us-row">
                                        <span class="us-label">快速响应模式（关闭深度思考）</span>
                                        <input type="checkbox" id="us-cc-disable-thinking" ${disableThinking ? 'checked' : ''} />
                                    </div>
                                    <div class="us-field">
                                        <label class="us-label" for="us-cc-sf-key">SiliconFlow API Key</label>
                                        <input type="password" class="us-input" id="us-cc-sf-key" placeholder="sk-..." value="${escapeHtml(sfKey)}" />
                                    </div>
                                    <div class="us-field">
                                        <label class="us-label" for="us-cc-kimi-refresh">Kimi Refresh Token</label>
                                        <input type="password" class="us-input" id="us-cc-kimi-refresh" value="${escapeHtml(kimiRefresh)}" />
                                    </div>
                                    <div class="us-field">
                                        <label class="us-label" for="us-cc-kimi-access">Kimi Access Token</label>
                                        <input type="password" class="us-input" id="us-cc-kimi-access" value="${escapeHtml(kimiAccess)}" />
                                    </div>
                                    <div class="us-split">
                                        <button type="button" class="us-btn" id="us-cc-test-sf">测试 SiliconFlow 连通性</button>
                                        <button type="button" class="us-btn us-btn-primary" id="us-cc-save-ai">保存 AI 引擎配置</button>
                                    </div>
                                </div>
                            ` : ''}

                            ${activeCenterTab === 'vocab' ? `
                                <div class="us-card">
                                    <div class="us-row">
                                        <div class="us-card-title">本地生词本管理 (${vocabList.length} 词)</div>
                                        <button type="button" class="us-btn" id="us-cc-export-csv">导出 CSV (UTF-8)</button>
                                    </div>
                                    <input type="text" class="us-input" id="us-cc-vocab-search" placeholder="搜索单词或中文释义..." value="${escapeHtml(vocabFilterKeyword)}" />
                                    <div class="us-vocab-list">
                                        ${filteredVocab.length === 0 ? `
                                            <div style="padding:18px;text-align:center;" class="us-hint">暂无匹配生词记录</div>
                                        ` : filteredVocab.slice(0, 120).map((item) => `
                                            <div class="us-vocab-row">
                                                <div style="min-width:0;flex:1;">
                                                    <div class="us-vocab-word">${escapeHtml(item.originalWord || item.word)}</div>
                                                    <div class="us-vocab-exp">${escapeHtml(item.exp || '')}</div>
                                                </div>
                                                <div style="display:flex;gap:6px;flex-shrink:0;">
                                                    <button type="button" class="us-btn" data-speak-word="${escapeHtml(item.word)}" data-speak-lang="${escapeHtml(item.lang || '')}" title="朗读">🔊</button>
                                                    <button type="button" class="us-btn" data-del-word="${escapeHtml(item.word)}" title="移出生词本">✕</button>
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                </div>
                                <div class="us-card">
                                    <div class="us-card-title">Notion 云端生词本同步（可选）</div>
                                    <div class="us-grid">
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-notion-token">Notion Integration Token</label>
                                            <input type="password" class="us-input" id="us-cc-notion-token" placeholder="ntn_..." value="${escapeHtml(notionToken)}" />
                                        </div>
                                        <div class="us-field">
                                            <label class="us-label" for="us-cc-notion-db">Notion Database ID / 链接</label>
                                            <input type="text" class="us-input" id="us-cc-notion-db" placeholder="32 位 Database ID" value="${escapeHtml(notionDb)}" />
                                        </div>
                                    </div>
                                    <div>
                                        <button type="button" class="us-btn us-btn-primary" id="us-cc-save-notion">保存并同步 Notion</button>
                                    </div>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                </div>
            `;

            const statusEl = centerShadow.getElementById('us-cc-status');
            const setStatus = (msg) => { if (statusEl) statusEl.textContent = msg; };

            centerShadow.getElementById('us-cc-close')?.addEventListener('click', closeUserscriptControlCenter);
            centerShadow.getElementById('us-cc-backdrop')?.addEventListener('click', (e) => {
                if (e.target.id === 'us-cc-backdrop') closeUserscriptControlCenter();
            });
            centerShadow.querySelectorAll('.us-tab').forEach((tabBtn) => {
                tabBtn.addEventListener('click', () => {
                    activeCenterTab = tabBtn.getAttribute('data-tab') || 'site';
                    renderControlCenter();
                });
            });

            // Tab 1: 当前网站控制
            centerShadow.getElementById('us-cc-enable-immersion')?.addEventListener('click', () => {
                const nextImm = Array.from(new Set([...immersionList, host]));
                setStorageAndSync('lexipro_immersion_sites', nextImm);
                CONFIG.isSessionImmersionEnabled = true;
                if (!window.__lexipro_site_initialized) initSiteSpecificTranslator();
                if (typeof window.__lexipro_run_site_translation === 'function') {
                    window.__lexipro_run_site_translation();
                }
                renderControlCenter();
            });
            centerShadow.getElementById('us-cc-translate-all')?.addEventListener('click', () => {
                if (typeof window.__lexipro_run_site_translation === 'function') {
                    window.__lexipro_run_site_translation();
                }
                closeUserscriptControlCenter();
            });
            centerShadow.getElementById('us-cc-exit-immersion')?.addEventListener('click', () => {
                const nextImm = immersionList.filter((p) => p !== host);
                setStorageAndSync('lexipro_immersion_sites', nextImm);
                CONFIG.isSessionImmersionEnabled = false;
                if (typeof window.__lexipro_destroy_site_translator === 'function') {
                    window.__lexipro_destroy_site_translator();
                }
                renderControlCenter();
            });
            centerShadow.getElementById('us-cc-quick-exclude')?.addEventListener('change', (e) => {
                const next = e.target.checked
                    ? Array.from(new Set([...excludedList, host]))
                    : excludedList.filter((p) => p !== host);
                setStorageAndSync('lexipro_excluded_sites', next);
                renderControlCenter();
            });
            centerShadow.getElementById('us-cc-quick-auto')?.addEventListener('change', (e) => {
                const checked = e.target.checked;
                const nextAuto = checked
                    ? Array.from(new Set([...autoList, host]))
                    : autoList.filter((p) => p !== host);
                setStorageAndSync('lexipro_auto_translate_sites', nextAuto);
                if (checked) {
                    const nextImm = Array.from(new Set([...immersionList, host]));
                    setStorageAndSync('lexipro_immersion_sites', nextImm);
                    CONFIG.isSessionImmersionEnabled = true;
                    if (!window.__lexipro_site_initialized) initSiteSpecificTranslator();
                    if (typeof window.__lexipro_run_site_translation === 'function') {
                        window.__lexipro_run_site_translation();
                    }
                }
                renderControlCenter();
            });
            centerShadow.getElementById('us-cc-display-style')?.addEventListener('change', (e) => {
                setStorageAndSync('lexipro_site_translation_style', e.target.value);
                setStatus('已更新译文呈现样式');
            });
            centerShadow.getElementById('us-cc-skin')?.addEventListener('change', (e) => {
                setStorageAndSync('lexipro_ui_theme', normalizeUiSkin(e.target.value));
                renderControlCenter();
            });
            centerShadow.getElementById('us-cc-color-mode')?.addEventListener('change', (e) => {
                const nextMode = normalizeColorMode(e.target.value);
                setStorageAndSync('lexipro_modern_color_mode', nextMode);
                renderControlCenter();
            });
            centerShadow.getElementById('us-cc-modern-bg')?.addEventListener('change', (e) => {
                setStorageAndSync('lexipro_modern_background', normalizeModernBg(e.target.value));
                setStatus('已更新极简背景纹理');
            });
            centerShadow.querySelectorAll('.us-hl-swatch').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const nextColor = normalizeVocabHighlightColor(btn.getAttribute('data-color'));
                    setStorageAndSync('lexipro_vocab_highlight_color', nextColor);
                    renderControlCenter();
                    setStatus(nextColor === 'theme' ? '生词高亮已恢复跟随皮肤' : `生词高亮颜色已设为 ${nextColor}`);
                });
            });
            centerShadow.getElementById('us-cc-highlight-picker')?.addEventListener('change', (e) => {
                const nextColor = normalizeVocabHighlightColor(e.target.value);
                setStorageAndSync('lexipro_vocab_highlight_color', nextColor);
                renderControlCenter();
                setStatus(`生词高亮颜色已设为 ${nextColor}`);
            });
            centerShadow.getElementById('us-cc-highlight-hex')?.addEventListener('change', (e) => {
                const nextColor = normalizeVocabHighlightColor(e.target.value);
                setStorageAndSync('lexipro_vocab_highlight_color', nextColor);
                renderControlCenter();
                setStatus(nextColor === 'theme' ? '生词高亮已恢复跟随皮肤' : `生词高亮颜色已设为 ${nextColor}`);
            });

            // Tab 2: 划词与语音
            centerShadow.getElementById('us-cc-trigger-mode')?.addEventListener('change', (e) => {
                setStorageAndSync('lexipro_selection_trigger_mode', e.target.value);
                setStatus('已保存划词触发策略');
            });
            centerShadow.getElementById('us-cc-cn-mode')?.addEventListener('change', (e) => {
                setStorageAndSync('lexipro_chinese_selection_mode', e.target.value);
                setStatus('已保存中文划词过滤策略');
            });
            centerShadow.getElementById('us-cc-auto-pronounce')?.addEventListener('change', (e) => {
                setStorageAndSync('lexipro_auto_pronounce', Boolean(e.target.checked));
                setStatus(e.target.checked ? '已开启自动发音' : '已切换为点击发音');
            });
            centerShadow.getElementById('us-cc-tts-engine')?.addEventListener('change', (e) => {
                setStorageAndSync('lexipro_tts_engine', e.target.value);
                setStatus('已切换语音引擎');
            });
            centerShadow.getElementById('us-cc-local-tts-url')?.addEventListener('change', (e) => {
                setStorageAndSync('lexipro_local_tts_url', e.target.value.trim() || 'http://127.0.0.1:18080');
                setStatus('已更新本地语音服务地址');
            });

            // Tab 3: 站点规则
            centerShadow.getElementById('us-cc-save-sites')?.addEventListener('click', () => {
                const imm = normalizeDomainListText(centerShadow.getElementById('us-cc-immersion-sites')?.value);
                const auto = normalizeDomainListText(centerShadow.getElementById('us-cc-auto-sites')?.value);
                const excl = normalizeDomainListText(centerShadow.getElementById('us-cc-excluded-sites')?.value);
                setStorageAndSync('lexipro_immersion_sites', imm);
                setStorageAndSync('lexipro_auto_translate_sites', auto);
                setStorageAndSync('lexipro_excluded_sites', excl);
                setStatus('✅ 站点规则已保存并热重载');
            });

            // Tab 4: AI 翻译引擎
            centerShadow.getElementById('us-cc-test-sf')?.addEventListener('click', () => {
                const key = centerShadow.getElementById('us-cc-sf-key')?.value;
                const model = centerShadow.getElementById('us-cc-sf-model')?.value;
                testSiliconFlowInUserscript(key, model, statusEl);
            });
            centerShadow.getElementById('us-cc-save-ai')?.addEventListener('click', () => {
                const nextProv = centerShadow.getElementById('us-cc-provider')?.value || 'siliconflow';
                const nextModel = centerShadow.getElementById('us-cc-sf-model')?.value || 'Qwen/Qwen2.5-7B-Instruct';
                const nextKey = (centerShadow.getElementById('us-cc-sf-key')?.value || '').trim();
                const nextKr = (centerShadow.getElementById('us-cc-kimi-refresh')?.value || '').trim();
                const nextKa = (centerShadow.getElementById('us-cc-kimi-access')?.value || '').trim();
                const nextDisableThink = Boolean(centerShadow.getElementById('us-cc-disable-thinking')?.checked);
                setStorageAndSync('lexipro_llm_provider', nextProv);
                setStorageAndSync('lexipro_sf_model', nextModel);
                setStorageAndSync('lexipro_sf_api_key', nextKey);
                setStorageAndSync('lexipro_kimi_refresh_token', nextKr);
                setStorageAndSync('lexipro_kimi_access_token', nextKa);
                setStorageAndSync('lexipro_disable_thinking', nextDisableThink);
                setStatus('✅ AI 引擎配置已保存并生效');
            });

            // Tab 5: 生词本与 Notion
            centerShadow.getElementById('us-cc-vocab-search')?.addEventListener('input', (e) => {
                vocabFilterKeyword = e.target.value || '';
                renderControlCenter();
                const searchEl = centerShadow.getElementById('us-cc-vocab-search');
                if (searchEl) {
                    searchEl.focus();
                    searchEl.setSelectionRange(vocabFilterKeyword.length, vocabFilterKeyword.length);
                }
            });
            centerShadow.getElementById('us-cc-export-csv')?.addEventListener('click', () => {
                exportLocalVocabCsv(readLocalVocabList());
                setStatus(`✅ 已导出 ${readLocalVocabList().length} 条生词 CSV`);
            });
            centerShadow.querySelectorAll('[data-speak-word]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const w = btn.getAttribute('data-speak-word');
                    const l = btn.getAttribute('data-speak-lang') || '';
                    if (w && typeof playAudio === 'function') playAudio(w, l);
                });
            });
            centerShadow.querySelectorAll('[data-del-word]').forEach((btn) => {
                btn.addEventListener('click', async () => {
                    const w = btn.getAttribute('data-del-word');
                    if (!w) return;
                    if (typeof setVocabStarState === 'function') {
                        await setVocabStarState(w, false, w);
                    }
                    renderControlCenter();
                    setStatus(`已移出生词：${w}`);
                });
            });
            centerShadow.getElementById('us-cc-save-notion')?.addEventListener('click', () => {
                const tok = (centerShadow.getElementById('us-cc-notion-token')?.value || '').trim();
                const db = extractCleanNotionDbId(centerShadow.getElementById('us-cc-notion-db')?.value);
                setStorageAndSync('lexipro_notion_token', tok);
                setStorageAndSync('lexipro_notion_database_id', db);
                setStatus('✅ Notion 配置已保存并开始后台同步');
            });
        }

        function openUserscriptControlCenter(tab = 'site') {
            activeCenterTab = tab || 'site';
            renderControlCenter();
        }

        window.__lexipro_open_control_center = openUserscriptControlCenter;

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && centerHost) {
                closeUserscriptControlCenter();
            }
        });

        if (typeof GM_registerMenuCommand === 'function') {
            GM_registerMenuCommand('🎛️ 打开控制与设置中心', () => openUserscriptControlCenter('site'));
            GM_registerMenuCommand('🌐 开启 / 退出当前网站沉浸式翻译', () => {
                const host = window.location.hostname || '';
                const immList = Array.isArray(CONFIG.immersionSites) ? CONFIG.immersionSites : [];
                const active = Boolean(CONFIG.isSessionImmersionEnabled || isCurrentSiteImmersionEnabled());
                if (active) {
                    setStorageAndSync('lexipro_immersion_sites', immList.filter((p) => p !== host));
                    CONFIG.isSessionImmersionEnabled = false;
                    if (typeof window.__lexipro_destroy_site_translator === 'function') {
                        window.__lexipro_destroy_site_translator();
                    }
                } else {
                    if (host) setStorageAndSync('lexipro_immersion_sites', Array.from(new Set([...immList, host])));
                    CONFIG.isSessionImmersionEnabled = true;
                    if (!window.__lexipro_site_initialized) initSiteSpecificTranslator();
                    if (typeof window.__lexipro_run_site_translation === 'function') {
                        window.__lexipro_run_site_translation();
                    }
                }
            });
            GM_registerMenuCommand('🚫 排除 / 恢复当前网站生词高亮', () => {
                const host = window.location.hostname || '';
                if (!host) return;
                const excl = Array.isArray(CONFIG.excludedSites) ? CONFIG.excludedSites : [];
                const next = isCurrentSiteExcluded()
                    ? excl.filter((p) => p !== host)
                    : Array.from(new Set([...excl, host]));
                setStorageAndSync('lexipro_excluded_sites', next);
            });
            GM_registerMenuCommand('📖 生词本管理与导出 CSV', () => openUserscriptControlCenter('vocab'));
        }
    })();
