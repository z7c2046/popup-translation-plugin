/**
 * Popup Translation - Content Script (Manifest V3)
 * 全功能版：AI 划词翻译、动森 UI 弹窗、Notion 同步、生词高亮，以及 Reddit & 路透社三种样式一键翻译
 */

(function() {
    'use strict';

    if (window.top !== window.self) {
        return;
    }

    // ================= Chrome Extension Compatibility Bridge =================
    let __storageCache = {};

    function GM_getValue(key, defaultValue) {
        if (key in __storageCache) {
            return __storageCache[key];
        }
        return defaultValue;
    }

    function GM_setValue(key, value) {
        __storageCache[key] = value;
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local && typeof chrome.storage.local.set === 'function') {
            try {
                chrome.storage.local.set({ [key]: value });
            } catch (e) {}
        }
    }

    function GM_addStyle(css) {
        const style = document.createElement('style');
        style.textContent = css;
        (document.head || document.documentElement).appendChild(style);
        return style;
    }

    function GM_xmlhttpRequest(details) {
        let isAborted = false;
        const requestId = 'xhr_' + Math.random().toString(36).slice(2) + '_' + Date.now();

        const createRuntimeError = (rawMessage) => {
            const msg = String(rawMessage || '');
            const isInvalidated = /Extension context invalidated|Cannot read properties of undefined|receiving end does not exist|Could not establish connection/i.test(msg);
            const err = new Error(isInvalidated ? '扩展已更新或连接已断开，请刷新当前网页后重试' : (msg || '请求失败'));
            if (isInvalidated) {
                err.isExtensionContextInvalidated = true;
            }
            return err;
        };

        const dispatchError = (err, asyncOnly) => {
            const run = () => {
                if (isAborted || typeof details.onerror !== 'function') return;
                details.onerror(err);
            };
            if (asyncOnly) {
                Promise.resolve().then(run);
            } else {
                run();
            }
        };

        const handle = {
            abort: () => {
                if (isAborted) return;
                isAborted = true;
                if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
                    try {
                        const p = chrome.runtime.sendMessage({ type: 'GM_XHR_ABORT', requestId });
                        if (p && typeof p.catch === 'function') p.catch(() => {});
                    } catch (e) {}
                }
                if (typeof details.onabort === 'function') {
                    details.onabort();
                }
            }
        };

        if (typeof chrome === 'undefined' || !chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
            dispatchError(createRuntimeError('Extension context invalidated: chrome.runtime is unavailable'), true);
            return handle;
        }

        try {
            chrome.runtime.sendMessage({
                type: 'GM_XHR',
                details: {
                    requestId,
                    url: details.url,
                    method: details.method || 'GET',
                    headers: details.headers || {},
                    data: details.data,
                    timeout: details.timeout || 45000,
                    responseType: details.responseType
                }
            }, (res) => {
                if (isAborted) return;
                const runtimeAvailable = typeof chrome !== 'undefined' && chrome.runtime;
                const lastErr = runtimeAvailable ? chrome.runtime.lastError : null;
                if (lastErr || !res || !res.success) {
                    const rawMsg = res?.error || lastErr?.message || (!runtimeAvailable ? 'Extension context invalidated' : '请求失败');
                    dispatchError(createRuntimeError(rawMsg), false);
                    return;
                }

                const resp = res.response;
                if (typeof details.onload === 'function') {
                    details.onload(resp);
                }
            });
        } catch (err) {
            dispatchError(createRuntimeError(err?.message || 'Extension context invalidated'), true);
        }

        return handle;
    }

    // 存储变更监听与热更新支持
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName === 'local') {
                for (const [key, change] of Object.entries(changes)) {
                    __storageCache[key] = change.newValue;
                    if (typeof window !== 'undefined' && typeof window.__lexipro_onStorageChange === 'function') {
                        window.__lexipro_onStorageChange(key, change.newValue);
                    }
                }
            }
        });
    }

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local && typeof chrome.storage.local.get === 'function') {
        try {
            chrome.storage.local.get(null, (storedItems) => {
                __storageCache = storedItems || {};
                startPopupTranslation();
            });
        } catch (e) {
            startPopupTranslation();
        }
    } else {
        startPopupTranslation();
    }

    function startPopupTranslation() {


    // 阻止脚本在 iframe 内部（如 Arkose Labs 验证码、reCAPTCHA、支付框等）加载
    if (window.top !== window.self) {
        return;
    }

    const brandUrl = chrome.runtime.getURL('icons/icon128.png');

    // 迁移旧版服务商配置（若之前选了已被移除的智谱，自动重置为硅基流动）
    let initialProvider = GM_getValue('lexipro_llm_provider', 'siliconflow');
    if (initialProvider === 'zhipu') {
        initialProvider = 'siliconflow';
        GM_setValue('lexipro_llm_provider', initialProvider);
    }

    // 校验硅基流动选中的模型，若非官方免费模型或为已下线模型则回退为默认免费模型
    const VALID_SF_MODELS = [
        "Qwen/Qwen2.5-7B-Instruct",
        "Qwen/Qwen3.5-4B",
        "Qwen/Qwen3-8B",
        "THUDM/GLM-4-9B-0414"
    ];
    let initialSfModel = GM_getValue('lexipro_sf_model', "Qwen/Qwen2.5-7B-Instruct");
    if (!VALID_SF_MODELS.includes(initialSfModel)) {
        initialSfModel = "Qwen/Qwen2.5-7B-Instruct";
        GM_setValue('lexipro_sf_model', initialSfModel);
    }

    // 初始化是否关闭深度思考设置（默认关闭深度思考以保证极速翻译体验）
    let initialDisableThinking = GM_getValue('lexipro_disable_thinking', null);
    if (initialDisableThinking === null) {
        const storedKimiThinking = GM_getValue('lexipro_kimi_thinking', null);
        if (storedKimiThinking !== null) {
            initialDisableThinking = !storedKimiThinking;
        } else {
            initialDisableThinking = true;
        }
        GM_setValue('lexipro_disable_thinking', initialDisableThinking);
    } else {
        initialDisableThinking = Boolean(initialDisableThinking);
    }

    // 初始化查词自动发音设置（默认关闭自动发音，改为点击发音）
    let initialAutoPronounce = GM_getValue('lexipro_auto_pronounce', false);
    initialAutoPronounce = Boolean(initialAutoPronounce);

    // 初始化语音发音引擎配置（统一默认微软 Edge 在线神经语音，支持 Chrome 直连英/日/中发音）
    let initialTtsEngine = GM_getValue('lexipro_tts_engine', 'edge');
    if (initialTtsEngine === 'kokoro') {
        initialTtsEngine = 'edge';
    }
    if (initialTtsEngine === 'local_service' && !GM_getValue('lexipro_tts_migrated_edge_v1', false)) {
        initialTtsEngine = 'edge';
    }
    if (!['local_service', 'youdao', 'edge'].includes(initialTtsEngine)) {
        initialTtsEngine = 'edge';
    }
    let initialKokoroVoice = GM_getValue('lexipro_kokoro_voice', 'af_heart');
    let initialLocalTtsUrl = GM_getValue('lexipro_local_tts_url', 'http://127.0.0.1:18080');

    // 初始化划词触发方式与中文划词策略
    function normalizeSelectionTriggerMode(val) {
        if (val === 'hover' || val === 'direct' || val === 'alt_select') return val;
        return 'click';
    }
    function normalizeChineseSelectionMode(val) {
        if (val === 'off' || val === 'always') return val;
        return 'word_only';
    }
    let initialSelectionTriggerMode = normalizeSelectionTriggerMode(GM_getValue('lexipro_selection_trigger_mode', 'click'));
    let initialChineseSelectionMode = normalizeChineseSelectionMode(GM_getValue('lexipro_chinese_selection_mode', 'word_only'));

    // 初始化生词高亮排除名单配置（黑名单列表：处于名单中的网站不标注生词高亮）
    let initialExcludedSites = GM_getValue('lexipro_excluded_sites', []);
    if (typeof initialExcludedSites === 'string') {
        try {
            initialExcludedSites = JSON.parse(initialExcludedSites);
        } catch (e) {
            initialExcludedSites = initialExcludedSites.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
        }
    }
    if (!Array.isArray(initialExcludedSites)) {
        initialExcludedSites = [];
    }

    // 初始化进站自动翻译名单配置（白名单列表：仅在此名单中的域名进站时自动开始全页翻译，默认绝不自动翻译）
    let initialAutoTranslateSites = GM_getValue('lexipro_auto_translate_sites', []);
    if (typeof initialAutoTranslateSites === 'string') {
        try {
            initialAutoTranslateSites = JSON.parse(initialAutoTranslateSites);
        } catch (e) {
            initialAutoTranslateSites = initialAutoTranslateSites.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
        }
    }
    if (!Array.isArray(initialAutoTranslateSites)) {
        initialAutoTranslateSites = [];
    }

    // 初始化用户按需开启沉浸式翻译名单配置（白名单列表：除 Reddit 和路透社外，通用网页需按需启用沉浸式与单字点击）
    let initialImmersionSites = GM_getValue('lexipro_immersion_sites', []);
    if (typeof initialImmersionSites === 'string') {
        try {
            initialImmersionSites = JSON.parse(initialImmersionSites);
        } catch (e) {
            initialImmersionSites = initialImmersionSites.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
        }
    }
    if (!Array.isArray(initialImmersionSites)) {
        initialImmersionSites = [];
    }

    // 读取 Notion 配置与安全清理（仅清理已失效的旧版测试用硬编码 Token，绝不破坏用户填写的合法配置）
    let initialNotionToken = GM_getValue('lexipro_notion_token', '') || '';
    if (initialNotionToken === 'REDACTED_LEGACY_NOTION_TOKEN') {
        initialNotionToken = '';
        GM_setValue('lexipro_notion_token', '');
    }
    let initialNotionDbId = GM_getValue('lexipro_notion_database_id', '') || '';
    if (initialNotionDbId === '11112222333344445555666677778888' && !initialNotionToken) {
        initialNotionDbId = '';
        GM_setValue('lexipro_notion_database_id', '');
    }
    if (initialNotionDbId) {
        const m = initialNotionDbId.match(/([a-f0-9]{32})/i) || initialNotionDbId.match(/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i);
        if (m) {
            initialNotionDbId = m[1].replace(/-/g, '');
        }
    }

    const DEFAULT_SF_API_KEY = "";
    const DEFAULT_KIMI_REFRESH_TOKEN = "";
    const DEFAULT_KIMI_ACCESS_TOKEN = "";

    const rawSfApiKey = GM_getValue('lexipro_sf_api_key', null);
    let initialSfApiKey = (rawSfApiKey === null || rawSfApiKey === undefined)
        ? DEFAULT_SF_API_KEY
        : String(rawSfApiKey);

    let initialKimiRefreshToken = GM_getValue('lexipro_kimi_refresh_token', null);
    if (initialKimiRefreshToken === null || initialKimiRefreshToken === undefined) {
        initialKimiRefreshToken = DEFAULT_KIMI_REFRESH_TOKEN;
        if (initialKimiRefreshToken) {
            GM_setValue('lexipro_kimi_refresh_token', initialKimiRefreshToken);
        }
    } else {
        initialKimiRefreshToken = String(initialKimiRefreshToken);
    }

    let initialKimiAccessToken = GM_getValue('lexipro_kimi_access_token', null);
    if (initialKimiAccessToken === null || initialKimiAccessToken === undefined) {
        initialKimiAccessToken = DEFAULT_KIMI_ACCESS_TOKEN;
        if (initialKimiAccessToken) {
            GM_setValue('lexipro_kimi_access_token', initialKimiAccessToken);
        }
    } else {
        initialKimiAccessToken = String(initialKimiAccessToken);
    }

    function isChromeExtensionRuntime() {
        return typeof chrome !== 'undefined' && Boolean(chrome.runtime && chrome.runtime.id);
    }

    // ================= 配置区 =================
    const CONFIG = {
        llmProvider: initialProvider, // 当前大模型服务商：'siliconflow' 或 'kimi_free'
        disableThinking: initialDisableThinking, // 是否关闭深度思考（默认关闭，极速秒出）
        autoPronounce: initialAutoPronounce, // 查词时是否自动播放读音（默认关闭，点击发音）
        ttsEngine: initialTtsEngine, // 发音引擎：'local_service' | 'youdao' | 'kokoro' | 'edge'
        kokoroVoice: initialKokoroVoice, // Kokoro-82M 默认音色，如 'af_heart'
        localTtsUrl: initialLocalTtsUrl, // 本地原生伴侣服务地址，如 'http://127.0.0.1:18080'
        excludedSites: initialExcludedSites, // 生词高亮排除黑名单（不显示生词高亮）
        autoTranslateSites: initialAutoTranslateSites, // 进站自动翻译白名单（默认空数组，全网绝不默认自动翻译）
        immersionSites: initialImmersionSites, // 按需开启沉浸式翻译白名单
        isSessionImmersionEnabled: false, // 当前网页会话是否由用户在 Popup 中临时激活沉浸式
        llmProviders: {
            siliconflow: {
                name: '硅基流动',
                apiUrl: 'https://api.siliconflow.cn/v1/chat/completions',
                apiKey: initialSfApiKey,
                model: initialSfModel,
                supportsJsonResponse: true,
                disableThinking: initialDisableThinking
            },
            kimi_free: {
                name: 'Kimi (网页免费版)',
                refreshToken: initialKimiRefreshToken,
                accessToken: initialKimiAccessToken,
                enableThinking: !initialDisableThinking
            }
        },
        notionToken: initialNotionToken,
        notionDatabaseId: initialNotionDbId,
        highlightClass: 'notion-vocab-highlight',
        cacheTTL: 12 * 60 * 60 * 1000, // 本地缓存有效期：12小时
        defaultTriggerMode: initialSelectionTriggerMode, // 划词激活模式：'click' | 'hover' | 'direct' | 'alt_select'
        chineseSelectionMode: initialChineseSelectionMode, // 中文划词策略：'word_only' | 'always' | 'off'
    };

    // animal-island-ui「island 动森不规则有机气泡」轮廓路径（objectBoundingBox 0~1，与官方 Tooltip 一致）
    const ISLAND_CLIP_PATH = 'M0.501,0.005 L0.501,0.005 L0.523,0.005 L0.549,0.006 C0.704,0.01,0.796,0.017,0.825,0.027 L0.827,0.028 C0.872,0.045,0.939,0.044,0.978,0.17 C1,0.254,1,0.365,0.99,0.505 L0.988,0.513 C0.979,0.558,0.971,0.598,0.965,0.633 C0.956,0.689,0.979,0.77,0.964,0.865 C0.953,0.928,0.921,0.966,0.869,0.979 C0.821,0.986,0.773,0.992,0.726,0.995 L0.712,0.996 L0.694,0.997 C0.648,1,0.586,1,0.507,1 L0.501,1 L0.464,1 C0.385,1,0.325,0.998,0.283,0.995 C0.234,0.992,0.184,0.987,0.133,0.979 C0.081,0.966,0.05,0.928,0.039,0.865 C0.023,0.77,0.047,0.689,0.037,0.633 C0.031,0.595,0.023,0.552,0.013,0.505 C-0.006,0.365,-0.002,0.254,0.024,0.17 C0.064,0.045,0.13,0.045,0.174,0.028 L0.175,0.028 C0.204,0.017,0.303,0.009,0.474,0.005 L0.501,0.005';

    const SKIP_TAGS = new Set([
        'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION',
        'CODE', 'PRE', 'KBD', 'SAMP', 'NOSCRIPT', 'IFRAME',
        'SVG', 'CANVAS', 'VIDEO', 'AUDIO', 'BUTTON'
    ]);

    // 观察器引用：监控动态插入的页面内容
    let vocabObserver = null;

    // 辅助：域名匹配判断（支持主域名自动涵盖子域、去除协议/路径/端口、支持 *.domain.com 通配）
    function matchesDomainPattern(host, pat) {
        if (!host || !pat) return false;
        let cleanHost = String(host).toLowerCase().trim();
        let cleanPat = String(pat).toLowerCase().trim();
        cleanPat = cleanPat.replace(/^[a-zA-Z]+:\/\//, '').split('/')[0].split(':')[0].trim();
        if (!cleanPat) return false;
        if (cleanPat.startsWith('*.')) {
            const root = cleanPat.slice(2);
            return cleanHost === root || cleanHost.endsWith('.' + root);
        }
        return cleanHost === cleanPat || cleanHost.endsWith('.' + cleanPat);
    }

    // 判定当前网页是否处于生词高亮排除名单中（黑名单：在此名单中的域名不进行生词扫描与高亮标注）
    function isCurrentSiteExcluded() {
        try {
            const host = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
            if (!host) return false;
            const list = Array.isArray(CONFIG.excludedSites) ? CONFIG.excludedSites : [];
            return list.some(pat => matchesDomainPattern(host, pat));
        } catch (e) {
            return false;
        }
    }

    // 判定当前网页是否应该启用沉浸式双语翻译与单字点击查词（仅限 Reddit、路透社、用户白名单、会话中主动开启或正在呈现译文）
    function isCurrentSiteImmersionEnabled() {
        try {
            // 最高优先级防线：若当前网站处于排除名单中，绝对禁用沉浸式双语翻译与右下角悬浮胶囊！
            if (typeof isCurrentSiteExcluded === 'function' && isCurrentSiteExcluded()) {
                return false;
            }
            if (
                (typeof window !== 'undefined' && (window.__lexipro_site_showing_translation || window.__lexipro_site_translating)) ||
                (typeof document !== 'undefined' && (document.querySelector('[data-lexipro-site-id]') || document.querySelector('#lexipro-site-fab-root')))
            ) {
                return true;
            }
            const host = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
            if (!host) return false;
            if (host === 'reddit.com' || host.endsWith('.reddit.com') || host === 'reuters.com' || host.endsWith('.reuters.com')) {
                return true;
            }
            if (typeof CONFIG !== 'undefined' && CONFIG.isSessionImmersionEnabled) return true;
            if (typeof isCurrentSiteAutoTranslate === 'function' && isCurrentSiteAutoTranslate()) return true;
            const list = (typeof CONFIG !== 'undefined' && Array.isArray(CONFIG.immersionSites)) ? CONFIG.immersionSites : [];
            return list.some(pat => matchesDomainPattern(host, pat));
        } catch (e) {
            return false;
        }
    }

    // 判定当前网页是否处于进站自动翻译白名单中（默认绝对不自动翻译，只有用户显式添加到白名单才生效）
    function isCurrentSiteAutoTranslate() {
        try {
            if (typeof isCurrentSiteExcluded === 'function' && isCurrentSiteExcluded()) {
                return false;
            }
            const host = (window.location && window.location.hostname ? window.location.hostname : '').toLowerCase();
            if (!host) return false;
            const list = Array.isArray(CONFIG.autoTranslateSites) ? CONFIG.autoTranslateSites : [];
            return list.some(pat => matchesDomainPattern(host, pat));
        } catch (e) {
            return false;
        }
    }

    // 清除页面上现存的所有生词高亮并断开动态监听
    function clearPageHighlights() {
        if (vocabObserver) {
            try {
                vocabObserver.disconnect();
            } catch (e) {}
            vocabObserver = null;
        }
        const className = CONFIG.highlightClass || 'notion-vocab-highlight';
        const nodes = document.querySelectorAll('.' + className);
        nodes.forEach(node => {
            const parent = node.parentNode;
            if (parent) {
                parent.replaceChild(document.createTextNode(node.textContent || ''), node);
                try { parent.normalize(); } catch (e) {}
            }
        });
    }

    // 处理排除名单变更（支持热更新：专职负责生词高亮与右下角沉浸式胶囊的彻底排除）
    function handleExcludedSitesChange(newExcludedSites) {
        CONFIG.excludedSites = Array.isArray(newExcludedSites) ? newExcludedSites : [];
        const isExcluded = isCurrentSiteExcluded();
        if (isExcluded) {
            // 1. 清除页面生词高亮与动态监听
            clearPageHighlights();
            // 2. 彻底销毁并移除右下角沉浸式翻译悬浮胶囊与页面监听
            if (typeof window.__lexipro_destroy_site_translator === 'function') {
                window.__lexipro_destroy_site_translator();
            } else {
                const fabRoot = document.getElementById('lexipro-site-fab-root');
                if (fabRoot) fabRoot.remove();
            }
            CONFIG.isSessionImmersionEnabled = false;
        } else {
            // 恢复正常生词高亮（支持纯本地生词本与 Notion 云同步）
            syncVocabData();
            // 若原本配置了沉浸式翻译，重新唤醒
            if (isCurrentSiteImmersionEnabled() && !window.__lexipro_site_initialized) {
                initSiteSpecificTranslator();
            }
        }
    }

    // 缓存键名（使用 v5 确保彻底刷新旧数据结构）
    const CACHE_KEYS = {
        data: 'lexipro_notion_data_v5',
        syncTime: 'lexipro_notion_sync_time_v5',
        maxNo: 'lexipro_notion_max_no_v5',
        colName: 'lexipro_notion_no_col_name_v5'
    };

    // ================= 状态变量 =================
    let vocabMap = new Map();
    let translationCache = new Map();
    let currentText = "";
    let currentTranslatedWord = "";
    let isRequesting = false;
    let activeFetchRequest = null;
    let currentRequestId = 0;

    function abortActiveFetch() {
        if (activeFetchRequest && typeof activeFetchRequest.abort === 'function') {
            try {
                activeFetchRequest.abort();
            } catch (e) {
                // 静默忽略中断异常
            }
        }
        activeFetchRequest = null;
        isRequesting = false;
    }
    let isPinned = false;
    let isDragging = false;
    let isStarred = false;
    let dragOffsetX = 0;
    let dragOffsetY = 0;
    const POPUP_FONT_SIZE = {
        defaultValue: 15,
        min: 12,
        max: 20,
        step: 1
    };
    const storedPopupFontSize = Number(GM_getValue('lexipro_popup_font_size', POPUP_FONT_SIZE.defaultValue));
    let currentFontSize = Number.isFinite(storedPopupFontSize)
        ? Math.min(POPUP_FONT_SIZE.max, Math.max(POPUP_FONT_SIZE.min, Math.round(storedPopupFontSize)))
        : POPUP_FONT_SIZE.defaultValue;
    let isFontPopoverOpen = false;
    let currentAudio = null;
    let globalRegex = null;
    let currentSelectionFormat = null;

    let hoverTimeout = null;
    let hideTimeout = null;
    let highlightPopupHideTimeout = null;
    let triggerMode = CONFIG.defaultTriggerMode;
    let isSettingsOpen = false;

    // Notion ID 自增追踪器
    let currentMaxNo = 0;
    let noColumnName = null;

    // ================= 皮肤状态与归一化 =================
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

    const MODERN_BG_IDS = ['dots', 'grid', 'blueprint', 'dot-grid', 'diagonal', 'diamond', 'lined', 'checkers', 'staggered', 'solid'];
    function normalizeModernBg(val) {
        return MODERN_BG_IDS.includes(val) ? val : 'dots';
    }
    let currentUiSkin = normalizeUiSkin(GM_getValue('lexipro_ui_theme', 'modern'));
    let currentModernColorMode = normalizeColorMode(GM_getValue('lexipro_modern_color_mode', 'auto'));
    let currentModernBg = normalizeModernBg(GM_getValue('lexipro_modern_background', 'dots'));
    let currentAnimalColorMode = normalizeAnimalColorMode(GM_getValue('lexipro_animal_color_mode', 'light'));
    let currentVocabHighlightColor = normalizeVocabHighlightColor(GM_getValue('lexipro_vocab_highlight_color', 'theme'));
    const skinMediaQuery = (typeof window !== 'undefined' && window.matchMedia)
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    function resolveUiColorTheme(mode = currentModernColorMode) {
        if (mode === 'dark') return 'dark';
        if (mode === 'light') return 'light';
        return (skinMediaQuery && skinMediaQuery.matches) ? 'dark' : 'light';
    }

    // ================= 注入主页面高亮 CSS =================
    GM_addStyle(`
        html[data-lexipro-skin] { --pt-site-logo: url("${brandUrl}"); }
        .notion-vocab-inline-container {
            display: inline !important;
            vertical-align: baseline !important;
            line-height: inherit !important;
            white-space: inherit !important;
        }
        .${CONFIG.highlightClass} {
            display: inline !important;
            vertical-align: baseline !important;
            box-sizing: border-box !important;
            height: auto !important;
            max-height: max-content !important;
            line-height: inherit !important;
            box-decoration-break: clone;
            -webkit-box-decoration-break: clone;
            background: linear-gradient(180deg, #fffdf0, #fef3c7) !important;
            color: #78350f !important;
            border: none !important;
            border-radius: 999px;
            padding: 0 2px;
            box-shadow: inset 0 0 0 1px rgba(245, 158, 11, 0.55), inset 0 -2px 0 #d97706 !important;
            cursor: help;
            transition: background-color .18s ease, box-shadow .18s ease;
        }
        .${CONFIG.highlightClass}:hover {
            background: linear-gradient(180deg, #fef3c7, #fde68a) !important;
            box-shadow: inset 0 0 0 1px #d97706, inset 0 -2px 0 #b45309 !important;
        }
        html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .${CONFIG.highlightClass} {
            background: linear-gradient(180deg, #3a3016, #2b2310) !important;
            color: #fde047 !important;
            border: none !important;
            box-shadow: inset 0 0 0 1px rgba(250, 204, 21, 0.5), inset 0 -2px 0 #ca8a04 !important;
        }
        html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .${CONFIG.highlightClass}:hover {
            background: linear-gradient(180deg, #4a3c19, #362c12) !important;
            box-shadow: inset 0 0 0 1px #facc15, inset 0 -2px 0 #eab308 !important;
        }
        html[data-lexipro-skin="animal_island"] .${CONFIG.highlightClass} {
            background:
                radial-gradient(circle, rgba(247, 205, 103, .34) 1.5px, transparent 1.6px),
                #fff8d7 !important;
            background-size: 12px 12px !important;
            color: #725d42 !important;
            border: none !important;
            border-radius: 999px;
            padding: 0 3px;
            box-shadow: inset 0 0 0 1px rgba(247, 205, 103, .92), inset 0 -2px 0 #d4b15a !important;
        }
        html[data-lexipro-skin="mono"] .${CONFIG.highlightClass},
        html[data-lexipro-skin="mono"] .imt-word-click-active {
            background: var(--pt-tint) !important;
            color: var(--pt-accent-ink) !important;
            box-shadow: inset 0 -1px var(--pt-accent) !important;
            border: none !important;
        }
        html[data-lexipro-skin="mono"] .${CONFIG.highlightClass}:hover {
            box-shadow: inset 0 0 0 1px var(--pt-accent) !important;
        }
        /* 全局单词点击激活样式（浅青高亮背景 + 虚线下划线） */
        .imt-word-click-active {
            background: #e6f7f8 !important;
            border-bottom: 1.5px dashed #2563eb !important;
            border-radius: 4px !important;
            box-shadow: 0 0 0 2px #e6f7f8 !important;
            color: inherit !important;
            display: inline !important;
            cursor: pointer !important;
            transition: background-color 0.15s ease !important;
        }
        html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .imt-word-click-active {
            background: rgba(25, 200, 185, 0.24) !important;
            border-bottom: 1.5px dashed #60a5fa !important;
            box-shadow: 0 0 0 2px rgba(25, 200, 185, 0.18) !important;
            color: #f8fafc !important;
        }
        html[data-lexipro-skin="animal_island"] .${CONFIG.highlightClass}:hover {
            background:
                radial-gradient(circle, rgba(245, 195, 28, .42) 1.5px, transparent 1.6px),
                #ffefc2 !important;
            box-shadow: inset 0 0 0 1px #e6ba4a, inset 0 -2px 0 #c9972c !important;
        }
        html[data-lexipro-skin="animal_island"][data-lexipro-theme="dark"] .${CONFIG.highlightClass} {
            background: #3d3218 !important;
            color: #fde047 !important;
            box-shadow: inset 0 0 0 1px rgba(250, 204, 21, 0.5), inset 0 -2px 0 #ca8a04 !important;
        }
        html[data-lexipro-skin][data-lexipro-theme][data-lexipro-highlight-custom="true"] .${CONFIG.highlightClass} {
            background: var(--pt-vocab-hl-bg) !important;
            background-size: auto !important;
            color: var(--pt-vocab-hl-text) !important;
            border: none !important;
            border-radius: 999px;
            box-shadow: var(--pt-vocab-hl-shadow) !important;
        }
        html[data-lexipro-skin][data-lexipro-theme][data-lexipro-highlight-custom="true"] .${CONFIG.highlightClass}:hover {
            background: var(--pt-vocab-hl-hover-bg) !important;
            box-shadow: var(--pt-vocab-hl-hover-shadow) !important;
        }
    `);

    // ================= 构建 Shadow DOM UI =================
    const host = document.createElement('div');
    host.id = 'imt-shadow-host';
    host.style.cssText = 'position:absolute;top:0;left:0;width:100%;z-index:2147483647;pointer-events:none;';
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'closed' });

    function applyUISkin(skinOverride, colorModeOverride, animalColorOverride, modernBgOverride) {
        if (skinOverride !== undefined) currentUiSkin = normalizeUiSkin(skinOverride);
        if (colorModeOverride !== undefined) currentModernColorMode = normalizeColorMode(colorModeOverride);
        if (animalColorOverride !== undefined) currentAnimalColorMode = normalizeAnimalColorMode(animalColorOverride);
        if (modernBgOverride !== undefined) currentModernBg = normalizeModernBg(modernBgOverride);
        const resolvedTheme = currentUiSkin !== 'animal_island'
            ? resolveUiColorTheme(currentModernColorMode)
            : 'light';
        host.setAttribute('data-skin', currentUiSkin);
        host.setAttribute('data-theme', resolvedTheme);
        host.setAttribute('data-modern-bg', currentModernBg);
        if (document.documentElement) {
            document.documentElement.setAttribute('data-lexipro-skin', currentUiSkin);
            document.documentElement.setAttribute('data-lexipro-theme', resolvedTheme);
            document.documentElement.setAttribute('data-lexipro-modern-bg', currentModernBg);
        }
        const islandShapePath = shadow.querySelector('#imt-quick-tooltip .imt-island-shape path');
        if (islandShapePath) {
            if (currentUiSkin === 'animal_island') {
                islandShapePath.setAttribute('fill', resolvedTheme === 'dark' ? '#2b251e' : '#ffffff');
                islandShapePath.setAttribute('stroke', resolvedTheme === 'dark' ? '#4a3f32' : '#dcd8d1');
            } else if (currentUiSkin === 'mono') {
                islandShapePath.setAttribute('fill', 'var(--pt-float)');
                islandShapePath.setAttribute('stroke', 'var(--pt-edge)');
            } else {
                islandShapePath.setAttribute('fill', resolvedTheme === 'dark' ? '#101010' : '#FFFFFF');
                islandShapePath.setAttribute('stroke', resolvedTheme === 'dark' ? '#2D2D2D' : '#CECECE');
            }
        }
        const skinSel = shadow.querySelector('#imt-skin-select');
        if (skinSel && skinSel.value !== currentUiSkin) skinSel.value = currentUiSkin;
        const colorGroup = shadow.querySelector('#imt-color-mode-group');
        if (colorGroup) colorGroup.style.display = currentUiSkin !== 'animal_island' ? 'block' : 'none';
        const animalColorGroup = shadow.querySelector('#imt-animal-color-group');
        if (animalColorGroup) animalColorGroup.style.display = 'none';
        const colorSel = shadow.querySelector('#imt-color-mode-select');
        if (colorSel && colorSel.value !== currentModernColorMode) colorSel.value = currentModernColorMode;
        const animalColorSel = shadow.querySelector('#imt-animal-color-select');
        if (animalColorSel && animalColorSel.value !== currentAnimalColorMode) animalColorSel.value = currentAnimalColorMode;
        const modernBgGroup = shadow.querySelector('#imt-modern-bg-group');
        if (modernBgGroup) modernBgGroup.style.display = currentUiSkin !== 'animal_island' ? 'block' : 'none';
        const modernBgSel = shadow.querySelector('#imt-modern-bg-select');
        if (modernBgSel && modernBgSel.value !== currentModernBg) modernBgSel.value = currentModernBg;
        if (typeof window !== 'undefined' && typeof window.__lexipro_sync_site_theme === 'function') {
            window.__lexipro_sync_site_theme(currentUiSkin);
        }
        applyVocabHighlightColor(undefined, resolvedTheme);
    }

    function applyVocabHighlightColor(colorOverride, resolvedThemeOverride) {
        if (colorOverride !== undefined) {
            currentVocabHighlightColor = normalizeVocabHighlightColor(colorOverride);
        }
        const resolvedTheme = resolvedThemeOverride || (
            currentUiSkin !== 'animal_island'
                ? resolveUiColorTheme(currentModernColorMode)
                : 'light'
        );
        const rootEl = document.documentElement;
        if (rootEl) {
            const palette = buildVocabHighlightPalette(currentVocabHighlightColor, resolvedTheme === 'dark');
            if (!palette) {
                rootEl.removeAttribute('data-lexipro-highlight-custom');
                rootEl.style.removeProperty('--pt-vocab-hl-bg');
                rootEl.style.removeProperty('--pt-vocab-hl-hover-bg');
                rootEl.style.removeProperty('--pt-vocab-hl-text');
                rootEl.style.removeProperty('--pt-vocab-hl-shadow');
                rootEl.style.removeProperty('--pt-vocab-hl-hover-shadow');
            } else {
                rootEl.setAttribute('data-lexipro-highlight-custom', 'true');
                rootEl.style.setProperty('--pt-vocab-hl-bg', palette.bg);
                rootEl.style.setProperty('--pt-vocab-hl-hover-bg', palette.hoverBg);
                rootEl.style.setProperty('--pt-vocab-hl-text', palette.text);
                rootEl.style.setProperty('--pt-vocab-hl-shadow', palette.shadow);
                rootEl.style.setProperty('--pt-vocab-hl-hover-shadow', palette.hoverShadow);
            }
        }
        const pickerEl = shadow.querySelector('#imt-highlight-color-picker');
        if (pickerEl) {
            const fallbackPickerHex = currentVocabHighlightColor === 'theme' ? '#F59E0B' : currentVocabHighlightColor;
            if (pickerEl.value.toUpperCase() !== fallbackPickerHex) pickerEl.value = fallbackPickerHex;
        }
        const badgeEl = shadow.querySelector('#imt-highlight-color-badge');
        if (badgeEl) {
            const preset = VOCAB_HIGHLIGHT_PRESETS.find(p => p.id === currentVocabHighlightColor);
            badgeEl.textContent = preset ? preset.label : currentVocabHighlightColor;
        }
        shadow.querySelectorAll('.imt-hl-swatch').forEach((btn) => {
            const active = btn.dataset.color === currentVocabHighlightColor;
            btn.classList.toggle('is-selected', active);
            btn.setAttribute('aria-checked', active ? 'true' : 'false');
        });
    }

    applyUISkin();
    skinMediaQuery?.addEventListener?.('change', () => {
        if (currentUiSkin !== 'animal_island' && currentModernColorMode === 'auto') {
            applyUISkin();
        }
    });

    // 完整展开的 CSS 样式表，不再进行任何压缩
    const style = document.createElement('style');
    style.textContent = `
        /* Animal Island UI inspired styling: https://github.com/guokaigdg/animal-island-ui */
        :host {
            --aiu-bg: #f8f8f0;
            --aiu-card: #ffffff;
            --aiu-card-soft: #ffffff;
            --aiu-text: #794f27;
            --aiu-text-soft: #6B5B47;
            --aiu-primary: #0F766E;
            --aiu-primary-dark: #0B5C55;
            --aiu-primary-soft: #e8faf5;
            --aiu-yellow: #f7cd67;
            --aiu-yellow-dark: #d6a943;
            --aiu-border: #dcd8d1;
            --aiu-shadow: rgba(114, 93, 66, .23);
            --aiu-green: #6fba2c;
            --aiu-red: #ef746f;
            --aiu-radius: 24px;
            --aiu-font: "Nunito", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif;
        }

        *,
        *::before,
        *::after {
            box-sizing: border-box;
        }

        #imt-dot {
            position: absolute;
            width: 18px;
            height: 18px;
            background:
                radial-gradient(circle at 34% 28%, rgba(255, 255, 255, .9) 0 3px, transparent 4px),
                linear-gradient(180deg, #26d9c6, var(--aiu-primary));
            border: 3px solid #ffffff;
            border-radius: 50%;
            box-shadow:
                0 4px 0 var(--aiu-primary-dark),
                0 8px 16px rgba(18, 169, 157, .26);
            cursor: pointer;
            pointer-events: auto;
            display: none;
            transform: translate(4px, 4px);
            transition: transform .15s ease, box-shadow .15s ease, opacity .15s ease;
            z-index: 2147483647;
        }

        #imt-dot:hover {
            transform: translate(4px, 2px) scale(1.08);
            box-shadow:
                0 5px 0 var(--aiu-primary-dark),
                0 12px 24px rgba(18, 169, 157, .34);
        }

        #imt-dot::before {
            content: '';
            position: absolute;
            top: -13px;
            right: -13px;
            bottom: -13px;
            left: -13px;
            background: transparent;
            border-radius: 50%;
        }

        /* 点击小圆点消失：泡泡破裂——六颗水珠从中心同步迸射并整体淡出（无残留中心实心圆） */
        .imt-splash {
            position: absolute;
            width: 8px;
            height: 8px;
            margin: -4px 0 0 -4px;
            background: transparent;
            border-radius: 50%;
            pointer-events: none;
            z-index: 2147483647;
            transform: translate3d(0, 0, 0);
            animation: animal-cbx-splash .42s ease-out forwards;
        }

        /* 关键：不使用任何中心填充，只靠 6 个 box-shadow 水珠；它们共用同一元素的
           opacity，因此一起迸射、一起淡出，不会出现“中心蓝圆最后才消失”的不协调。 */
        @keyframes animal-cbx-splash {
            0% {
                opacity: 1;
                box-shadow:
                    0 -3px 0 0 var(--aiu-primary),
                    3px -2px 0 0 var(--aiu-primary),
                    3px 2px 0 0 var(--aiu-primary),
                    0 3px 0 0 var(--aiu-primary),
                    -3px 2px 0 0 var(--aiu-primary),
                    -3px -2px 0 0 var(--aiu-primary);
            }
            70% {
                opacity: .5;
            }
            100% {
                opacity: 0;
                box-shadow:
                    0 -24px 0 -1px var(--aiu-primary),
                    21px -12px 0 -1px var(--aiu-primary),
                    21px 12px 0 -1px var(--aiu-primary),
                    0 24px 0 -1px var(--aiu-primary),
                    -21px 12px 0 -1px var(--aiu-primary),
                    -21px -12px 0 -1px var(--aiu-primary);
            }
        }

        #imt-tooltip,
        #imt-quick-tooltip {
            background:
                radial-gradient(circle, rgba(216, 200, 171, .42) 1.2px, transparent 1.4px),
                linear-gradient(180deg, var(--aiu-card-soft), var(--aiu-card));
            background-size: 16px 16px, auto;
            border: 2px solid var(--aiu-border);
            border-radius: var(--aiu-radius);
            box-shadow:
                0 3px 0 #bdae9d,
                0 14px 30px var(--aiu-shadow);
            color: var(--aiu-text);
            font-family: var(--aiu-font);
            pointer-events: auto;
            opacity: 0;
            transition: opacity .15s ease-in-out, transform .15s ease-in-out;
            overflow: hidden;
            z-index: 2147483647;
        }

        #imt-tooltip {
            position: absolute;
            width: 392px;
            min-width: 280px;
            max-width: calc(100vw - 16px);
            min-height: 112px;
            max-height: calc(100vh - 16px);
            display: none;
            flex-direction: column;
            resize: both;
            transition: opacity .15s ease-in-out, transform .15s ease-in-out;
        }

        .imt-action-btn svg,
        .imt-speaker svg,
        .imt-capsule-icon svg {
            display: block;
            flex-shrink: 0;
            pointer-events: none;
        }

        .imt-brief-subhint {
            display: flex;
            align-items: center;
            gap: 6px;
            margin-top: 10px;
            padding-top: 8px;
            border-top: 1px dashed rgba(148, 163, 184, 0.35);
            font-size: 12px;
            color: var(--aiu-text-soft);
        }

        .imt-error-guide-card {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 10px;
            font-size: 13.5px;
            line-height: 1.55;
        }

        .imt-error-guide-btn {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 6px 12px;
            border-radius: 9px;
            border: 1px solid var(--aiu-primary);
            background: var(--aiu-primary-soft);
            color: var(--aiu-primary-dark);
            font-family: inherit;
            font-size: 12.5px;
            font-weight: 700;
            cursor: pointer;
            transition: transform 0.12s ease, filter 0.15s ease;
        }

        .imt-error-guide-btn:hover {
            filter: brightness(0.97);
            transform: translateY(-1px);
        }

        #imt-tooltip.imt-fixed-mode {
            position: fixed !important;
            box-shadow:
                0 3px 0 #9f8d78,
                0 20px 42px rgba(114, 93, 66, .28);
        }

        #imt-quick-tooltip {
            position: absolute;
            width: 336px;
            min-width: 236px;
            max-width: min(380px, calc(100vw - 16px));
            display: none;
        }

        #imt-tooltip::before,
        #imt-quick-tooltip::before {
            display: none;
        }

        #imt-tooltip::after {
            content: '';
            position: absolute;
            top: 15px;
            left: 18px;
            width: 12px;
            height: 19px;
            background: linear-gradient(180deg, #89d14f, var(--aiu-green));
            border: 1px solid rgba(80, 132, 42, .4);
            border-radius: 100% 0 100% 0;
            transform: rotate(-28deg);
            box-shadow: 0 2px 0 rgba(80, 132, 42, .25);
            pointer-events: none;
            z-index: 2;
        }

        #imt-tooltip > *,
        #imt-quick-tooltip > * {
            position: relative;
            z-index: 1;
        }

        #imt-header,
        #imt-quick-header {
            display: flex;
            align-items: center;
            background: #f8f8f0;
            border-bottom: 1.5px solid #e8e2d6;
            color: var(--aiu-text);
            user-select: none;
        }

        #imt-header {
            justify-content: space-between;
            padding: 10px 12px 10px 40px;
            border-radius: 0;
            cursor: move;
        }

        #imt-quick-header {
            justify-content: flex-end;
            padding: 8px 10px;
        }

        /* 极速模式下隐藏高级工具栏 */
        #imt-tooltip.quick-mode .imt-drag-indicator,
        #imt-tooltip.quick-mode .imt-adv-only {
            display: none !important;
        }

        #imt-tooltip.quick-mode #imt-header {
            cursor: default;
            justify-content: flex-end;
            padding-left: 12px;
        }

        .imt-drag-indicator {
            color: var(--aiu-text);
            font-size: 12px;
            font-weight: 900;
            letter-spacing: 0;
            opacity: .82;
            text-shadow: 0 1px 0 rgba(255, 255, 255, .65);
        }

        .imt-header-actions {
            display: flex;
            gap: 7px;
            align-items: center;
        }

        .imt-header-actions > .imt-adv-only[style] {
            width: 2px !important;
            height: 20px !important;
            margin: 0 1px !important;
            background: rgba(114, 93, 66, .18) !important;
            border-radius: 999px;
            box-shadow: 1px 0 0 rgba(255, 255, 255, .45);
        }

        .imt-action-btn {
            width: 31px;
            height: 31px;
            min-width: 31px;
            padding: 0;
            border: 1px solid var(--aiu-border);
            border-bottom-width: 3px;
            border-radius: 999px;
            background: #ffffff;
            box-shadow: 0 2px 0 rgba(114, 93, 66, .16);
            color: var(--aiu-text);
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            font-weight: 900;
            line-height: 1;
            opacity: 1;
            transition: transform .12s ease, box-shadow .12s ease, background .12s ease, border-color .12s ease, color .12s ease;
        }

        .imt-action-btn:hover {
            background: linear-gradient(180deg, #effdf8, var(--aiu-primary-soft));
            border-color: #82d5bb;
            color: #096D67;
            transform: translateY(-1px);
            box-shadow: 0 4px 0 rgba(18, 169, 157, .28);
        }

        .imt-action-btn:active {
            transform: translateY(2px);
            border-bottom-width: 1px;
            box-shadow: 0 1px 0 rgba(114, 93, 66, .12);
        }

        .imt-action-btn.imt-disabled {
            cursor: not-allowed;
            opacity: .42;
            pointer-events: none;
        }

        #imt-font-menu-btn {
            font-size: 12px;
            letter-spacing: -.04em;
        }

        #imt-font-popover {
            position: absolute;
            top: 48px;
            right: 12px;
            z-index: 2147483647;
            display: none;
            width: 216px;
            padding: 12px 14px;
            border: 2px solid var(--aiu-border);
            border-radius: 20px;
            background:
                radial-gradient(circle, rgba(216, 200, 171, .3) 1.2px, transparent 1.4px),
                linear-gradient(180deg, var(--aiu-card-soft), var(--aiu-card));
            background-size: 14px 14px, auto;
            box-shadow:
                0 6px 0 #bdae9d,
                0 14px 28px var(--aiu-shadow);
            color: var(--aiu-text);
            font-family: var(--aiu-font);
            font-size: 12px;
            font-weight: 800;
            line-height: 1.5;
            letter-spacing: .01em;
            pointer-events: auto;
        }

        #imt-font-popover.imt-open {
            display: block;
        }

        .imt-font-popover-title {
            margin-bottom: 10px;
            color: var(--aiu-text);
            font-size: 12px;
            font-weight: 950;
            letter-spacing: .02em;
            text-align: center;
        }

        .imt-font-popover-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }

        .imt-font-step-btn,
        #imt-font-reset-btn {
            appearance: none;
            border: 1px solid var(--aiu-border);
            border-bottom-width: 3px;
            border-radius: 999px;
            background: #ffffff;
            box-shadow: 0 2px 0 rgba(114, 93, 66, .16);
            color: var(--aiu-text);
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-family: var(--aiu-font);
            font-weight: 900;
            line-height: 1;
            opacity: 1;
            transition: transform .12s ease, box-shadow .12s ease, background .12s ease, border-color .12s ease, color .12s ease;
        }

        .imt-font-step-btn {
            width: 31px;
            height: 31px;
            min-width: 31px;
            padding: 0;
            font-size: 14px;
        }

        .imt-font-step-btn:hover:not(:disabled):not(.imt-disabled),
        #imt-font-reset-btn:hover:not(:disabled):not(.imt-disabled) {
            background: linear-gradient(180deg, #effdf8, var(--aiu-primary-soft));
            border-color: #82d5bb;
            color: #096D67;
            transform: translateY(-1px);
            box-shadow: 0 4px 0 rgba(18, 169, 157, .28);
        }

        .imt-font-step-btn:active:not(:disabled):not(.imt-disabled),
        #imt-font-reset-btn:active:not(:disabled):not(.imt-disabled) {
            transform: translateY(2px);
            border-bottom-width: 1px;
            box-shadow: 0 1px 0 rgba(114, 93, 66, .12);
        }

        .imt-font-step-btn:focus-visible,
        #imt-font-reset-btn:focus-visible {
            outline: 2px solid var(--aiu-primary);
            outline-offset: 2px;
        }

        .imt-font-step-btn.imt-disabled,
        .imt-font-step-btn:disabled,
        #imt-font-reset-btn.imt-disabled,
        #imt-font-reset-btn:disabled {
            cursor: not-allowed;
            opacity: .42;
            pointer-events: none;
            transform: none;
            box-shadow: 0 1px 0 rgba(114, 93, 66, .08);
            border-bottom-width: 1px;
        }

        #imt-font-value {
            flex: 1;
            min-width: 0;
            color: var(--aiu-text);
            font-size: 14px;
            font-weight: 950;
            text-align: center;
            white-space: nowrap;
        }

        #imt-font-reset-btn {
            width: 100%;
            height: 31px;
            margin-top: 10px;
            padding: 0 12px;
            font-size: 12px;
        }

        #imt-star-btn,
        #imt-quick-star-btn {
            font-size: 16px;
        }

        #imt-ai-btn,
        #imt-quick-ai-btn {
            font-size: 14px;
        }

        .imt-pinned {
            color: #fff !important;
            opacity: 1 !important;
            background: var(--imt-pinned-bg, linear-gradient(180deg, #115E59, #0F766E)) !important;
            border-color: var(--imt-pinned-edge, var(--aiu-primary-dark)) !important;
            box-shadow: var(--imt-pinned-shadow, 0 3px 0 #0B5C55) !important;
        }

        #imt-content,
        #imt-settings {
            color: var(--aiu-text);
            font-family: var(--aiu-font);
            font-size: var(--imt-popup-font-size, 15px);
            font-weight: 500;
            line-height: 1.65;
            overflow-y: auto;
            border-radius: 0 0 22px 22px;
            flex: 1;
            padding: 15px 18px 18px;
        }

        #imt-quick-tooltip .imt-quick-content {
            color: var(--aiu-text);
            font-family: var(--aiu-font);
            font-size: 14.5px;
            font-weight: 500;
            line-height: 1.65;
            overflow-y: auto;
        }

        #imt-quick-tooltip .imt-quick-content {
            max-height: 350px;
            padding: 14px 16px 17px;
        }

        .imt-loading {
            display: flex;
            align-items: center;
            gap: 9px;
            color: var(--aiu-text-soft);
            font-weight: 800;
        }

        .imt-spinner {
            width: 16px;
            height: 16px;
            border: 3px solid rgba(216, 200, 171, .7);
            border-top: 3px solid var(--aiu-primary);
            border-radius: 50%;
            animation: imt-spin .8s linear infinite;
        }

        @keyframes imt-spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }

        .imt-word-title {
            color: var(--aiu-text);
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 4px;
            font-size: 1.28em;
            font-weight: 950;
            line-height: 1.25;
            margin-bottom: 8px;
        }

        .imt-word-title::before {
            content: '';
            width: 11px;
            height: 18px;
            flex: 0 0 auto;
            margin-right: 4px;
            background: linear-gradient(180deg, #89d14f, var(--aiu-green));
            border: 1px solid rgba(80, 132, 42, .36);
            border-radius: 100% 0 100% 0;
            box-shadow: 0 2px 0 rgba(80, 132, 42, .22);
            transform: rotate(-28deg);
        }

        .imt-phonetic {
            color: var(--aiu-text-soft);
            font-size: .9em;
            font-weight: 800;
            margin-left: 6px;
        }

        .imt-etymology {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            margin: 2px 0 8px;
            padding: 3px 10px;
            border-radius: 999px;
            background: rgba(25, 200, 185, 0.12);
            border: 1px solid rgba(25, 200, 185, 0.28);
            color: var(--aiu-text-soft, #5a4a38);
            font-size: 12px;
            line-height: 1.4;
        }

        .imt-etymology-label {
            font-weight: 700;
            opacity: 0.85;
        }

        .imt-etymology-text {
            font-weight: 600;
        }

        .imt-speaker {
            width: 28px;
            height: 28px;
            padding: 0;
            margin-left: 8px;
            border: 1px solid #82d5bb;
            border-bottom-width: 3px;
            border-radius: 999px;
            background: linear-gradient(180deg, #f5fffb, var(--aiu-primary-soft));
            box-shadow: 0 2px 0 rgba(18, 169, 157, .16);
            color: #096D67;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            line-height: 1;
            opacity: 1;
            transition: transform .12s ease, box-shadow .12s ease, background .12s ease, border-color .12s ease, color .12s ease;
            user-select: none;
        }

        @keyframes imt-speaker-reveal {
            0% {
                opacity: 0;
                transform: scale(0.35);
            }
            100% {
                opacity: 1;
                transform: scale(1);
            }
        }

        .imt-speaker.imt-speaker-pending,
        .imt-speaker.imt-ex-speaker.imt-speaker-pending {
            opacity: 0;
            transform: scale(0.35);
            pointer-events: none;
            transition: none;
        }

        .imt-speaker.imt-speaker-visible {
            opacity: 1;
            pointer-events: auto;
            animation: imt-speaker-reveal .22s cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        .imt-speaker:hover {
            background: linear-gradient(180deg, #e7fcf5, #cef7eb);
            border-color: #4cc2ad;
            color: #075954;
            transform: translateY(-1px);
            box-shadow: 0 4px 0 rgba(18, 169, 157, .28);
        }

        .imt-speaker:active {
            transform: translateY(2px);
            border-bottom-width: 1px;
            box-shadow: 0 1px 0 rgba(18, 169, 157, .12);
        }

        .imt-quick-exp {
            color: var(--aiu-text);
            font-size: 1.06em;
            font-weight: 800;
            line-height: 1.55;
            margin-top: 8px;
        }

        .imt-section {
            border-top: 2px dashed rgba(216, 200, 171, .9);
            margin-top: 12px;
            padding-top: 12px;
        }

        .imt-pos {
            display: inline-flex;
            align-items: center;
            min-height: 23px;
            padding: 2px 9px 3px;
            margin-right: 7px;
            border-radius: 999px;
            background: linear-gradient(180deg, #115E59, #0F766E);
            box-shadow: 0 2px 0 var(--aiu-primary-dark);
            color: #fff;
            font-size: .82em;
            font-weight: 950;
        }

        .imt-meaning {
            color: var(--aiu-text);
            font-weight: 900;
        }

        .imt-example {
            margin-top: 10px;
            padding: 10px 12px;
            border: 2px dashed #dcd8d1;
            border-radius: 17px;
            background: #f8f8f0;
            box-shadow: none;
            font-size: .93em;
            font-weight: 500;
        }

        .imt-example strong,
        .imt-meta strong {
            color: var(--aiu-text);
            font-weight: 700;
        }

        .imt-example-item {
            display: flex;
            align-items: flex-start;
            gap: 6px;
            margin-top: 8px;
        }

        .imt-example-num {
            flex-shrink: 0;
            min-width: 15px;
            color: var(--aiu-text);
            font-weight: 800;
            line-height: 1.5;
            user-select: none;
        }

        .imt-example-body {
            flex: 1;
            min-width: 0;
        }

        .imt-ex-src {
            color: var(--aiu-text);
            line-height: 1.5;
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 6px;
            margin-top: 0;
        }

        .imt-ex-text {
            flex: 1;
            min-width: 0;
            word-break: break-word;
        }

        .imt-speaker.imt-ex-speaker {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            width: 24px;
            height: 24px;
            padding: 0;
            margin-left: 4px;
            font-size: 12px;
            line-height: 1;
            border: 1px solid #82d5bb;
            border-bottom-width: 3px;
            border-radius: 999px;
            background: linear-gradient(180deg, #f5fffb, var(--aiu-primary-soft));
            box-shadow: 0 2px 0 rgba(18, 169, 157, .16);
            color: #096D67;
            cursor: pointer;
            user-select: none;
            opacity: 1;
            transition: transform .12s ease, box-shadow .12s ease, background .12s ease, border-color .12s ease, color .12s ease;
        }

        .imt-speaker.imt-ex-speaker:hover {
            background: linear-gradient(180deg, #e7fcf5, #cef7eb);
            border-color: #4cc2ad;
            color: #075954;
            transform: translateY(-1px);
            box-shadow: 0 4px 0 rgba(18, 169, 157, .28);
        }

        .imt-speaker.imt-ex-speaker:active {
            transform: translateY(2px);
            border-bottom-width: 1px;
            box-shadow: 0 1px 0 rgba(18, 169, 157, .12);
        }

        .imt-ex-tgt {
            color: var(--aiu-text-soft);
            margin-top: 3px;
            line-height: 1.45;
            word-break: break-word;
            padding-left: 0;
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 6px;
        }

        .imt-meta {
            color: var(--aiu-text);
            margin-top: 10px;
            font-size: .92em;
            font-weight: 500;
        }

        .imt-code {
            display: inline-block;
            padding: 3px 9px;
            margin: 3px 3px 2px;
            border: 1px solid #82d5bb;
            border-bottom: 3px solid #60bba5;
            border-radius: 999px;
            background: var(--aiu-primary-soft);
            color: #0b8079;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Microsoft YaHei UI", "Microsoft YaHei", monospace;
            font-weight: 600;
        }

        .imt-translation {
            min-height: 35px;
            color: var(--aiu-text);
            font-size: inherit;
            font-weight: 650;
            line-height: 1.65;
            margin-bottom: 8px;
            white-space: pre-wrap;
        }

        .imt-preserved-list {
            padding-left: 1.2em;
            margin-top: 0;
        }

        .imt-preserved-list li,
        .imt-preserved-line,
        .imt-preserved-paragraph,
        .imt-preserved-heading {
            margin-bottom: .75em;
        }

        .imt-preserved-list li,
        .imt-preserved-list-item {
            font-weight: 700;
        }

        .imt-preserved-heading {
            color: var(--aiu-text);
            font-size: inherit;
            font-weight: 800;
            line-height: 1.65;
        }

        #imt-content::-webkit-scrollbar,
        #imt-settings::-webkit-scrollbar,
        #imt-quick-tooltip .imt-quick-content::-webkit-scrollbar {
            width: 8px;
        }

        #imt-content::-webkit-scrollbar-track,
        #imt-settings::-webkit-scrollbar-track,
        #imt-quick-tooltip .imt-quick-content::-webkit-scrollbar-track {
            background: rgba(248, 248, 240, .8);
            border-radius: 999px;
        }

        #imt-content::-webkit-scrollbar-thumb,
        #imt-settings::-webkit-scrollbar-thumb,
        #imt-quick-tooltip .imt-quick-content::-webkit-scrollbar-thumb {
            background: #d7c7aa;
            border: 2px solid #ffffff;
            border-radius: 999px;
        }

        #imt-input-loading {
            position: absolute;
            padding: 7px 13px 8px;
            border: 2px solid #ffffff;
            border-bottom: 4px solid var(--aiu-primary-dark);
            border-radius: 999px;
            background:
                radial-gradient(circle, rgba(255, 255, 255, .35) 1.2px, transparent 1.4px),
                linear-gradient(180deg, #26d9c6, var(--aiu-primary));
            background-size: 12px 12px, auto;
            box-shadow:
                0 4px 0 rgba(18, 169, 157, .42),
                0 12px 22px rgba(18, 169, 157, .22);
            color: #fff;
            pointer-events: none;
            z-index: 2147483647;
            display: none;
            align-items: center;
            gap: 7px;
            transition: opacity .15s ease-in-out;
            opacity: 0;
            font-family: var(--aiu-font);
            font-size: 12px;
            font-weight: 950;
            text-shadow: 0 1px 0 rgba(0, 0, 0, .12);
        }

        #imt-input-loading .imt-mini-spinner {
            width: 13px;
            height: 13px;
            border: 2px solid rgba(255, 255, 255, .45);
            border-top: 2px solid #fff;
            border-radius: 50%;
            animation: imt-spin .75s linear infinite;
        }

        /* ===== 生词高亮悬停：动森 island 不规则有机气泡 ===== */
        /* 把生词速查弹窗改造成 island 气泡：取消矩形卡片外观，改由 SVG 沿有机轮廓填充 + 描边 */
        #imt-quick-tooltip {
            background: transparent;
            border: none;
            box-shadow: none;
            overflow: visible;
            width: max-content;
            min-width: 0;
            max-width: min(320px, calc(100vw - 16px));
            filter: drop-shadow(0 6px 16px rgba(121, 79, 39, .18));
        }

        #imt-quick-tooltip::before {
            display: none !important;
        }

        .imt-island-shape {
            position: absolute !important;
            inset: -1px;
            width: calc(100% + 2px);
            height: calc(100% + 2px);
            display: block;
            pointer-events: none;
            z-index: 0 !important;
        }

        #imt-quick-tooltip .imt-island-shape path {
            fill: #ffffff;
            stroke: #dcd8d1;
        }

        .imt-island-content {
            position: relative;
            z-index: 1;
            padding: 16px 24px 17px;
        }

        #imt-quick-tooltip #imt-quick-header {
            background: none;
            border-bottom: none;
            padding: 0 0 6px;
            justify-content: flex-end;
        }

        #imt-quick-tooltip .imt-quick-content {
            max-height: 320px;
            padding: 0;
        }

        /* island 菱形指向箭头（有边框样式，方向随气泡上下翻转） */
        .imt-island-arrow {
            position: absolute !important;
            width: 10px;
            height: 10px;
            background: #ffffff;
            border-radius: 2px;
            z-index: 2 !important;
            pointer-events: none;
        }

        #imt-quick-tooltip:not(.imt-flip-up) .imt-island-arrow {
            top: -5px;
            left: 28px;
            transform: rotate(45deg);
            border-top: 2px solid #dcd8d1;
            border-left: 2px solid #dcd8d1;
        }

        #imt-quick-tooltip.imt-flip-up .imt-island-arrow {
            bottom: -5px;
            left: 28px;
            transform: rotate(45deg);
            border-right: 2px solid #dcd8d1;
            border-bottom: 2px solid #dcd8d1;
        }

        /* ===== Settings Panel styles ===== */
        .imt-settings-panel {
            display: flex;
            flex-direction: column;
            gap: 12px;
            padding: 4px;
        }
        .imt-settings-title {
            font-size: 1.1em;
            font-weight: 950;
            color: var(--aiu-text);
            border-bottom: 2px dashed rgba(216, 200, 171, .9);
            padding-bottom: 8px;
            margin-bottom: 4px;
        }
        .imt-settings-group {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .imt-settings-group label {
            font-size: .9em;
            font-weight: 800;
            color: var(--aiu-text-soft);
        }
        .imt-settings-panel .form-input {
            width: 100%;
            background: var(--aiu-card-soft);
            border: 2px solid var(--aiu-border);
            border-radius: 12px;
            padding: 8px 12px;
            color: var(--aiu-text);
            font-family: var(--aiu-font);
            font-size: .97em;
            font-weight: 700;
            outline: none;
            box-shadow: inset 0 1px 3px rgba(0,0,0,0.05);
            transition: border-color 0.2s, box-shadow 0.2s;
        }
        .imt-settings-panel select.form-input {
            appearance: none;
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%239b8567' stroke-width='2.5'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='M19.5 8.25l-7.5 7.5-7.5-7.5' /%3E%3C/svg%3E");
            background-repeat: no-repeat;
            background-position: right 12px center;
            background-size: 14px;
            padding-right: 36px;
        }
        .imt-settings-panel .form-input:focus {
            border-color: var(--aiu-primary);
            box-shadow: 0 0 0 3px rgba(25, 200, 185, 0.15);
        }
        .imt-token-input-wrapper {
            position: relative;
            display: flex;
            align-items: center;
        }
        .imt-token-input-wrapper input {
            padding-right: 38px;
        }
        .imt-token-toggle-btn {
            position: absolute;
            right: 8px;
            top: 50%;
            transform: translateY(-50%);
            background: none;
            border: none;
            cursor: pointer;
            font-size: 1.1em;
            opacity: 0.65;
            transition: opacity 0.2s, transform 0.15s;
            padding: 2px 4px;
            user-select: none;
        }
        .imt-token-toggle-btn:hover {
            opacity: 1;
            transform: translateY(-50%) scale(1.1);
        }
        .imt-settings-switch-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 14px;
        }

        .imt-settings-switch-copy {
            min-width: 0;
        }

        .imt-settings-switch-copy label {
            display: block;
            cursor: pointer;
            margin-bottom: 3px;
        }

        .imt-hl-color-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }

        .imt-hl-color-badge {
            font-size: 12px;
            font-weight: 700;
            padding: 2px 9px;
            border-radius: 999px;
            border: 1px solid var(--aiu-border);
            background: var(--aiu-card-soft);
            color: var(--aiu-text-soft);
            font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
        }

        .imt-hl-color-row {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
        }

        .imt-hl-swatch {
            min-width: 28px;
            width: 28px;
            height: 28px;
            border-radius: 999px;
            border: 2px solid var(--aiu-border);
            padding: 0;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            background: var(--aiu-card-soft);
            color: var(--aiu-text);
            font-family: inherit;
            font-size: 12px;
            font-weight: 700;
            transition: transform 0.12s ease, box-shadow 0.15s ease, border-color 0.15s ease;
        }

        .imt-hl-swatch[data-color="theme"] {
            width: auto;
            padding: 0 10px;
        }

        .imt-hl-swatch:hover {
            transform: translateY(-1px);
        }

        .imt-hl-swatch.is-selected {
            border-color: var(--aiu-primary);
            box-shadow: 0 0 0 2px var(--aiu-primary-soft);
        }

        .imt-hl-picker {
            width: 34px;
            height: 28px;
            padding: 2px;
            border-radius: 8px;
            border: 1.5px solid var(--aiu-border);
            background: var(--aiu-card-soft);
            cursor: pointer;
        }

        /* 复刻 animal-island-ui/src/components/Switch/switch.module.less */
        .imt-animal-switch {
            position: relative;
            display: inline-flex;
            align-items: center;
            flex: 0 0 auto;
            min-width: 52px;
            height: 28px;
            padding: 0;
            appearance: none;
            background: #d4c9b4;
            border: 2.5px solid #c4b89e;
            border-radius: 50px;
            box-shadow: inset 0 2px 4px rgba(114, 93, 66, .15);
            cursor: pointer;
            outline: none;
            transition: all .25s cubic-bezier(.4, 0, .2, 1);
        }

        .imt-animal-switch:hover {
            border-color: #a89878;
        }

        .imt-animal-switch:focus-visible {
            outline: 2px solid #ffcc00;
            outline-offset: 2px;
        }

        .imt-animal-switch.imt-animal-switch-checked {
            background: #86d67a;
            border-color: #6fba2c;
            box-shadow: inset 0 2px 4px rgba(90, 158, 30, .2);
        }

        .imt-animal-switch.imt-animal-switch-checked:hover {
            background: #7ccc70;
            border-color: #5a9e1e;
        }

        .imt-animal-switch-handle {
            position: absolute;
            top: 50%;
            left: 2px;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 21px;
            height: 21px;
            transform: translateY(-50%);
            background: #ffffff;
            border: 2.5px solid #c4b89e;
            border-radius: 50%;
            transition: all .25s cubic-bezier(.4, 0, .2, 1);
        }

        .imt-animal-switch.imt-animal-switch-checked .imt-animal-switch-handle {
            left: calc(100% - 24px);
            border-color: #6fba2c;
        }

        .imt-settings-hint {
            color: var(--aiu-text-soft);
            font-size: .82em;
            font-weight: 650;
            line-height: 1.45;
        }

        .imt-switch-status-badge {
            display: inline-block;
            font-size: 12px;
            margin-left: 6px;
            padding: 1px 8px;
            border-radius: 12px;
            font-weight: 600;
            transition: all .2s ease;
            vertical-align: middle;
        }

        .imt-switch-status-badge.imt-status-off {
            background: rgba(111, 186, 44, 0.18);
            color: #2F6F16;
        }

        .imt-switch-status-badge.imt-status-on {
            background: rgba(180, 160, 130, 0.22);
            color: #5D4D3A;
        }

        .imt-ext-settings-footer {
            margin-top: 4px;
            padding-top: 10px;
            border-top: 2px dashed rgba(216, 200, 171, .8);
        }

        .imt-ext-settings-link-btn {
            width: 100%;
            display: inline-flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 8px 12px;
            border: 2px solid var(--aiu-border);
            border-bottom-width: 3px;
            border-radius: 12px;
            background: var(--aiu-card-soft);
            color: #096D67;
            font-family: var(--aiu-font);
            font-size: .88em;
            font-weight: 800;
            cursor: pointer;
            transition: background .15s ease, border-color .15s ease, transform .12s ease, box-shadow .12s ease;
        }

        .imt-ext-settings-link-btn:hover {
            background: var(--aiu-primary-soft);
            border-color: #82d5bb;
            transform: translateY(-1px);
            box-shadow: 0 3px 0 rgba(18, 169, 157, .18);
        }

        .imt-ext-settings-link-btn:active {
            transform: translateY(1px);
            border-bottom-width: 2px;
            box-shadow: none;
        }
    
        /* 单词点击专属悬浮操作胶囊 (Word Action Capsule) */
        .imt-word-action-capsule {
            position: absolute;
            z-index: 2147483647;
            display: none;
            align-items: center;
            gap: 6px;
            background: #20252b;
            color: #ffffff;
            padding: 4px 6px 4px 10px;
            border-radius: 9999px;
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.28), 0 1px 3px rgba(0, 0, 0, 0.15);
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", Roboto, "Helvetica Neue", Arial, sans-serif;
            font-size: 13px;
            line-height: 1.2;
            pointer-events: auto;
            user-select: none;
            opacity: 0;
            transform: translateY(4px) scale(0.96);
            transition: opacity 0.16s ease, transform 0.16s ease;
            box-sizing: border-box;
            white-space: nowrap;
        }

        .imt-word-action-capsule.show {
            opacity: 1;
            transform: translateY(0) scale(1);
        }

        /* 顶部小箭头指示（指向单词） */
        .imt-word-action-capsule .imt-capsule-arrow {
            position: absolute;
            top: -5px;
            left: 50%;
            transform: translateX(-50%);
            width: 0;
            height: 0;
            border-left: 5px solid transparent;
            border-right: 5px solid transparent;
            border-bottom: 5px solid #20252b;
        }

        /* 底部小箭头（当胶囊翻转到单词上方时使用） */
        .imt-word-action-capsule.imt-flip-up .imt-capsule-arrow {
            top: auto;
            bottom: -5px;
            border-bottom: none;
            border-top: 5px solid #20252b;
        }

        .imt-word-action-capsule .imt-capsule-word {
            color: #ffffff;
            font-weight: 700;
            font-size: 13px;
            letter-spacing: -0.2px;
            margin-right: 2px;
            max-width: 140px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            display: inline-block;
            vertical-align: middle;
        }

        .imt-word-action-capsule .imt-capsule-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            border: none;
            outline: none;
            cursor: pointer;
            border-radius: 9999px;
            padding: 4px 10px;
            font-size: 12px;
            font-weight: 500;
            line-height: 1;
            transition: all 0.15s ease;
            box-sizing: border-box;
        }

        .imt-word-action-capsule .imt-capsule-btn:active {
            transform: scale(0.95);
        }

        .imt-word-action-capsule .imt-capsule-btn-audio {
            background: rgba(255, 255, 255, 0.16);
            color: #ffffff;
        }

        .imt-word-action-capsule .imt-capsule-btn-audio:hover {
            background: rgba(255, 255, 255, 0.26);
        }

        .imt-word-action-capsule .imt-capsule-btn-ai {
            background: #14b8a6;
            color: #ffffff;
            font-weight: 600;
        }

        .imt-word-action-capsule .imt-capsule-btn-ai:hover {
            background: #0d9488;
            box-shadow: 0 0 8px rgba(20, 184, 166, 0.4);
        }

        .imt-word-action-capsule .imt-capsule-icon {
            font-size: 12px;
            line-height: 1;
        }

        /* ================= 动森皮肤补充状态（收藏星标 & 单词点击胶囊） ================= */
        :host([data-skin="animal_island"]) .imt-action-btn.imt-favorited,
        :host([data-skin="animal_island"]) .imt-action-btn.imt-favorited:hover,
        :host([data-skin="animal_island"]) #imt-star-btn:hover,
        :host([data-skin="animal_island"]) #imt-quick-star-btn:hover {
            color: #d6a943;
            border-color: #e6ba4a;
            border-bottom-color: #c9972c;
            background: linear-gradient(180deg, #fffdf0, #ffefc2);
            box-shadow: 0 3px 0 rgba(214, 169, 67, .28);
        }

        :host([data-skin="animal_island"]) .imt-word-action-capsule {
            background: #ffffff;
            color: #794f27;
            border: 2px solid #dcd8d1;
            box-shadow: 0 4px 0 #bdae9d, 0 10px 22px rgba(114, 93, 66, .18);
        }

        :host([data-skin="animal_island"]) .imt-word-action-capsule .imt-capsule-arrow {
            top: -7px;
            border-bottom: 5px solid #dcd8d1;
        }

        :host([data-skin="animal_island"]) .imt-word-action-capsule.imt-flip-up .imt-capsule-arrow {
            top: auto;
            bottom: -7px;
            border-bottom: none;
            border-top: 5px solid #dcd8d1;
        }

        :host([data-skin="animal_island"]) .imt-word-action-capsule .imt-capsule-word {
            color: #794f27;
        }

        :host([data-skin="animal_island"]) .imt-word-action-capsule .imt-capsule-btn-audio {
            background: #ffffff;
            color: #725d42;
            border: 1px solid #dcd8d1;
            border-bottom: 2px solid #c4b89e;
        }

        :host([data-skin="animal_island"]) .imt-word-action-capsule .imt-capsule-btn-audio:hover {
            background: #e8faf5;
            border-color: #82d5bb;
            color: #096D67;
        }

        :host([data-skin="animal_island"]) .imt-word-action-capsule .imt-capsule-btn-ai {
            background: linear-gradient(180deg, #115E59, #0F766E);
            border: 1px solid #0B5C55;
            border-bottom: 2px solid #0B5C55;
            color: #ffffff;
        }

        /* ================= 动森经典 · 露营星夜暗色模式 (:host([data-skin="animal_island"][data-theme="dark"])) ================= */
        :host([data-skin="animal_island"][data-theme="dark"]) {
            --aiu-bg: #1f1b16;
            --aiu-card: #2a241d;
            --aiu-card-soft: #312a22;
            --aiu-text: #f3e7d3;
            --aiu-text-soft: #bda88e;
            --aiu-primary: #19c8b9;
            --aiu-primary-dark: #0e8f85;
            --aiu-primary-soft: rgba(25, 200, 185, 0.18);
            --aiu-yellow: #3b3123;
            --aiu-yellow-dark: #544532;
            --aiu-border: #4a3f32;
            --aiu-shadow: rgba(0, 0, 0, .52);
        }

        :host([data-skin="animal_island"][data-theme="dark"]) #imt-tooltip {
            background:
                radial-gradient(circle, rgba(247, 205, 103, .09) 1.2px, transparent 1.4px),
                linear-gradient(180deg, #312a22, #262019);
            background-size: 16px 16px, auto;
            border-color: #4a3f32;
            box-shadow: 0 3px 0 #16130f, 0 16px 36px rgba(0, 0, 0, .52);
        }

        :host([data-skin="animal_island"][data-theme="dark"]) #imt-header {
            background:
                radial-gradient(circle, rgba(247, 205, 103, .12) 1.2px, transparent 1.4px),
                linear-gradient(180deg, #3a3126, #2f281f);
            background-size: 14px 14px, auto;
            border-bottom-color: #4d4133;
            color: #f3e7d3;
        }

        :host([data-skin="animal_island"][data-theme="dark"]) .imt-drag-indicator {
            color: #d5c2aa;
            text-shadow: none;
        }

        :host([data-skin="animal_island"][data-theme="dark"]) .imt-action-btn,
        :host([data-skin="animal_island"][data-theme="dark"]) .imt-font-step-btn,
        :host([data-skin="animal_island"][data-theme="dark"]) #imt-font-reset-btn {
            background: linear-gradient(180deg, #3b3329, #2f2820);
            border-color: #544738;
            border-bottom-color: #1a1611;
            color: #eadbc6;
            box-shadow: 0 2px 0 rgba(0, 0, 0, .38);
        }

        :host([data-skin="animal_island"][data-theme="dark"]) .imt-action-btn:hover,
        :host([data-skin="animal_island"][data-theme="dark"]) .imt-font-step-btn:hover:not(:disabled):not(.imt-disabled),
        :host([data-skin="animal_island"][data-theme="dark"]) #imt-font-reset-btn:hover:not(:disabled):not(.imt-disabled) {
            background: rgba(25, 200, 185, 0.22);
            border-color: #2dd4bf;
            color: #5eead4;
        }

        :host([data-skin="animal_island"][data-theme="dark"]) .imt-example {
            background: rgba(31, 27, 22, 0.72);
            border-color: #4a3f32;
            box-shadow: none;
        }

        :host([data-skin="animal_island"][data-theme="dark"]) .imt-speaker,
        :host([data-skin="animal_island"][data-theme="dark"]) .imt-speaker.imt-ex-speaker {
            background: rgba(25, 200, 185, 0.18);
            border-color: rgba(45, 212, 191, 0.45);
            border-bottom-color: #0f766e;
            color: #5eead4;
        }

        :host([data-skin="animal_island"][data-theme="dark"]) .imt-island-arrow {
            background: #2b251e;
            border-color: #4a3f32 !important;
        }

        :host([data-skin="animal_island"][data-theme="dark"]) #imt-quick-tooltip .imt-island-shape path {
            fill: #2b251e;
            stroke: #4a3f32;
        }

        :host([data-skin="animal_island"][data-theme="dark"]) .imt-word-action-capsule {
            background: #2a241d;
            color: #f3e7d3;
            border-color: #4a3f32;
            box-shadow: 0 4px 0 #15120e, 0 12px 26px rgba(0, 0, 0, .48);
        }

        :host([data-skin="animal_island"][data-theme="dark"]) .imt-word-action-capsule .imt-capsule-word {
            color: #f3e7d3;
        }

        :host([data-skin="animal_island"][data-theme="dark"]) .imt-word-action-capsule .imt-capsule-btn-audio {
            background: #383026;
            color: #eadbc6;
            border-color: #544738;
            border-bottom-color: #1c1712;
        }

        /* ================= 皮肤一：现代极简风格 (:host([data-skin="modern"])) ================= */
        :host([data-skin="modern"]) {
            --aiu-font: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
            --modern-btn-radius: 9px;
            --modern-card-radius: 16px;
        }

        :host([data-skin="modern"][data-theme="light"]) {
            --aiu-bg: #F9F9F9;
            --aiu-card: #FFFFFF;
            --aiu-card-soft: #F9F9F9;
            --aiu-text: #101010;
            --aiu-text-soft: #595959;
            --modern-text-muted: #595959;
            --aiu-primary: #1D4ED8;
            --aiu-primary-dark: #174789;
            --aiu-primary-soft: #EEF5FF;
            --aiu-border: #CECECE;
            --aiu-shadow: rgba(16, 16, 16, 0.14);
            --modern-lip: #CFCFCF;
            --modern-accent-lip: #17468A;
            --modern-accent-gradient: linear-gradient(180deg, #2563EB, #1D4ED8);
            --modern-accent-glow: rgba(41, 118, 255, 0.24);
            --modern-input-bg: #FFFFFF;
            --modern-divider: #E3E3E3;
            --modern-card-border: #CECECE;
            --modern-header-bg: linear-gradient(180deg, #FFFFFF, #EEF5FF);
            --modern-header-border: #95B6F9;
            --modern-btn-bg: linear-gradient(180deg, #FFFFFF, #F9F9F9);
            --modern-dict-box-bg: #F9F9F9;
            --modern-dict-accent: #101010;
            --modern-dict-badge-bg: #EEF5FF;
            --modern-dict-badge-text: #1D4ED8;
            --modern-dict-bullet: #101010;
            --modern-arrow-bg: #FFFFFF;
        }

        :host([data-skin="modern"][data-theme="dark"]) {
            --aiu-bg: #000000;
            --aiu-card: #101010;
            --aiu-card-soft: #2D2D2D;
            --aiu-text: #FFFFFF;
            --aiu-text-soft: #AFAFAF;
            --modern-text-muted: #9AA4B2;
            --aiu-primary: #93C5FD;
            --aiu-primary-dark: #174789;
            --aiu-primary-soft: rgba(67, 132, 236, 0.18);
            --aiu-border: #2D2D2D;
            --aiu-shadow: rgba(0, 0, 0, 0.62);
            --modern-lip: #2D2D2D;
            --modern-accent-lip: #17468A;
            --modern-accent-gradient: linear-gradient(180deg, #2563EB, #1D4ED8);
            --modern-accent-glow: rgba(67, 132, 236, 0.28);
            --modern-input-bg: #2D2D2D;
            --modern-divider: #2D2D2D;
            --modern-card-border: #2D2D2D;
            --modern-header-bg: linear-gradient(180deg, #2D2D2D, #101010);
            --modern-header-border: #174789;
            --modern-btn-bg: linear-gradient(180deg, #2D2D2D, #101010);
            --modern-dict-box-bg: #2D2D2D;
            --modern-dict-accent: #FFFFFF;
            --modern-dict-badge-bg: rgba(67, 132, 236, 0.22);
            --modern-dict-badge-text: #A8CEF5;
            --modern-dict-bullet: #FFFFFF;
            --modern-arrow-bg: #101010;
        }

        :host([data-skin="modern"]) #imt-dot {
            background:
                radial-gradient(circle at 34% 28%, rgba(255, 255, 255, .9) 0 3px, transparent 4px),
                var(--modern-accent-gradient);
            border: 3px solid #FFFFFF;
            border-radius: 50%;
            box-shadow:
                0 4px 0 var(--aiu-primary-dark),
                0 8px 16px var(--modern-accent-glow);
        }

        :host([data-skin="modern"][data-theme="dark"]) #imt-dot {
            border-color: #2D2D2D;
        }

        :host([data-skin="modern"]) #imt-dot:hover {
            transform: translate(4px, 2px) scale(1.08);
            box-shadow:
                0 5px 0 var(--aiu-primary-dark),
                0 12px 24px var(--modern-accent-glow);
        }

        :host([data-skin="modern"]) #imt-tooltip {
            background-color: var(--aiu-card, #FFFFFF);
            background-image:
                radial-gradient(circle, rgba(206, 206, 206, .35) 1.2px, transparent 1.4px),
                linear-gradient(180deg, var(--aiu-card-soft), var(--aiu-card));
            background-size: 16px 16px, auto;
            border: 2px solid var(--aiu-border);
            border-radius: var(--aiu-radius);
            box-shadow:
                0 2px 0 var(--modern-lip),
                0 14px 30px var(--aiu-shadow);
            color: var(--aiu-text);
            font-family: var(--aiu-font);
        }

        :host([data-skin="modern"][data-theme="dark"]) #imt-tooltip {
            background-color: #101010;
            background-image:
                radial-gradient(circle, rgba(175, 175, 175, .14) 1.2px, transparent 1.4px),
                linear-gradient(180deg, #101010, #101010);
            background-size: 16px 16px, auto;
        }

        :host([data-skin="modern"]) #imt-tooltip.imt-fixed-mode {
            box-shadow:
                0 2px 0 var(--modern-lip),
                0 20px 42px var(--aiu-shadow);
        }

        :host([data-skin="modern"]) #imt-tooltip::before,
        :host([data-skin="modern"]) #imt-quick-tooltip::before {
            background:
                linear-gradient(135deg, rgba(255, 255, 255, .36), transparent 38%),
                radial-gradient(circle at 20% 0%, rgba(168, 206, 245, .24), transparent 35%);
        }

        :host([data-skin="modern"][data-theme="dark"]) #imt-tooltip::before,
        :host([data-skin="modern"][data-theme="dark"]) #imt-quick-tooltip::before {
            background:
                linear-gradient(135deg, rgba(168, 206, 245, .08), transparent 38%),
                radial-gradient(circle at 20% 0%, rgba(67, 132, 236, .16), transparent 35%);
        }

        :host([data-skin="modern"]) #imt-tooltip::after,
        :host([data-skin="modern"]) .imt-word-title::before {
            background: linear-gradient(180deg, #31B869, #38AB70);
            border: 1px solid rgba(56, 171, 112, .5);
            box-shadow: 0 2px 0 rgba(23, 71, 137, .22);
        }

        :host([data-skin="modern"]) #imt-header,
        :host([data-skin="modern"]) #imt-quick-header {
            background:
                radial-gradient(circle, rgba(255, 255, 255, .45) 1.2px, transparent 1.4px),
                var(--modern-header-bg);
            background-size: 14px 14px, auto;
            border-bottom: 2px solid var(--modern-header-border);
            color: var(--aiu-text);
        }

        :host([data-skin="modern"][data-theme="dark"]) #imt-header,
        :host([data-skin="modern"][data-theme="dark"]) #imt-quick-header {
            background:
                radial-gradient(circle, rgba(168, 206, 245, .14) 1.2px, transparent 1.4px),
                var(--modern-header-bg);
            background-size: 14px 14px, auto;
        }

        :host([data-skin="modern"]) .imt-drag-indicator {
            color: var(--aiu-text);
            text-shadow: none;
        }

        :host([data-skin="modern"]) .imt-header-actions > .imt-adv-only[style] {
            background: var(--modern-divider) !important;
            box-shadow: none;
        }

        /* 现代皮肤与动森保持完全一致的图标按键轮廓与按压弹性，仅使用系统配色 */
        :host([data-skin="modern"]) .imt-action-btn {
            width: 31px;
            height: 31px;
            min-width: 31px;
            border: 1px solid var(--aiu-border);
            border-bottom-width: 3px;
            border-radius: 999px;
            background: var(--modern-btn-bg);
            box-shadow: 0 2px 0 var(--modern-lip);
            color: var(--aiu-text);
        }

        :host([data-skin="modern"]) .imt-action-btn:hover {
            background: #EEF5FF;
            border-color: #2976FF;
            color: #1D4ED8;
            transform: translateY(-1px);
            box-shadow: 0 4px 0 rgba(41, 118, 255, 0.25);
        }

        :host([data-skin="modern"][data-theme="dark"]) .imt-action-btn:hover {
            background: #2D2D2D;
            border-color: #4384EC;
            color: #A8CEF5;
            transform: translateY(-1px);
            box-shadow: 0 4px 0 var(--aiu-primary-dark);
        }

        :host([data-skin="modern"]) .imt-action-btn:active,
        :host([data-skin="modern"][data-theme="dark"]) .imt-action-btn:active {
            transform: translateY(2px);
            border-bottom-width: 1px;
            box-shadow: 0 1px 0 var(--modern-lip);
        }

        :host([data-skin="modern"][data-theme="light"]) #imt-star-btn:hover,
        :host([data-skin="modern"][data-theme="light"]) #imt-quick-star-btn:hover,
        :host([data-skin="modern"][data-theme="light"]) .imt-action-btn.imt-favorited,
        :host([data-skin="modern"][data-theme="light"]) .imt-action-btn.imt-favorited:hover {
            border-color: #F37D42;
            border-bottom-color: #E4551A;
            background: #fef3c7;
            color: #E4551A;
            box-shadow: 0 3px 0 rgba(228, 85, 26, 0.22);
        }

        :host([data-skin="modern"][data-theme="dark"]) #imt-star-btn:hover,
        :host([data-skin="modern"][data-theme="dark"]) #imt-quick-star-btn:hover,
        :host([data-skin="modern"][data-theme="dark"]) .imt-action-btn.imt-favorited,
        :host([data-skin="modern"][data-theme="dark"]) .imt-action-btn.imt-favorited:hover {
            border-color: #F37D42;
            border-bottom-color: #E4551A;
            background: rgba(243, 125, 66, 0.18);
            color: #F37D42;
            box-shadow: 0 3px 0 rgba(0, 0, 0, 0.45);
        }

        :host([data-skin="modern"]) .imt-pinned {
            background: var(--modern-accent-gradient) !important;
            border-color: var(--aiu-primary-dark) !important;
            border-bottom-width: 3px !important;
            color: #FFFFFF !important;
            box-shadow: 0 3px 0 var(--modern-accent-lip) !important;
        }

        :host([data-skin="modern"]) #imt-font-popover {
            background:
                radial-gradient(circle, rgba(206, 206, 206, .3) 1.2px, transparent 1.4px),
                linear-gradient(180deg, var(--aiu-card-soft), var(--aiu-card));
            background-size: 14px 14px, auto;
            border: 2px solid var(--aiu-border);
            border-radius: 20px;
            box-shadow:
                0 6px 0 var(--modern-lip),
                0 14px 28px var(--aiu-shadow);
            color: var(--aiu-text);
            font-family: var(--aiu-font);
        }

        :host([data-skin="modern"][data-theme="dark"]) #imt-font-popover {
            background: #101010;
        }

        :host([data-skin="modern"]) .imt-font-popover-title,
        :host([data-skin="modern"]) #imt-font-value {
            color: var(--aiu-text);
        }

        :host([data-skin="modern"]) .imt-font-step-btn,
        :host([data-skin="modern"]) #imt-font-reset-btn {
            border: 1px solid var(--aiu-border);
            border-bottom-width: 3px;
            border-radius: 999px;
            background: var(--modern-btn-bg);
            box-shadow: 0 2px 0 var(--modern-lip);
            color: var(--aiu-text);
        }

        :host([data-skin="modern"]) .imt-font-step-btn:hover:not(:disabled):not(.imt-disabled),
        :host([data-skin="modern"]) #imt-font-reset-btn:hover:not(:disabled):not(.imt-disabled) {
            background: var(--aiu-primary-soft);
            border-color: var(--aiu-primary);
            color: var(--aiu-primary);
            transform: translateY(-1px);
            box-shadow: 0 4px 0 rgba(41, 118, 255, 0.25);
        }

        :host([data-skin="modern"]) .imt-font-step-btn:active:not(:disabled):not(.imt-disabled),
        :host([data-skin="modern"]) #imt-font-reset-btn:active:not(:disabled):not(.imt-disabled) {
            transform: translateY(2px);
            border-bottom-width: 1px;
            box-shadow: 0 1px 0 var(--modern-lip);
        }

        :host([data-skin="modern"]) #imt-content,
        :host([data-skin="modern"]) #imt-settings {
            color: var(--aiu-text);
            font-family: var(--aiu-font);
            border-radius: 0 0 22px 22px;
        }

        :host([data-skin="modern"]) .imt-spinner {
            border-color: var(--modern-divider);
            border-top-color: var(--aiu-primary);
        }

        :host([data-skin="modern"]) .imt-word-title {
            color: var(--aiu-text);
        }

        :host([data-skin="modern"]) .imt-phonetic {
            background: var(--modern-dict-badge-bg);
            color: var(--modern-dict-badge-text);
            padding: 2px 8px;
            border-radius: 999px;
            font-size: .82em;
            font-weight: 700;
            margin-left: 6px;
        }

        /* 喇叭发音按键与动森保持完全一致的圆形实体按键手感和按压回弹 */
        :host([data-skin="modern"]) .imt-speaker,
        :host([data-skin="modern"]) .imt-speaker.imt-ex-speaker {
            border: 1px solid #95B6F9;
            border-bottom-width: 3px;
            border-radius: 999px;
            background: linear-gradient(180deg, #FFFFFF, #EEF5FF);
            box-shadow: 0 2px 0 rgba(41, 118, 255, 0.18);
            color: #1D4ED8;
        }

        :host([data-skin="modern"][data-theme="dark"]) .imt-speaker,
        :host([data-skin="modern"][data-theme="dark"]) .imt-speaker.imt-ex-speaker {
            border-color: #3F67BF;
            background: rgba(67, 132, 236, 0.2);
            box-shadow: 0 2px 0 #174789;
            color: #A8CEF5;
        }

        :host([data-skin="modern"]) .imt-speaker:hover,
        :host([data-skin="modern"]) .imt-speaker.imt-ex-speaker:hover {
            background: #EEF5FF;
            border-color: #2976FF;
            color: #174789;
            transform: translateY(-1px);
            box-shadow: 0 4px 0 rgba(41, 118, 255, 0.28);
        }

        :host([data-skin="modern"][data-theme="dark"]) .imt-speaker:hover,
        :host([data-skin="modern"][data-theme="dark"]) .imt-speaker.imt-ex-speaker:hover {
            background: rgba(67, 132, 236, 0.34);
            border-color: #95B6F9;
            color: #FFFFFF;
            box-shadow: 0 4px 0 #174789;
        }

        :host([data-skin="modern"]) .imt-speaker:active,
        :host([data-skin="modern"]) .imt-speaker.imt-ex-speaker:active {
            transform: translateY(2px);
            border-bottom-width: 1px;
            box-shadow: 0 1px 0 rgba(41, 118, 255, 0.14);
        }

        :host([data-skin="modern"]) .imt-speaker.playing {
            background: var(--modern-accent-gradient);
            border-color: var(--aiu-primary-dark);
            color: #FFFFFF;
            box-shadow: 0 2px 0 var(--modern-accent-lip);
        }

        :host([data-skin="modern"]) .imt-section {
            border-top: 2px dashed var(--modern-divider);
        }

        :host([data-skin="modern"]) .imt-pos {
            border-radius: 999px;
            background: var(--modern-accent-gradient);
            box-shadow: 0 2px 0 var(--aiu-primary-dark);
            color: #FFFFFF;
        }

        :host([data-skin="modern"]) .imt-meaning,
        :host([data-skin="modern"]) .imt-quick-exp,
        :host([data-skin="modern"]) .imt-translation,
        :host([data-skin="modern"]) .imt-preserved-heading {
            color: var(--aiu-text);
        }

        :host([data-skin="modern"]) .imt-example {
            background: var(--modern-dict-box-bg);
            border: 2px dashed var(--modern-divider);
            border-radius: 17px;
            box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.5);
        }

        :host([data-skin="modern"][data-theme="dark"]) .imt-example {
            box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.04);
        }

        :host([data-skin="modern"]) .imt-example strong,
        :host([data-skin="modern"]) .imt-meta strong {
            color: var(--modern-dict-accent);
        }

        :host([data-skin="modern"]) .imt-example-num,
        :host([data-skin="modern"]) .imt-ex-src,
        :host([data-skin="modern"]) .imt-meta {
            color: var(--aiu-text);
        }

        :host([data-skin="modern"]) .imt-ex-tgt {
            color: var(--aiu-text-soft);
        }

        :host([data-skin="modern"]) .imt-code {
            border: 1px solid #95B6F9;
            border-bottom: 3px solid #4384EC;
            border-radius: 999px;
            background: #EEF5FF;
            color: #174789;
        }

        :host([data-skin="modern"][data-theme="dark"]) .imt-code {
            border-color: #3F67BF;
            border-bottom-color: #174789;
            background: rgba(67, 132, 236, 0.22);
            color: #A8CEF5;
        }

        :host([data-skin="modern"]) #imt-quick-tooltip {
            background: transparent;
            border: none;
            box-shadow: none;
            color: var(--aiu-text);
            font-family: var(--aiu-font);
            filter: drop-shadow(0 8px 0 var(--modern-lip)) drop-shadow(0 16px 32px var(--aiu-shadow));
        }

        :host([data-skin="modern"]) #imt-quick-tooltip .imt-island-shape path {
            fill: var(--aiu-card);
            stroke: var(--aiu-border);
        }

        :host([data-skin="modern"]) #imt-quick-tooltip #imt-quick-header {
            background: none;
            border-bottom: 2px dashed var(--modern-divider);
            padding: 0 0 8px;
            margin-bottom: 8px;
        }

        :host([data-skin="modern"]) #imt-quick-tooltip .imt-quick-content {
            color: var(--aiu-text);
            font-family: var(--aiu-font);
        }

        :host([data-skin="modern"]) .imt-island-arrow {
            background: var(--modern-arrow-bg);
        }

        :host([data-skin="modern"]) #imt-quick-tooltip:not(.imt-flip-up) .imt-island-arrow {
            border-top: 2px solid var(--aiu-border);
            border-left: 2px solid var(--aiu-border);
        }

        :host([data-skin="modern"]) #imt-quick-tooltip.imt-flip-up .imt-island-arrow {
            border-right: 2px solid var(--aiu-border);
            border-bottom: 2px solid var(--aiu-border);
        }

        /* 现代：弹窗内置设置面板 */
        :host([data-skin="modern"]) .imt-settings-title {
            color: var(--aiu-text);
            border-bottom: 2px dashed var(--modern-divider);
        }

        :host([data-skin="modern"]) .imt-settings-group label {
            color: var(--aiu-text-soft);
        }

        :host([data-skin="modern"]) .imt-settings-panel .form-input {
            background: var(--modern-input-bg);
            border: 2px solid var(--aiu-border);
            border-radius: 12px;
            color: var(--aiu-text);
            font-family: var(--aiu-font);
        }

        :host([data-skin="modern"][data-theme="dark"]) .imt-settings-panel select.form-input option {
            background: #101010;
            color: #FFFFFF;
        }

        :host([data-skin="modern"]) .imt-settings-panel .form-input:focus {
            border-color: var(--aiu-primary);
            box-shadow: 0 0 0 3px var(--modern-accent-glow);
        }

        :host([data-skin="modern"]) #notion-settings-group {
            border-top-color: var(--modern-divider) !important;
        }

        :host([data-skin="modern"]) .imt-settings-hint,
        :host([data-skin="modern"]) .imt-settings-hint a {
            color: var(--aiu-primary) !important;
        }

        :host([data-skin="modern"]) .imt-ext-settings-footer {
            border-top: 2px dashed var(--modern-divider);
        }

        :host([data-skin="modern"]) .imt-ext-settings-link-btn {
            background: var(--modern-input-bg);
            border: 2px solid var(--aiu-border);
            border-bottom-width: 3px;
            border-radius: 12px;
            color: var(--aiu-primary);
            font-family: var(--aiu-font);
        }

        :host([data-skin="modern"]) .imt-ext-settings-link-btn:hover {
            background: #EEF5FF;
            border-color: #2976FF;
            border-bottom-color: #174789;
            transform: translateY(-1px);
            box-shadow: 0 3px 0 rgba(41, 118, 255, 0.22);
        }

        :host([data-skin="modern"]) .imt-ext-settings-link-btn:active {
            transform: translateY(1px);
            border-bottom-width: 2px;
            box-shadow: none;
        }

        :host([data-skin="modern"][data-theme="dark"]) .imt-ext-settings-link-btn {
            border-color: #2D2D2D;
            border-bottom-color: #000000;
            color: #A8CEF5;
        }

        :host([data-skin="modern"][data-theme="dark"]) .imt-ext-settings-link-btn:hover {
            background: #2D2D2D;
            border-color: #4384EC;
            border-bottom-color: #174789;
        }

        :host([data-skin="modern"]) .imt-animal-switch {
            min-width: 52px;
            height: 28px;
            background: #CECECE;
            border: 2.5px solid #AFAFAF;
            box-shadow: inset 0 2px 4px rgba(16, 16, 16, 0.12);
        }

        :host([data-skin="modern"][data-theme="dark"]) .imt-animal-switch {
            background: #2D2D2D;
            border-color: #787878;
        }

        :host([data-skin="modern"]) .imt-animal-switch.imt-animal-switch-checked {
            background: #31B869;
            border: 2.5px solid #38AB70;
            box-shadow: inset 0 2px 4px rgba(56, 171, 112, 0.22);
        }

        :host([data-skin="modern"]) .imt-animal-switch-handle {
            width: 21px;
            height: 21px;
            left: 2px;
            background: #FFFFFF;
            border: 2.5px solid #AFAFAF;
            box-shadow: none;
        }

        :host([data-skin="modern"]) .imt-animal-switch.imt-animal-switch-checked .imt-animal-switch-handle {
            left: calc(100% - 24px);
            border-color: #38AB70;
        }

        :host([data-skin="modern"]) .imt-switch-status-badge.imt-status-off {
            background: rgb(184, 242, 230);
            color: #38AB70;
        }

        :host([data-skin="modern"][data-theme="dark"]) .imt-switch-status-badge.imt-status-off {
            background: rgba(56, 171, 112, 0.18);
            color: rgb(184, 242, 230);
        }

        :host([data-skin="modern"]) .imt-switch-status-badge.imt-status-on {
            background: var(--modern-dict-box-bg);
            color: var(--aiu-text-soft);
        }

        :host([data-skin="modern"]) #imt-content::-webkit-scrollbar-track,
        :host([data-skin="modern"]) #imt-settings::-webkit-scrollbar-track,
        :host([data-skin="modern"]) #imt-quick-tooltip .imt-quick-content::-webkit-scrollbar-track {
            background: transparent;
        }

        :host([data-skin="modern"]) #imt-content::-webkit-scrollbar-thumb,
        :host([data-skin="modern"]) #imt-settings::-webkit-scrollbar-thumb,
        :host([data-skin="modern"]) #imt-quick-tooltip .imt-quick-content::-webkit-scrollbar-thumb {
            background: rgba(120, 120, 120, 0.4);
            border: 2px solid transparent;
            background-clip: padding-box;
        }

        :host([data-skin="modern"]) #imt-input-loading {
            background: var(--modern-accent-gradient);
            border: 2px solid var(--aiu-primary-dark);
            border-bottom: 4px solid var(--modern-accent-lip);
            box-shadow: 0 8px 20px var(--modern-accent-glow);
            font-family: var(--aiu-font);
            font-weight: 700;
            text-shadow: none;
        }

        :host([data-skin="modern"]) .imt-word-action-capsule {
            border: 1px solid #2D2D2D;
            background: #101010;
            box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
            font-family: var(--aiu-font);
        }

        :host([data-skin="modern"]) .imt-word-action-capsule .imt-capsule-arrow {
            border-bottom-color: #101010;
        }

        :host([data-skin="modern"]) .imt-word-action-capsule.imt-flip-up .imt-capsule-arrow {
            border-top-color: #101010;
        }

        :host([data-skin="modern"]) .imt-word-action-capsule::after {
            border-top-color: #101010;
        }

        :host([data-skin="modern"]) .imt-word-action-capsule .imt-capsule-btn-audio {
            background: #2D2D2D;
            border: 1px solid #787878;
            border-bottom: 2px solid #000000;
            color: #FFFFFF;
        }

        :host([data-skin="modern"]) .imt-word-action-capsule .imt-capsule-btn-audio:hover {
            background: rgba(67, 132, 236, 0.25);
            border-color: #4384EC;
            color: #A8CEF5;
        }

        :host([data-skin="modern"]) .imt-word-action-capsule .imt-capsule-btn-ai {
            background: linear-gradient(180deg, #4384EC, #2976FF);
            border: 1px solid #174789;
            border-bottom: 2px solid #17468A;
            color: #FFFFFF;
        }

        :host([data-skin="modern"]) .imt-word-action-capsule .imt-capsule-btn-ai:hover {
            background: linear-gradient(180deg, #95B6F9, #4384EC);
            box-shadow: 0 0 10px rgba(41, 118, 255, 0.45);
        }

        :host([data-skin="modern"]) .imt-word-action-capsule .imt-capsule-btn:active {
            transform: translateY(2px);
            border-bottom-width: 1px;
        }

        :host([data-skin="mono"]) {
            --imt-pinned-bg: var(--pt-strong);
            --imt-pinned-edge: var(--pt-edge);
            --imt-pinned-shadow: 0 3px 0 var(--pt-strong-lip);
            --aiu-bg: var(--pt-bg);
            --aiu-card: var(--pt-card);
            --aiu-card-soft: var(--pt-control);
            --aiu-text: var(--pt-text);
            --aiu-text-soft: var(--pt-secondary);
            --aiu-primary: #1D63ED;
            --aiu-primary-dark: #1E40AF;
            --aiu-primary-soft: #EEF5FF;
            --aiu-yellow: var(--pt-accent);
            --aiu-yellow-dark: var(--pt-accent-ink);
            --aiu-border: var(--pt-edge);
            --aiu-green: var(--pt-success);
            --aiu-red: var(--pt-error);
            --aiu-radius: 16px;
            --aiu-font: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
        }
        :host([data-skin="mono"][data-theme="dark"]) {
            color-scheme: dark;
            --aiu-primary: #60A5FA;
            --aiu-primary-dark: #93C5FD;
            --aiu-primary-soft: rgba(67, 132, 236, 0.2);
        }
        :host([data-skin="mono"][data-theme="light"]) { color-scheme: light; }
        :host([data-skin="mono"]) #imt-dot {
            background: var(--pt-strong);
            border: 2px solid var(--pt-card);
            box-shadow: 0 3px 0 var(--pt-strong-lip), 0 6px 14px rgba(0,0,0,.22);
        }
        :host([data-skin="mono"]) :is(#imt-tooltip, #imt-font-popover, .imt-word-action-capsule, #imt-input-loading) {
            background: var(--pt-float);
            color: var(--pt-text);
            border: 2px solid var(--pt-edge);
            box-shadow: 0 2px 0 var(--pt-lip), 0 14px 30px rgba(0, 0, 0, 0.14);
        }
        :host([data-skin="mono"][data-theme="dark"]) :is(#imt-tooltip, #imt-font-popover, .imt-word-action-capsule, #imt-input-loading) {
            box-shadow: 0 2px 0 var(--pt-lip), 0 14px 32px rgba(0, 0, 0, 0.48);
        }
        :host([data-skin="mono"]) #imt-tooltip::before { display: none; }
        :host([data-skin="mono"]) #imt-tooltip::after,
        :host([data-skin="mono"]) .imt-word-title::before {
            background: linear-gradient(180deg, #31B869, #38AB70);
            border: 1px solid rgba(56, 171, 112, .5);
            box-shadow: 0 2px 0 rgba(23, 71, 137, .16);
        }
        :host([data-skin="mono"]) #imt-header {
            background: var(--pt-control);
            color: var(--pt-text);
            border-bottom: 1.5px solid var(--pt-edge);
        }
        :host([data-skin="mono"]) #imt-quick-tooltip .imt-island-shape path { fill: var(--pt-float); stroke: var(--pt-edge); }
        :host([data-skin="mono"]) #imt-quick-tooltip .imt-island-arrow {
            background: var(--pt-float);
            border-color: var(--pt-edge);
        }
        :host([data-skin="mono"]) .imt-capsule-arrow { border-bottom-color: var(--pt-float); }
        :host([data-skin="mono"]) .imt-flip-up .imt-capsule-arrow { border-top-color: var(--pt-float); }
        :host([data-skin="mono"]) #imt-font-reset-btn,
        :host([data-skin="mono"]) :is(.imt-action-btn, .imt-font-step-btn, .imt-ext-settings-link-btn, .imt-capsule-btn, .form-input) {
            color: var(--pt-text);
            background: var(--pt-card);
            border: 1.5px solid var(--pt-edge);
            border-bottom-width: 3px;
            box-shadow: 0 2px 0 var(--pt-lip);
            transition: transform 0.12s ease, box-shadow 0.12s ease, background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
        }
        :host([data-skin="mono"]) #imt-font-reset-btn:hover,
        :host([data-skin="mono"]) :is(.imt-action-btn, .imt-font-step-btn, .imt-ext-settings-link-btn, .imt-capsule-btn):hover {
            background: var(--pt-hover);
            border-color: var(--pt-strong);
            color: var(--pt-text);
            transform: translateY(-1px);
            box-shadow: 0 4px 0 var(--pt-lip);
        }
        :host([data-skin="mono"]) #imt-font-reset-btn:active,
        :host([data-skin="mono"]) :is(.imt-action-btn, .imt-font-step-btn, .imt-ext-settings-link-btn, .imt-capsule-btn):active {
            transform: translateY(2px);
            border-bottom-width: 1px;
            box-shadow: 0 1px 0 var(--pt-lip);
        }
        :host([data-skin="mono"]) .imt-phonetic {
            background: #EEF5FF;
            color: #1D4ED8;
            padding: 2px 8px;
            border-radius: 999px;
            font-size: .82em;
            font-weight: 700;
            margin-left: 6px;
        }
        :host([data-skin="mono"][data-theme="dark"]) .imt-phonetic {
            background: rgba(67, 132, 236, 0.22);
            color: #93C5FD;
        }
        :host([data-skin="mono"]) .imt-speaker,
        :host([data-skin="mono"]) .imt-speaker.imt-ex-speaker {
            border: 1px solid #95B6F9;
            border-bottom-width: 3px;
            border-radius: 999px;
            background: linear-gradient(180deg, #FFFFFF, #EEF5FF);
            box-shadow: 0 2px 0 rgba(41, 118, 255, 0.18);
            color: #1D4ED8;
        }
        :host([data-skin="mono"][data-theme="dark"]) .imt-speaker,
        :host([data-skin="mono"][data-theme="dark"]) .imt-speaker.imt-ex-speaker {
            border-color: #3F67BF;
            background: rgba(67, 132, 236, 0.2);
            box-shadow: 0 2px 0 #174789;
            color: #A8CEF5;
        }
        :host([data-skin="mono"]) .imt-speaker:hover,
        :host([data-skin="mono"]) .imt-speaker.imt-ex-speaker:hover {
            background: #EEF5FF;
            border-color: #2976FF;
            color: #174789;
            transform: translateY(-1px);
            box-shadow: 0 4px 0 rgba(41, 118, 255, 0.28);
        }
        :host([data-skin="mono"][data-theme="dark"]) .imt-speaker:hover,
        :host([data-skin="mono"][data-theme="dark"]) .imt-speaker.imt-ex-speaker:hover {
            background: rgba(67, 132, 236, 0.34);
            border-color: #95B6F9;
            color: #FFFFFF;
            box-shadow: 0 4px 0 #174789;
        }
        :host([data-skin="mono"]) .imt-speaker:active,
        :host([data-skin="mono"]) .imt-speaker.imt-ex-speaker:active {
            transform: translateY(2px);
            border-bottom-width: 1px;
            box-shadow: 0 1px 0 rgba(41, 118, 255, 0.14);
        }
        :host([data-skin="mono"]) .imt-speaker.playing {
            background: linear-gradient(180deg, #2563EB, #1D4ED8);
            border-color: #1E40AF;
            color: #FFFFFF;
            box-shadow: 0 2px 0 #1E3A8A;
        }
        :host([data-skin="mono"]) .imt-pos {
            border-radius: 999px;
            background: linear-gradient(180deg, #2563EB, #1D4ED8);
            border: none;
            box-shadow: 0 2px 0 #1E40AF;
            color: #FFFFFF;
        }
        :host([data-skin="mono"]) .imt-code {
            border: 1px solid #95B6F9;
            border-bottom: 3px solid #4384EC;
            border-radius: 999px;
            background: #EEF5FF;
            color: #174789;
            box-shadow: none;
        }
        :host([data-skin="mono"][data-theme="dark"]) .imt-code {
            border-color: #3F67BF;
            border-bottom-color: #174789;
            background: rgba(67, 132, 236, 0.22);
            color: #A8CEF5;
        }
        :host([data-skin="mono"][data-theme="light"]) #imt-star-btn:hover,
        :host([data-skin="mono"][data-theme="light"]) #imt-quick-star-btn:hover,
        :host([data-skin="mono"][data-theme="light"]) .imt-action-btn.imt-favorited,
        :host([data-skin="mono"][data-theme="light"]) .imt-action-btn.imt-favorited:hover {
            border-color: #F37D42;
            border-bottom-color: #E4551A;
            background: #fef3c7;
            color: #E4551A;
            box-shadow: 0 3px 0 rgba(228, 85, 26, 0.22);
        }
        :host([data-skin="mono"][data-theme="dark"]) #imt-star-btn:hover,
        :host([data-skin="mono"][data-theme="dark"]) #imt-quick-star-btn:hover,
        :host([data-skin="mono"][data-theme="dark"]) .imt-action-btn.imt-favorited,
        :host([data-skin="mono"][data-theme="dark"]) .imt-action-btn.imt-favorited:hover {
            border-color: #F37D42;
            border-bottom-color: #E4551A;
            background: rgba(243, 125, 66, 0.18);
            color: #F37D42;
            box-shadow: 0 3px 0 rgba(0, 0, 0, 0.45);
        }
        :host([data-skin="mono"]) .imt-capsule-btn-ai {
            background: linear-gradient(180deg, #4384EC, #2976FF);
            border: 1px solid #174789;
            border-bottom-width: 3px;
            color: #FFFFFF;
            box-shadow: 0 2px 0 #17468A;
        }
        :host([data-skin="mono"]) .imt-example strong,
        :host([data-skin="mono"]) .imt-meta strong { color: #7E22CE; }
        :host([data-skin="mono"][data-theme="dark"]) .imt-example strong,
        :host([data-skin="mono"][data-theme="dark"]) .imt-meta strong { color: #F472B6; }
        :host([data-skin="mono"]) .imt-pinned {
            color: var(--pt-on-strong) !important;
        }
        :host([data-skin="mono"]) :is(.imt-section, .imt-settings-title, .imt-ext-settings-footer) { border-color: var(--pt-line); }
        :host([data-skin="mono"]) .imt-example {
            background: var(--pt-card);
            border: 1.5px dashed var(--pt-edge);
            box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.35);
        }
        :host([data-skin="mono"][data-theme="dark"]) .imt-example {
            box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.04);
        }
        :host([data-skin="mono"]) :is(.imt-drag-indicator, .imt-capsule-word) { color: var(--pt-secondary); text-shadow: none; }
        :host([data-skin="mono"]) :is(.imt-animal-switch, .imt-switch-status-badge, .imt-token-toggle-btn) {
            background: var(--pt-control); color: var(--pt-text); border-color: var(--pt-edge); box-shadow: none;
        }
        :host([data-skin="mono"]) .imt-animal-switch-checked { background: #31B869; border-color: #38AB70; }
        :host([data-skin="mono"]) .imt-animal-switch-handle { background: #FFFFFF; border-color: var(--pt-edge); box-shadow: 0 1px 3px rgba(0,0,0,0.2); }
        :host([data-skin="mono"]) :is(.imt-spinner, .imt-mini-spinner) { border-color: var(--pt-edge); border-top-color: #2976FF; }
        :host([data-skin="mono"][data-theme="dark"]) :is(.imt-spinner, .imt-mini-spinner) { border-top-color: #60A5FA; }
        :host([data-skin="mono"]) :is(.imt-settings-hint, .imt-settings-hint a) { color: #1D63ED !important; }
        :host([data-skin="mono"][data-theme="dark"]) :is(.imt-settings-hint, .imt-settings-hint a) { color: #93C5FD !important; }
        :host([data-skin="mono"]) #imt-quick-tooltip { filter: drop-shadow(0 6px 0 var(--pt-lip)) drop-shadow(0 14px 26px rgba(0, 0, 0, 0.14)); }
        :host([data-skin="mono"][data-theme="dark"]) #imt-quick-tooltip { filter: drop-shadow(0 6px 0 var(--pt-lip)) drop-shadow(0 14px 28px rgba(0, 0, 0, 0.48)); }
        :host([data-skin="mono"]) .imt-header-actions > .imt-adv-only[style] { background: var(--pt-edge) !important; box-shadow: none; }
        :host([data-skin="mono"]) :is(#imt-content, #imt-settings, .imt-quick-content) { scrollbar-color: var(--pt-edge) var(--pt-card); }
        :host([data-skin="mono"]) .imt-word-action-capsule .imt-capsule-btn:hover { background: var(--pt-hover); color: var(--pt-text); box-shadow: 0 3px 0 var(--pt-lip); }
        :host([data-skin="mono"]) :focus-visible { outline-color: var(--pt-accent-ink); }

        /* 现代极简 & 黑白极简 共享 10 款纯 CSS 背景纹理（亮色/暗色自适应） */
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-theme="light"]) {
            --pt-pat-ink: rgba(15, 23, 42, 0.065);
            --pt-pat-ink-strong: rgba(15, 23, 42, 0.14);
            --pt-pat-soft: rgba(15, 23, 42, 0.032);
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-theme="dark"]) {
            --pt-pat-ink: rgba(255, 255, 255, 0.065);
            --pt-pat-ink-strong: rgba(255, 255, 255, 0.135);
            --pt-pat-soft: rgba(255, 255, 255, 0.032);
        }
        :host([data-skin="modern"][data-theme="light"]) #imt-tooltip {
            background-color: var(--aiu-card, #FFFFFF);
        }
        :host([data-skin="modern"][data-theme="dark"]) #imt-tooltip {
            background-color: #101010;
        }
        :host([data-skin="mono"]) #imt-tooltip {
            background-color: var(--pt-float);
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-modern-bg="dots"]) #imt-tooltip {
            background-image: radial-gradient(circle, var(--pt-pat-ink-strong) 1.2px, transparent 1.4px);
            background-size: 16px 16px;
            background-position: 0 0;
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-modern-bg="grid"]) #imt-tooltip {
            background-image:
                linear-gradient(to right, var(--pt-pat-ink) 1px, transparent 1px),
                linear-gradient(to bottom, var(--pt-pat-ink) 1px, transparent 1px);
            background-size: 18px 18px;
            background-position: 0 0;
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-modern-bg="blueprint"]) #imt-tooltip {
            background-image:
                linear-gradient(to right, var(--pt-pat-ink-strong) 1px, transparent 1px),
                linear-gradient(to bottom, var(--pt-pat-ink-strong) 1px, transparent 1px),
                linear-gradient(to right, var(--pt-pat-ink) 1px, transparent 1px),
                linear-gradient(to bottom, var(--pt-pat-ink) 1px, transparent 1px);
            background-size: 72px 72px, 72px 72px, 18px 18px, 18px 18px;
            background-position: 0 0;
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-modern-bg="dot-grid"]) #imt-tooltip {
            background-image:
                radial-gradient(circle, var(--pt-pat-ink-strong) 1.35px, transparent 1.55px),
                linear-gradient(to right, var(--pt-pat-ink) 1px, transparent 1px),
                linear-gradient(to bottom, var(--pt-pat-ink) 1px, transparent 1px);
            background-size: 24px 24px;
            background-position: -0.5px -0.5px, 0 0, 0 0;
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-modern-bg="diagonal"]) #imt-tooltip {
            background-image: repeating-linear-gradient(-45deg, var(--pt-pat-ink) 0 1px, transparent 1px 12px);
            background-size: auto;
            background-position: 0 0;
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-modern-bg="diamond"]) #imt-tooltip {
            background-image:
                repeating-linear-gradient(45deg, var(--pt-pat-ink) 0 1px, transparent 1px 16px),
                repeating-linear-gradient(-45deg, var(--pt-pat-ink) 0 1px, transparent 1px 16px);
            background-size: auto;
            background-position: 0 0;
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-modern-bg="lined"]) #imt-tooltip {
            background-image: linear-gradient(to bottom, var(--pt-pat-ink) 1px, transparent 1px);
            background-size: 100% 24px;
            background-position: 0 0;
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-modern-bg="checkers"]) #imt-tooltip {
            background-image: conic-gradient(
                var(--pt-pat-soft) 90deg,
                transparent 90deg 180deg,
                var(--pt-pat-soft) 180deg 270deg,
                transparent 270deg
            );
            background-size: 20px 20px;
            background-position: 0 0;
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-modern-bg="staggered"]) #imt-tooltip {
            background-image:
                radial-gradient(circle, var(--pt-pat-ink-strong) 1.15px, transparent 1.35px),
                radial-gradient(circle, var(--pt-pat-ink) 1.15px, transparent 1.35px);
            background-size: 20px 20px;
            background-position: 0 0, 10px 10px;
        }
        :host(:is([data-skin="modern"], [data-skin="mono"])[data-modern-bg="solid"]) #imt-tooltip {
            background-image: none;
        }

        :host button:focus-visible,
        :host select:focus-visible,
        :host input:focus-visible {
            outline: 2px solid #2976FF;
            outline-offset: 2px;
        }

        @media (prefers-reduced-motion: reduce) {
            *,
            *::before,
            *::after {
                animation-duration: 0.001ms !important;
                animation-iteration-count: 1 !important;
                transition-duration: 0.001ms !important;
            }
        }

        @media (prefers-reduced-transparency: reduce) {
            * {
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
            }
        }
`;
    shadow.appendChild(style);

    const dot = document.createElement('div');
    dot.id = 'imt-dot';
    shadow.appendChild(dot);

    const tooltip = document.createElement('div');
    tooltip.id = 'imt-tooltip';

    // 统一精致线性 1.8px SVG 图标库（彻底告别廉价彩色贴纸 Emoji 混搭）
    const IMT_ICONS = {
        grip: '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><circle cx="5" cy="4" r="1.2"/><circle cx="11" cy="4" r="1.2"/><circle cx="5" cy="8" r="1.2"/><circle cx="11" cy="8" r="1.2"/><circle cx="5" cy="12" r="1.2"/><circle cx="11" cy="12" r="1.2"/></svg>',
        sparkle: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.8L20 10.7l-6.1 1.9L12 18.5l-1.9-5.9L4 10.7l6.1-1.9L12 3z"/></svg>',
        starEmpty: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
        starFilled: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
        copy: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
        check: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
        refresh: '<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
        settings: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
        pin: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>',
        close: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        speaker: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
        speakerMini: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>'
    };

    // 完整展开的 HTML 结构，不再进行压缩
    tooltip.innerHTML = `
        <div id="imt-header">
            <span class="imt-drag-indicator" title="按住拖拽窗口">${IMT_ICONS.grip}</span>
            <div class="imt-header-actions">
                <span class="imt-action-btn" id="imt-ai-btn" title="AI 详细解析" style="display:none;">${IMT_ICONS.sparkle}</span>
                <span class="imt-action-btn" id="imt-star-btn" title="加入生词本" style="display:none;">${IMT_ICONS.starEmpty}</span>
                <span class="imt-action-btn" id="imt-copy-btn" title="复制译文">${IMT_ICONS.copy}</span>
                <span class="imt-action-btn imt-adv-only" id="imt-refresh-btn" title="重新翻译">${IMT_ICONS.refresh}</span>
                <span class="imt-action-btn imt-adv-only" id="imt-font-menu-btn" role="button" tabindex="0" aria-haspopup="dialog" aria-controls="imt-font-popover" aria-expanded="false" title="调整译文字号">Aa</span>
                <span class="imt-action-btn imt-adv-only" id="imt-settings-btn" title="快捷设置">${IMT_ICONS.settings}</span>
                <span class="imt-adv-only" style="width:1px; height:14px; background:rgba(128,128,128,.3); margin:0 2px;"></span>
                <span class="imt-action-btn imt-adv-only" id="imt-pin-btn" title="固定在屏幕上">${IMT_ICONS.pin}</span>
                <span class="imt-action-btn imt-adv-only" id="imt-close-btn" title="关闭 (Esc)">${IMT_ICONS.close}</span>
            </div>
        </div>
        <div id="imt-content"></div>
        <div id="imt-settings" style="display: none;"></div>
    `;
    shadow.appendChild(tooltip);

    const fontPopover = document.createElement('div');
    fontPopover.id = 'imt-font-popover'; // id="imt-font-popover"
    fontPopover.setAttribute('role', 'dialog');
    fontPopover.setAttribute('aria-label', '译文字号');
    fontPopover.setAttribute('aria-hidden', 'true');
    fontPopover.innerHTML = `
        <div class="imt-font-popover-title">译文字号</div>
        <div class="imt-font-popover-row">
            <button class="imt-font-step-btn" id="imt-font-dec-btn" type="button" title="减小译文字号" aria-label="减小译文字号">−</button>
            <output id="imt-font-value" aria-live="polite">${formatPopupFontSize(currentFontSize)} px</output>
            <button class="imt-font-step-btn" id="imt-font-inc-btn" type="button" title="增大译文字号" aria-label="增大译文字号">＋</button>
        </div>
        <button id="imt-font-reset-btn" type="button">恢复默认</button>
    `;
    shadow.appendChild(fontPopover);

    const quickTooltip = document.createElement('div');
    quickTooltip.id = 'imt-quick-tooltip';
    // island 有机气泡：背后 SVG 沿不规则轮廓 fill+stroke，前景为内容，末尾为指向箭头
    quickTooltip.innerHTML = `
        <svg class="imt-island-shape" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
            <path d="${ISLAND_CLIP_PATH}" fill="#ffffff" stroke="#dcd8d1" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"></path>
        </svg>
        <div class="imt-island-content">
            <div id="imt-quick-header">
                <div class="imt-header-actions">
                    <span class="imt-action-btn" id="imt-quick-ai-btn" title="AI 详细解析">${IMT_ICONS.sparkle}</span>
                    <span class="imt-action-btn" id="imt-quick-star-btn" title="移出生词本">${IMT_ICONS.starFilled}</span>
                    <span class="imt-action-btn" id="imt-quick-copy-btn" title="复制内容">${IMT_ICONS.copy}</span>
                </div>
            </div>
            <div class="imt-quick-content"></div>
        </div>
        <span class="imt-island-arrow" aria-hidden="true"></span>
    `;
    shadow.appendChild(quickTooltip);

    // ================= 构建单词点击专属悬浮操作胶囊 (Word Action Capsule) =================
    const wordActionCapsule = document.createElement('div');
    wordActionCapsule.id = 'imt-word-action-capsule';
    wordActionCapsule.className = 'imt-word-action-capsule';
    wordActionCapsule.innerHTML = `
        <span class="imt-capsule-arrow"></span>
        <span class="imt-capsule-word" id="imt-capsule-word"></span>
        <button type="button" class="imt-capsule-btn imt-capsule-btn-audio" id="imt-capsule-btn-audio">
            <span class="imt-capsule-icon">${IMT_ICONS.speakerMini}</span>
            <span>读音</span>
        </button>
        <button type="button" class="imt-capsule-btn imt-capsule-btn-ai" id="imt-capsule-btn-ai">
            <span class="imt-capsule-icon">${IMT_ICONS.sparkle}</span>
            <span>AI 解释</span>
        </button>
    `;
    shadow.appendChild(wordActionCapsule);
    applyUISkin();

    const capsuleWordEl = wordActionCapsule.querySelector('#imt-capsule-word');
    const capsuleAudioBtn = wordActionCapsule.querySelector('#imt-capsule-btn-audio');
    const capsuleAiBtn = wordActionCapsule.querySelector('#imt-capsule-btn-ai');

    // 获取内部元素的引用
    const header = tooltip.querySelector('#imt-header');
    const contentBox = tooltip.querySelector('#imt-content');
    const settingsBox = tooltip.querySelector('#imt-settings');
    const quickContentBox = quickTooltip.querySelector('.imt-quick-content');
    const quickAiBtn = quickTooltip.querySelector('#imt-quick-ai-btn');
    const quickStarBtn = quickTooltip.querySelector('#imt-quick-star-btn');
    const quickCopyBtn = quickTooltip.querySelector('#imt-quick-copy-btn');
    const pinBtn = tooltip.querySelector('#imt-pin-btn');
    const closeBtn = tooltip.querySelector('#imt-close-btn');
    const fontMenuBtn = tooltip.querySelector('#imt-font-menu-btn');
    const fontIncBtn = fontPopover.querySelector('#imt-font-inc-btn');
    const fontDecBtn = fontPopover.querySelector('#imt-font-dec-btn');
    const fontValue = fontPopover.querySelector('#imt-font-value');
    const fontResetBtn = fontPopover.querySelector('#imt-font-reset-btn');
    const copyBtn = tooltip.querySelector('#imt-copy-btn');
    const starBtn = tooltip.querySelector('#imt-star-btn');
    const aiBtn = tooltip.querySelector('#imt-ai-btn');
    const settingsBtn = tooltip.querySelector('#imt-settings-btn');
    const refreshBtn = tooltip.querySelector('#imt-refresh-btn');

    // ================= 基础工具函数 =================
    function normalizeWord(word) {
        return String(word || '').toLowerCase().trim();
    }

    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, s => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
        }[s]));
    }

    const PRESERVED_BLOCK_SELECTOR = 'h1,h2,h3,h4,h5,h6,li,p,blockquote,figcaption,td,th,dt,dd,pre,tr,figure,summary,details';
    const GENERIC_BLOCK_TAGS = new Set([
        'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'ASIDE', 'HEADER', 'FOOTER', 'NAV'
    ]);

    function normalizeBlockText(text) {
        return String(text || '').replace(/\s+/g, ' ').trim();
    }

    function isLikelyChineseText(text) {
        const value = String(text || '');
        // 含日语平假名/片假名的文本属于日语，绝不按中文过滤拦截
        if (/[\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF\uFF65-\uFF9F]/.test(value)) return false;
        const hanCount = (value.match(/[\u3400-\u9FFF\uF900-\uFAFF]/g) || []).length;
        if (!hanCount) return false;

        const latinCount = (value.match(/[A-Za-z]/g) || []).length;
        const signalCount = hanCount + latinCount;
        return latinCount === 0 || hanCount / signalCount >= 0.35;
    }

    function getSelectedTextBlock(textNode) {
        let element = textNode.parentElement;
        let nearestGenericBlock = null;

        while (element) {
            // 语义块优先于内层通用 DIV。例如 <li><div>...</div></li> 仍应保留为列表项。
            if (element.matches(PRESERVED_BLOCK_SELECTOR)) return element;
            if (!nearestGenericBlock && GENERIC_BLOCK_TAGS.has(element.tagName)) {
                nearestGenericBlock = element;
            }
            element = element.parentElement;
        }

        return nearestGenericBlock;
    }

    function getSelectedTextBlockType(element) {
        if (!element) return 'line';

        const tagName = element.tagName.toLowerCase();
        // 新闻网站（包括 Reuters）常用 DIV 承载正文段落，统一按段落渲染。
        if (GENERIC_BLOCK_TAGS.has(element.tagName)) return 'p';
        return tagName;
    }

    function extractSelectedBlocks(fragment) {
        const blocks = [];
        let currentBlock = null;

        function flushCurrentBlock() {
            if (!currentBlock) return;

            const text = normalizeBlockText(currentBlock.rawText);
            if (text) {
                blocks.push({
                    type: currentBlock.type,
                    text
                });
            }
            currentBlock = null;
        }

        const walker = document.createTreeWalker(
            fragment,
            NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT
        );

        while (walker.nextNode()) {
            const node = walker.currentNode;

            if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'BR') {
                flushCurrentBlock();
                continue;
            }
            if (node.nodeType !== Node.TEXT_NODE) continue;

            const ownerBlock = getSelectedTextBlock(node);
            const blockKey = ownerBlock || fragment;
            const blockType = getSelectedTextBlockType(ownerBlock);

            if (!currentBlock || currentBlock.key !== blockKey) {
                flushCurrentBlock();
                currentBlock = {
                    key: blockKey,
                    type: blockType,
                    rawText: ''
                };
            }
            currentBlock.rawText += node.nodeValue || '';
        }

        flushCurrentBlock();
        return blocks;
    }

    function getCompleteSelectionBlocks(rawText, detectedBlocks) {
        const canonicalize = value => String(value || '').replace(/\s+/g, '');
        const detectedText = detectedBlocks.map(block => block.text).join('');

        if (detectedBlocks.length && canonicalize(detectedText) === canonicalize(rawText)) {
            return detectedBlocks;
        }

        // 格式识别不完整时只降级结构，绝不能丢弃 selection.toString() 中的任何正文。
        const lines = rawText.split(/\r?\n+/).map(normalizeBlockText).filter(Boolean);
        if (lines.length > 1) {
            return lines.map(line => ({ type: 'line', text: line }));
        }
        return [{ type: 'text', text: rawText }];
    }

    function getSelectionFormat(selection) {
        const rawText = selection.toString().trim();
        if (!rawText || !selection.rangeCount) return null;

        const fragment = selection.getRangeAt(0).cloneContents();
        const blocks = getCompleteSelectionBlocks(rawText, extractSelectedBlocks(fragment));
        const text = (blocks && blocks.length > 0)
            ? blocks.map(block => block.text).join('\n')
            : rawText;

        return {
            text,
            blocks
        };
    }

    // ================= 语音播放模块 =================
    let localTtsPlayToken = 0;
    let currentAudioSource = null;
    let sharedAudioCtx = null;

    if (window.speechSynthesis) {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
    }

    function isEdgeBrowser() {
        return navigator.userAgent.includes("Edg/");
    }

    function sendTtsRuntimeMessage(payload, requestToken, onFailure) {
        if (!isChromeExtensionRuntime() || typeof chrome.runtime.sendMessage !== 'function') {
            return false;
        }
        try {
            chrome.runtime.sendMessage(payload, (response) => {
                if (requestToken !== null && requestToken !== localTtsPlayToken) return;
                if (response && response.aborted) return;
                const lastError = (typeof chrome !== 'undefined' && chrome.runtime)
                    ? chrome.runtime.lastError
                    : { message: 'Extension context invalidated' };
                if (lastError || !response || response.success === false) {
                    if (typeof onFailure === 'function') onFailure();
                }
            });
            return true;
        } catch (e) {
            return false;
        }
    }

    function playAudioUrlViaGmXhr(url, requestToken, onFallback) {
        if (typeof GM_xmlhttpRequest !== 'function' || !(window.AudioContext || window.webkitAudioContext)) {
            return false;
        }
        try {
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                responseType: 'arraybuffer',
                timeout: 5000,
                onload: (res) => {
                    if (requestToken !== localTtsPlayToken) return;
                    if (res.status >= 200 && res.status < 300 && res.response) {
                        try {
                            const AudioCtx = window.AudioContext || window.webkitAudioContext;
                            if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
                                sharedAudioCtx = new AudioCtx();
                            }
                            if (sharedAudioCtx.state === 'suspended') {
                                sharedAudioCtx.resume().catch(() => {});
                            }
                            sharedAudioCtx.decodeAudioData(res.response.slice(0), (audioBuffer) => {
                                if (requestToken !== localTtsPlayToken) return;
                                const source = sharedAudioCtx.createBufferSource();
                                source.buffer = audioBuffer;
                                source.connect(sharedAudioCtx.destination);
                                currentAudioSource = source;
                                source.onended = () => {
                                    if (currentAudioSource === source) currentAudioSource = null;
                                };
                                source.start(0);
                            }, () => {
                                if (requestToken === localTtsPlayToken && typeof onFallback === 'function') onFallback();
                            });
                            return;
                        } catch (audioErr) {}
                    }
                    if (requestToken === localTtsPlayToken && typeof onFallback === 'function') onFallback();
                },
                onerror: () => {
                    if (requestToken === localTtsPlayToken && typeof onFallback === 'function') onFallback();
                },
                ontimeout: () => {
                    if (requestToken === localTtsPlayToken && typeof onFallback === 'function') onFallback();
                }
            });
            return true;
        } catch (e) {
            return false;
        }
    }

    function detectTtsLanguage(text, langHint = '') {
        const clean = String(text || '').trim();
        if (langHint === 'ja') return 'ja';
        if (langHint === 'zh') return 'zh';
        if (/[\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF\uFF65-\uFF9F]/.test(clean)) return 'ja';
        if (langHint === 'en') return 'en';
        if (/[\u4E00-\u9FFF]/.test(clean) && !/[A-Za-z]/.test(clean)) return 'zh';
        return 'en';
    }

    function stopCurrentAudio() {
        localTtsPlayToken++;
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        if (currentAudioSource) {
            try { currentAudioSource.stop(); } catch (e) {}
            try { currentAudioSource.disconnect(); } catch (e) {}
            currentAudioSource = null;
        }
        if (currentAudio) {
            currentAudio.pause();
            currentAudio.currentTime = 0;
            currentAudio.src = "";
            currentAudio = null;
        }
        if (isChromeExtensionRuntime() && typeof chrome.runtime.sendMessage === 'function') {
            for (const payload of [{ type: 'EDGE_TTS_STOP' }, { type: 'LOCAL_TTS_STOP' }, { type: 'KOKORO_TTS_STOP' }]) {
                try {
                    const p = chrome.runtime.sendMessage(payload);
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                } catch (e) {}
            }
        }
    }

    function playAudio(text, langHint = '') {
        if (!text) return;
        stopCurrentAudio();

        const resolvedLang = detectTtsLanguage(text, langHint);
        const engine = CONFIG.ttsEngine || 'edge';

        // 0. 如果配置为本地原生伴侣服务 (Sherpa-ONNX / Kokoro + MeloTTS 双引擎) 或旧版 kokoro
        if (engine === 'local_service' || engine === 'kokoro') {
            playLocalServiceTTS(text);
            return;
        }

        // 1. 统一微软 Edge 神经语音发音（Chrome 扩展通过 Offscreen直连，Edge 浏览器优先本地自然语音，失败优雅回退有道）
        if (engine === 'edge') {
            playEdgeNeuralTTS(text, resolvedLang);
            return;
        }

        // 2. 有道在线发音（自动区分英文与日语）
        playYoudaoTTS(text, resolvedLang);
    }

    const prefetchedEdgeKeys = new Set();

    function prefetchEdgeNeuralTTS(text, langHint = '') {
        if (!isChromeExtensionRuntime() || typeof chrome.runtime.sendMessage !== 'function') return;
        if ((CONFIG.ttsEngine || 'edge') !== 'edge') return;
        const clean = String(text || '').trim();
        if (!clean || clean.length > 160) return;

        const resolvedLang = detectTtsLanguage(clean, langHint);
        const key = `${resolvedLang}|${clean}`;
        if (prefetchedEdgeKeys.has(key)) return;
        if (prefetchedEdgeKeys.size >= 120) {
            const first = prefetchedEdgeKeys.values().next().value;
            prefetchedEdgeKeys.delete(first);
        }
        prefetchedEdgeKeys.add(key);

        try {
            const p = chrome.runtime.sendMessage({
                type: 'EDGE_TTS_PREFETCH',
                text: clean,
                langHint: resolvedLang
            });
            if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (e) {}
    }

    function playEdgeNeuralTTS(text, langHint = '') {
        const resolvedLang = detectTtsLanguage(text, langHint);
        const requestToken = localTtsPlayToken;

        // Chrome 扩展模式：统一经 background + Offscreen 调用微软 Edge 在线神经语音 (支持英/日/中单词与例句)
        if (sendTtsRuntimeMessage({
            type: 'EDGE_TTS_PLAY',
            text,
            langHint: resolvedLang
        }, requestToken, () => playYoudaoTTS(text, resolvedLang))) {
            return;
        }

        // 油猴脚本 / 非扩展环境：若在 Edge 浏览器则使用原生 Edge 自然语音，否则回退到有道 + 系统语音
        if (isEdgeBrowser() && window.speechSynthesis) {
            playEdgeJennyTTS(text, resolvedLang);
            return;
        }

        playYoudaoTTS(text, resolvedLang);
    }

    function playLocalServiceTTS(text) {
        const resolvedLang = detectTtsLanguage(text);
        const baseUrl = (CONFIG.localTtsUrl || GM_getValue('lexipro_local_tts_url', 'http://127.0.0.1:18080')).replace(/\/+$/, '');
        const voice = CONFIG.kokoroVoice || 'af_heart';
        const url = `${baseUrl}/tts?text=${encodeURIComponent(text)}&voice=${encodeURIComponent(voice)}&speed=1.0`;

        stopCurrentAudio();
        const requestToken = localTtsPlayToken;

        // 1. Chrome 扩展环境：通过后台与 Offscreen 代理拉取并播放，彻底绕过 HTTPS 网站 (如 Reuters/Reddit/X) 的 Mixed Content、PNA 与 CSP 限制
        if (sendTtsRuntimeMessage({ type: 'LOCAL_TTS_PLAY', url }, requestToken, () => playYoudaoTTS(text))) {
            return;
        }

        // 2. 油猴脚本环境：优先经 GM_xmlhttpRequest + Web Audio 解码播放
        if (playAudioUrlViaGmXhr(url, requestToken, () => playYoudaoTTS(text))) {
            return;
        }

        const audio = new Audio(url);
        currentAudio = audio;

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(err => {
                if (requestToken !== localTtsPlayToken) return;
                if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
                    return;
                }
                playYoudaoTTS(text, resolvedLang);
            });
        }
    }

    function playKokoroTTS(text) {
        const requestToken = localTtsPlayToken;
        if (sendTtsRuntimeMessage({
            type: 'KOKORO_TTS_PLAY',
            text: text,
            voice: CONFIG.kokoroVoice || 'af_heart',
            speed: 1.0
        }, requestToken, () => playYoudaoTTS(text))) {
            return;
        }
        // 油猴脚本或无扩展宿主环境：回退到有道词典
        playYoudaoTTS(text);
    }

    function playYoudaoTTS(text, langHint = '') {
        const resolvedLang = detectTtsLanguage(text, langHint);
        let url;
        if (resolvedLang === 'ja') {
            url = `https://dict.youdao.com/dictvoice?le=jap&audio=${encodeURIComponent(text)}`;
        } else if (resolvedLang === 'zh') {
            url = `https://dict.youdao.com/dictvoice?le=zh&audio=${encodeURIComponent(text)}`;
        } else {
            url = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(text)}&type=2`;
        }
        const requestToken = localTtsPlayToken;

        // 1. Chrome 扩展环境：走后台 + Offscreen 代理播放，彻底规避 X 等站点的 CSP media-src 拦截
        if (sendTtsRuntimeMessage({ type: 'LOCAL_TTS_PLAY', url }, requestToken, () => fallbackSpeechSynthesis(text, resolvedLang))) {
            return;
        }

        // 2. 油猴脚本或扩展上下文失效时：经 GM_xmlhttpRequest + Web Audio 解码播放，失败则回退到 SpeechSynthesis
        if (playAudioUrlViaGmXhr(url, requestToken, () => fallbackSpeechSynthesis(text, resolvedLang))) {
            return;
        }

        try {
            currentAudio = new Audio(url);
            const playPromise = currentAudio.play();
            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch(err => {
                    // 若受浏览器用户交互限制 (NotAllowedError) 或用户快速切换中断 (AbortError)，优雅退出且绝不在控制台打 console.error
                    if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
                        return;
                    }
                    fallbackSpeechSynthesis(text, resolvedLang);
                });
            }
        } catch (e) {
            fallbackSpeechSynthesis(text, resolvedLang);
        }
    }

    function playEdgeJennyTTS(text, langHint = '') {
        const resolvedLang = detectTtsLanguage(text, langHint);
        const utterance = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices();
        let selectedVoice = null;
        if (resolvedLang === 'ja') {
            selectedVoice = voices.find(v => v.name.includes('Nanami') && v.name.includes('Online')) ||
                            voices.find(v => v.name.includes('Online') && v.lang.startsWith('ja')) ||
                            voices.find(v => v.lang.startsWith('ja'));
        } else if (resolvedLang === 'zh') {
            selectedVoice = voices.find(v => v.name.includes('Xiaoxiao') && v.name.includes('Online')) ||
                            voices.find(v => v.name.includes('Online') && v.lang.startsWith('zh')) ||
                            voices.find(v => v.lang.startsWith('zh'));
        } else {
            selectedVoice = voices.find(v => v.name === 'Microsoft Jenny Online (Natural) - English (United States)') ||
                            voices.find(v => v.name.includes('Aria') && v.name.includes('Online')) ||
                            voices.find(v => v.name.includes('Jenny') && v.name.includes('Online')) ||
                            voices.find(v => v.name.includes('Online') && v.lang.startsWith('en'));
        }

        if (selectedVoice) {
            utterance.voice = selectedVoice;
            utterance.lang = selectedVoice.lang;
        } else {
            playYoudaoTTS(text, resolvedLang);
            return;
        }
        utterance.rate = 0.95;
        window.speechSynthesis.speak(utterance);
    }

    function fallbackSpeechSynthesis(text, langHint = '') {
        if (!window.speechSynthesis) return;
        const resolvedLang = detectTtsLanguage(text, langHint);
        const utterance = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices();
        let selectedVoice = null;
        if (resolvedLang === 'ja') {
            selectedVoice = voices.find(v => /Microsoft.*Nanami|Microsoft.*Haruka|Google 日本語/i.test(v.name) && v.lang.startsWith('ja')) ||
                            voices.find(v => v.lang.startsWith('ja'));
            utterance.lang = selectedVoice?.lang || 'ja-JP';
        } else if (resolvedLang === 'zh') {
            selectedVoice = voices.find(v => /Microsoft.*Xiaoxiao|Google 普通话/i.test(v.name) && v.lang.startsWith('zh')) ||
                            voices.find(v => v.lang.startsWith('zh'));
            utterance.lang = selectedVoice?.lang || 'zh-CN';
        } else {
            selectedVoice = voices.find(v => /Microsoft.*Aria|Microsoft.*Jenny|Google US English/i.test(v.name) && v.lang.startsWith('en')) ||
                            voices.find(v => v.lang === 'en-US') ||
                            voices.find(v => v.lang.startsWith('en'));
            utterance.lang = selectedVoice?.lang || 'en-US';
        }
        if (selectedVoice) {
            utterance.voice = selectedVoice;
        }
        utterance.rate = 0.95;
        window.speechSynthesis.speak(utterance);
    }

    function playHighlightedWordAudio(word) {
        const key = normalizeWord(word);
        const info = vocabMap.get(key);
        playAudio(info?.originalWord || word, info?.lang || '');
    }

    // ================= Notion 增量同步算法 (SWR) =================

    // 封装通用 Notion API 请求
    function requestNotion(url, method = 'POST', data = null) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method,
                url,
                headers: {
                    'Authorization': `Bearer ${CONFIG.notionToken}`,
                    'Notion-Version': '2022-06-28',
                    'Content-Type': 'application/json'
                },
                data: data ? JSON.stringify(data) : null,
                onload: res => {
                    if (res.status >= 200 && res.status < 300) {
                        try {
                            resolve(JSON.parse(res.responseText));
                        } catch (e) {
                            resolve(res.responseText);
                        }
                    } else {
                        reject(new Error(`HTTP ${res.status}`));
                    }
                },
                onerror: reject
            });
        });
    }

    // SWR 核心逻辑：读取本地词库并渲染 -> 若配置了 Notion 则后台发起增量同步
    async function syncVocabData() {
        if (isCurrentSiteExcluded()) {
            clearPageHighlights();
            return;
        }
        const cachedDataStr = GM_getValue(CACHE_KEYS.data);
        const lastSyncTime = GM_getValue(CACHE_KEYS.syncTime) || 0;
        const now = Date.now();
        const hasNotionConfig = Boolean(CONFIG.notionToken && CONFIG.notionDatabaseId);

        let cachedWords = [];
        if (cachedDataStr) {
            try {
                const parsed = typeof cachedDataStr === 'string' ? JSON.parse(cachedDataStr) : cachedDataStr;
                if (Array.isArray(parsed)) cachedWords = parsed;
            } catch (e) {}
        }

        // 0. 未配置 Notion 时：直接启用开箱即用的纯本地生词本与网页生词高亮
        if (!hasNotionConfig) {
            clearPageHighlights();
            vocabMap = new Map(cachedWords.filter(it => it && it.word).map(item => [normalizeWord(item.word), item]));
            globalRegex = buildRegex([...vocabMap.keys()]);
            if (globalRegex) {
                scanPage(globalRegex);
                observeDynamicContent(globalRegex);
            }
            return;
        }

        // 1. 已配置 Notion 且有缓存未过期：极速使用缓存并后台增量拉取
        if (cachedWords.length > 0 && (now - lastSyncTime < CONFIG.cacheTTL)) {
            currentMaxNo = GM_getValue(CACHE_KEYS.maxNo) || 0;
            noColumnName = GM_getValue(CACHE_KEYS.colName) || null;

            vocabMap = new Map(cachedWords.map(item => [item.word, item]));
            globalRegex = buildRegex([...vocabMap.keys()]);

            if (globalRegex) {
                scanPage(globalRegex);
                observeDynamicContent(globalRegex);
            }

            // 2. 异步触发后台增量拉取，不阻塞当前页面
            fetchDeltaUpdates(lastSyncTime, cachedWords);

        } else {
            // 没有缓存时，首次全量拉取并合并已有的纯本地生词
            try {
                const allWords = await fetchFromNotion(null);
                const localOnlyWords = cachedWords.filter(w => w && String(w.id || '').startsWith('local_'));
                const mergedMap = new Map(localOnlyWords.map(w => [normalizeWord(w.word), w]));
                allWords.forEach(w => mergedMap.set(normalizeWord(w.word), w));
                updateLocalState(Array.from(mergedMap.values()));
            } catch (err) {
                // 网络失败时仍保底挂载本地缓存高亮
                vocabMap = new Map(cachedWords.map(item => [item.word, item]));
                globalRegex = buildRegex([...vocabMap.keys()]);
                if (globalRegex) {
                    scanPage(globalRegex);
                    observeDynamicContent(globalRegex);
                }
            }
        }
    }

    // 增量拉取逻辑 (Delta Fetch)
    async function fetchDeltaUpdates(lastSyncTime, currentCachedWords) {
        // 构建过滤器：只拉取修改时间大于上次同步时间的数据
        const filter = {
            "timestamp": "last_edited_time",
            "last_edited_time": { "after": new Date(lastSyncTime).toISOString() }
        };

        try {
            const updatedWords = await fetchFromNotion(filter);

            if (updatedWords.length > 0) {
                console.log(`[Popup Translation] 🔄 后台增量发现 ${updatedWords.length} 个新变动。`);

                // 将新变动的数据合入内存 Map
                updatedWords.forEach(item => vocabMap.set(item.word, item));

                const updatedAllWords = Array.from(vocabMap.values());

                // 保存更新后的全量数据到本地缓存
                GM_setValue(CACHE_KEYS.data, JSON.stringify(updatedAllWords));
                GM_setValue(CACHE_KEYS.syncTime, Date.now());
                GM_setValue(CACHE_KEYS.maxNo, currentMaxNo);
                if (noColumnName) GM_setValue(CACHE_KEYS.colName, noColumnName);

                // 重新挂载高亮正则，点亮刚才在后台拉取的新词
                globalRegex = buildRegex([...vocabMap.keys()]);
                if (globalRegex) scanPage(globalRegex);

            } else {
                // 如果没有新变动，仅更新同步时间戳
                GM_setValue(CACHE_KEYS.syncTime, Date.now());
            }
        } catch(e) {
            console.error('[Popup Translation] ⚠️ 后台增量同步失败', e);
        }
    }

    // 拉取执行逻辑 (支持分页和限流控制)
    async function fetchFromNotion(filterObj) {
        const fetchedWords = [];
        let hasMore = true;
        let nextCursor = undefined;
        const url = `https://api.notion.com/v1/databases/${CONFIG.notionDatabaseId}/query`;

        while (hasMore) {
            const body = {};
            if (nextCursor) body.start_cursor = nextCursor;
            if (filterObj) body.filter = filterObj;

            const res = await requestNotion(url, 'POST', body);

            if (res && res.results) {
                for (let page of res.results) {
                    const wordArr = page.properties['Words']?.title;
                    const meaningArr = page.properties['Meaning']?.rich_text;

                    const word = wordArr && wordArr.length > 0 ? wordArr[0].plain_text : '';
                    if (!word) continue;
                    const meaning = meaningArr && meaningArr.length > 0 ? meaningArr[0].plain_text : '暂无释义';

                    // 动态探测自增列列名
                    if (!noColumnName) {
                        const possibleNames = ['# ID', 'ID', '# No', 'No', 'id'];
                        noColumnName = possibleNames.find(name => page.properties[name]) || null;
                    }

                    // 更新最大的自增序号
                    if (noColumnName && page.properties[noColumnName]) {
                        const noVal = page.properties[noColumnName]?.number;
                        if (typeof noVal === 'number' && noVal > currentMaxNo) {
                            currentMaxNo = noVal;
                        }
                    }

                    fetchedWords.push({
                        word: normalizeWord(word),
                        originalWord: word,
                        exp: meaning,
                        id: page.id
                    });
                }
            }

            hasMore = res.has_more;
            nextCursor = res.next_cursor;

            // Notion 速率限制：每秒3次，设定350ms的安全延迟间隔
            if (hasMore) await new Promise(r => setTimeout(r, 350));
        }

        return fetchedWords;
    }

    // 更新本地内存与缓存的状态
    function updateLocalState(allWords) {
        vocabMap = new Map(allWords.map(item => [item.word, item]));
        GM_setValue(CACHE_KEYS.data, JSON.stringify(allWords));
        GM_setValue(CACHE_KEYS.syncTime, Date.now());
        GM_setValue(CACHE_KEYS.maxNo, currentMaxNo);
        if (noColumnName) GM_setValue(CACHE_KEYS.colName, noColumnName);

        globalRegex = buildRegex([...vocabMap.keys()]);
        if (globalRegex) {
            scanPage(globalRegex);
            observeDynamicContent(globalRegex);
        }
    }

    // 仅保存当前内存中的 Map 到本地磁盘缓存
    function saveVocabToCache() {
        const allWords = Array.from(vocabMap.values());
        GM_setValue(CACHE_KEYS.data, JSON.stringify(allWords));
    }

    // ================= 页面文本高亮系统 =================

    // 构建用于匹配文本节点的正则表达式
    function buildRegex(words) {
        const escaped = words
            .filter(Boolean)
            .sort((a, b) => b.length - a.length)
            .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

        if (!escaped.length) return null;
        return new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi');
    }

    // 判断该 DOM 节点是否需要跳过（比如本身就在高亮块里，或者是 script 标签）
    function shouldSkipNode(node) {
        const parent = node.parentNode;
        if (!parent || parent.nodeType !== 1 || SKIP_TAGS.has(parent.nodeName)) return true;
        if (parent.isContentEditable) return true;
        if (parent.closest) {
            if (parent.closest(`.${CONFIG.highlightClass}, .lexipro-site-fab-container, #imt-shadow-host, #fr-progress-panel, .fluent-read-bilingual-content, .immersive-translate-target-translation`)) {
                return true;
            }
            if (parent.closest('nav, footer, [role="navigation"], [role="marquee"], [role="menubar"], [role="tablist"], [role="button"], [aria-hidden="true"], [contenteditable="true"], [translate="no"], .notranslate, .sr-only, .visually-hidden')) {
                return true;
            }
            const topHeader = parent.closest('header');
            if (topHeader && !topHeader.closest('article, main')) {
                return true;
            }
        }
        try {
            const cs = window.getComputedStyle && window.getComputedStyle(parent);
            if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) {
                return true;
            }
        } catch (e) {}
        if (!node.nodeValue || !/[A-Za-z]/.test(node.nodeValue)) return true;
        return false;
    }

    function isFlexOrGridParent(element) {
        if (!element || element.nodeType !== Node.ELEMENT_NODE) return false;
        try {
            const display = window.getComputedStyle(element).display || '';
            return display.includes('flex') || display.includes('grid');
        } catch (e) {
            return false;
        }
    }

    // 对特定的文本节点执行正则匹配与高亮 span 的替换
    function highlightTextNode(textNode, regex) {
        if (!regex || shouldSkipNode(textNode)) return;

        const text = textNode.nodeValue;
        regex.lastIndex = 0;

        if (!regex.test(text)) return;
        regex.lastIndex = 0;

        const frag = document.createDocumentFragment();
        let lastIndex = 0;
        let match;

        while ((match = regex.exec(text)) !== null) {
            const raw = match[0];
            const key = normalizeWord(raw);

            if (!vocabMap.has(key)) continue;

            if (match.index > lastIndex) {
                frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
            }

            const span = document.createElement('span');
            span.className = CONFIG.highlightClass;
            span.textContent = raw;
            span.dataset.word = key;

            // 挂载移入与移出的交互事件
            span.addEventListener('mouseenter', handleHighlightEnter);
            span.addEventListener('mouseleave', handleHighlightLeave);

            frag.appendChild(span);
            lastIndex = regex.lastIndex;
        }

        if (lastIndex < text.length) {
            frag.appendChild(document.createTextNode(text.slice(lastIndex)));
        }

        const parent = textNode.parentNode;
        if (!parent) return;

        if (isFlexOrGridParent(parent)) {
            const wrapper = document.createElement('span');
            wrapper.className = 'notion-vocab-inline-container';
            wrapper.appendChild(frag);
            parent.replaceChild(wrapper, textNode);
        } else {
            parent.replaceChild(frag, textNode);
        }
    }

    // 全局扫描页面
    function scanPage(regex, root = document.body) {
        if (isCurrentSiteExcluded()) return;
        if (!regex) return;

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                return shouldSkipNode(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
            }
        });

        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);

        for (const node of nodes) {
            highlightTextNode(node, regex);
        }
    }

    // 观察器：监控动态插入的页面内容（例如无限滚动瀑布流）
    function observeDynamicContent(regex) {
        if (isCurrentSiteExcluded()) return;
        if (vocabObserver) {
            try { vocabObserver.disconnect(); } catch (e) {}
            vocabObserver = null;
        }
        vocabObserver = new MutationObserver(mutations => {
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (node.nodeType === Node.TEXT_NODE) {
                        highlightTextNode(node, regex);
                    } else if (node.nodeType === Node.ELEMENT_NODE && !SKIP_TAGS.has(node.nodeName)) {
                        scanPage(regex, node);
                    }
                }
            }
        });

        vocabObserver.observe(document.body, { childList: true, subtree: true });
    }

    // ================= 弹窗生命周期与交互管理 =================

    // 渲染极简查词界面
    function renderQuickDict(word, { syncMainState = true } = {}) {
        const info = vocabMap.get(normalizeWord(word));
        if (!info) return `<div class="imt-translation">${escapeHtml(word)}</div>`;

        if (syncMainState) {
            currentTranslatedWord = normalizeWord(word);
            isStarred = true;
            updateStarUI();
        }

        let expHtml = escapeHtml(info.exp || '暂无释义').replace(/\n/g, '<br>');

        return `
            <div class="imt-word-title">
                ${escapeHtml(info.originalWord || word)}
                <span class="imt-speaker" data-text="${escapeHtml(info.originalWord || word)}" data-lang="${escapeHtml(info.lang || '')}" title="点击朗读发音">${IMT_ICONS.speaker}</span>
            </div>
            <div class="imt-quick-exp">
                ${expHtml}
            </div>
        `;
    }

    function isMainTooltipShowingDetail() {
        return tooltip.style.display === 'flex' && !tooltip.classList.contains('quick-mode');
    }

    function updateHighlightPopupStarUI(word) {
        const starred = vocabMap.has(normalizeWord(word));
        quickStarBtn.innerHTML = starred ? IMT_ICONS.starFilled : IMT_ICONS.starEmpty;
        quickStarBtn.classList.toggle('imt-favorited', starred);
        quickStarBtn.title = starred ? '从生词本移除' : '加入生词本';
        quickStarBtn.style.color = '';
    }

    function closeHighlightPopup() {
        quickTooltip.style.opacity = '0';
        setTimeout(() => {
            if (quickTooltip.style.opacity === '0') {
                quickTooltip.style.display = 'none';
                quickTooltip.dataset.word = '';
                quickTooltip.dataset.lookupText = '';
            }
        }, 150);
    }

    function showHighlightPopup(target, word) {
        clearTimeout(highlightPopupHideTimeout);

        const key = normalizeWord(word);
        quickTooltip.dataset.word = key;
        quickTooltip.dataset.lookupText = key;
        quickContentBox.innerHTML = renderQuickDict(word, { syncMainState: false });
        updateHighlightPopupStarUI(key);
        quickTooltip.style.display = 'block';

        const rect = target.getBoundingClientRect();
        let x = rect.left + window.scrollX;
        let y = rect.bottom + window.scrollY + 2;

        const tRect = quickTooltip.getBoundingClientRect();
        if (x + tRect.width > window.innerWidth + window.scrollX - 8) {
            x = window.innerWidth + window.scrollX - tRect.width - 8;
        }
        if (y + tRect.height > window.innerHeight + window.scrollY - 8) {
            // 下方空间不足时翻到词上方，箭头同步翻转朝下
            y = rect.top + window.scrollY - tRect.height - 2;
            quickTooltip.classList.add('imt-flip-up');
        } else {
            quickTooltip.classList.remove('imt-flip-up');
        }

        quickTooltip.style.left = `${Math.max(8, x)}px`;
        quickTooltip.style.top = `${Math.max(8, y)}px`;

        if (CONFIG.autoPronounce) {
            playHighlightedWordAudio(word);
        }
        requestAnimationFrame(() => quickTooltip.style.opacity = '1');
    }

    // 鼠标移入生词 → 弹出 island 动森不规则气泡（速查释义）
    function handleHighlightEnter(e) {
        clearTimeout(hideTimeout);
        clearTimeout(highlightPopupHideTimeout);
        const target = e.target;
        const word = target.dataset.word;
        hoverTimeout = setTimeout(() => {
            showHighlightPopup(target, word);
        }, 150);
    }

    // 鼠标移出生词
    function handleHighlightLeave() {
        clearTimeout(hoverTimeout);
        if (quickTooltip.style.display === 'block') {
            highlightPopupHideTimeout = setTimeout(() => closeHighlightPopup(), 80);
            return;
        }

        // 只有在极简生词模式下，鼠标移开才会触发自动消失
        if (tooltip.classList.contains('quick-mode') && !isPinned && !isDragging) {
            hideTimeout = setTimeout(() => closeTooltip(), 80);
        }
    }

    // 允许鼠标进入弹窗本体时不消失
    tooltip.addEventListener('mouseenter', () => clearTimeout(hideTimeout));
    tooltip.addEventListener('mouseleave', () => {
        // 同理，只有在极简模式离开弹窗时才会自动消失
        if (tooltip.classList.contains('quick-mode') && !isPinned && !isDragging) {
            hideTimeout = setTimeout(() => closeTooltip(), 80);
        }
    });
    quickTooltip.addEventListener('mouseenter', () => clearTimeout(highlightPopupHideTimeout));
    quickTooltip.addEventListener('mouseleave', () => {
        highlightPopupHideTimeout = setTimeout(() => closeHighlightPopup(), 80);
    });

    // 鼠标悬停在词典/例句喇叭上时静默预取音频（绝不自动出声，仅消除点击后 1～2s 等待）
    let speakerPrefetchTimer = null;
    const handleSpeakerHoverPrefetch = (e) => {
        const speaker = e.target?.closest?.('.imt-speaker');
        if (!speaker) return;
        const text = speaker.dataset?.text || speaker.dataset?.word || '';
        const lang = speaker.dataset?.lang || '';
        if (!text) return;
        clearTimeout(speakerPrefetchTimer);
        speakerPrefetchTimer = setTimeout(() => {
            prefetchEdgeNeuralTTS(text, lang);
        }, 80);
    };
    tooltip.addEventListener('mouseover', handleSpeakerHoverPrefetch);
    quickTooltip.addEventListener('mouseover', handleSpeakerHoverPrefetch);

    // 统一销毁弹窗方法
    function closeTooltip({ stopAudio = false } = {}) {
        if (stopAudio) stopCurrentAudio();
        setFontPopoverOpen(false);
        setSettingsOpen(false);
        tooltip.style.opacity = '0';
        setTimeout(() => { if (!isPinned) tooltip.style.display = 'none'; }, 150);
    }

    // 弹窗内部的发音喇叭点击事件：严格遵循用户点击发音手势，多次点击可重复朗读（携带语言提示）
    contentBox.addEventListener('click', (e) => {
        const speaker = e.target.closest('.imt-speaker');
        if (speaker) {
            e.stopPropagation();
            playAudio(speaker.getAttribute('data-text'), speaker.getAttribute('data-lang') || '');
        }
    });
    quickContentBox.addEventListener('click', (e) => {
        const speaker = e.target.closest('.imt-speaker');
        if (speaker) {
            e.stopPropagation();
            playAudio(speaker.getAttribute('data-text'), speaker.getAttribute('data-lang') || '');
        }
    });

    function formatPopupFontSize(fontSize) {
        return Number.isInteger(fontSize) ? String(fontSize) : fontSize.toFixed(1);
    }

    function updateFontToolbarState() {
        const atMin = currentFontSize <= POPUP_FONT_SIZE.min;
        const atMax = currentFontSize >= POPUP_FONT_SIZE.max;
        const atDefault = currentFontSize === POPUP_FONT_SIZE.defaultValue;

        fontDecBtn.classList.toggle('imt-disabled', atMin);
        fontIncBtn.classList.toggle('imt-disabled', atMax);
        fontResetBtn.classList.toggle('imt-disabled', atDefault);
        fontDecBtn.setAttribute('aria-disabled', String(atMin));
        fontIncBtn.setAttribute('aria-disabled', String(atMax));
        fontResetBtn.setAttribute('aria-disabled', String(atDefault));
        fontDecBtn.disabled = atMin;
        fontIncBtn.disabled = atMax;
        fontResetBtn.disabled = atDefault;
        fontDecBtn.title = `减小弹框字号（当前 ${formatPopupFontSize(currentFontSize)} px）`;
        fontIncBtn.title = `增大弹框字号（当前 ${formatPopupFontSize(currentFontSize)} px）`;
        fontMenuBtn.title = `调整译文字号（当前 ${formatPopupFontSize(currentFontSize)} px）`;
        fontValue.textContent = `${formatPopupFontSize(currentFontSize)} px`;
    }

    function updateFontPopoverPosition() {
        if (!isFontPopoverOpen || typeof tooltip.getBoundingClientRect !== 'function') return;
        const rect = tooltip.getBoundingClientRect();
        if (!rect || (!rect.width && !rect.height)) return;
        const isFixed = tooltip.classList.contains('imt-fixed-mode');
        const scrollX = isFixed ? 0 : window.scrollX;
        const scrollY = isFixed ? 0 : window.scrollY;

        fontPopover.style.position = isFixed ? 'fixed' : 'absolute';
        fontPopover.style.top = `${rect.top + scrollY + 48}px`;
        fontPopover.style.left = `${Math.max(8, rect.right + scrollX - 216 - 12)}px`;
    }

    function setFontPopoverOpen(open) {
        isFontPopoverOpen = Boolean(open);
        tooltip.classList.toggle('imt-font-popover-open', isFontPopoverOpen);
        fontPopover.classList.toggle('imt-open', isFontPopoverOpen);
        fontPopover.setAttribute('aria-hidden', String(!isFontPopoverOpen));
        fontMenuBtn.setAttribute('aria-expanded', String(isFontPopoverOpen));
        fontMenuBtn.classList.toggle('imt-pinned', isFontPopoverOpen);
        if (isFontPopoverOpen) {
            updateFontToolbarState();
            updateFontPopoverPosition();
        }
    }

    function applyPopupFontSize(fontSize, persist = true) {
        const numericSize = Number(fontSize);
        if (!Number.isFinite(numericSize)) return;

        currentFontSize = Math.min(
            POPUP_FONT_SIZE.max,
            Math.max(POPUP_FONT_SIZE.min, Math.round(numericSize))
        );
        tooltip.style.setProperty('--imt-popup-font-size', `${currentFontSize}px`);

        if (persist) {
            GM_setValue('lexipro_popup_font_size', currentFontSize);
        }
        updateFontToolbarState();
    }

    function keepFontPopoverOpenOnMouseDown(event) {
        // Shadow DOM 为 closed 时，document 侧看不到内部 composedPath，必须在内部阻止误触发关闭逻辑。
        event.stopPropagation();
    }

    fontMenuBtn.addEventListener('mousedown', keepFontPopoverOpenOnMouseDown);
    fontPopover.addEventListener('mousedown', keepFontPopoverOpenOnMouseDown);
    fontDecBtn.addEventListener('click', () => {
        applyPopupFontSize(currentFontSize - POPUP_FONT_SIZE.step);
    });
    fontIncBtn.addEventListener('click', () => {
        applyPopupFontSize(currentFontSize + POPUP_FONT_SIZE.step);
    });
    fontResetBtn.addEventListener('click', () => {
        applyPopupFontSize(POPUP_FONT_SIZE.defaultValue);
    });
    fontMenuBtn.addEventListener('click', () => {
        setFontPopoverOpen(!isFontPopoverOpen);
    });
    fontMenuBtn.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            event.preventDefault();
            setFontPopoverOpen(false);
            return;
        }
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        setFontPopoverOpen(!isFontPopoverOpen);
    });
    fontPopover.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        setFontPopoverOpen(false);
        fontMenuBtn.focus();
    });

    applyPopupFontSize(currentFontSize, false);
    if (currentFontSize !== storedPopupFontSize) {
        GM_setValue('lexipro_popup_font_size', currentFontSize);
    }

    // 复制翻译内容按钮
    function copyContentFromBox(sourceBox, button) {
        const cloneNode = sourceBox.cloneNode(true);
        cloneNode.querySelectorAll('.imt-speaker, .imt-brief-subhint').forEach(s => s.remove());
        const textToCopy = cloneNode.innerText;

        if (!textToCopy || textToCopy.includes('正在翻译') || textToCopy.includes('正在获取')) return;

        navigator.clipboard.writeText(textToCopy).then(() => {
            button.innerHTML = IMT_ICONS.check;
            button.style.color = '#10b981';
            setTimeout(() => { button.innerHTML = IMT_ICONS.copy; button.style.color = ''; }, 1500);
        });
    }

    copyBtn.addEventListener('click', () => {
        copyContentFromBox(contentBox, copyBtn);
    });
    quickCopyBtn.addEventListener('click', () => {
        copyContentFromBox(quickContentBox, quickCopyBtn);
    });

    // 固定（Pin）功能实现
    function togglePin(state) {
        if (isPinned === state) return;
        isPinned = state;

        if (isPinned) {
            pinBtn.classList.add('imt-pinned');
            const rect = tooltip.getBoundingClientRect();
            tooltip.classList.add('imt-fixed-mode');
            tooltip.style.left = `${rect.left}px`;
            tooltip.style.top = `${rect.top}px`;
        } else {
            pinBtn.classList.remove('imt-pinned');
            const rect = tooltip.getBoundingClientRect();
            tooltip.classList.remove('imt-fixed-mode');
            tooltip.style.left = `${rect.left + window.scrollX}px`;
            tooltip.style.top = `${rect.top + window.scrollY}px`;
            closeHighlightPopup();
        }
        updateFontPopoverPosition();
    }

    pinBtn.addEventListener('click', () => togglePin(!isPinned));
    closeBtn.addEventListener('click', () => { togglePin(false); closeTooltip({ stopAudio: true }); });

    function setSettingsOpen(open) {
        isSettingsOpen = Boolean(open);
        if (isSettingsOpen) {
            settingsBtn.classList.add('imt-pinned');
            contentBox.style.display = 'none';
            settingsBox.style.display = 'block';
            renderSettingsUI();
        } else {
            settingsBtn.classList.remove('imt-pinned');
            settingsBox.style.display = 'none';
            contentBox.style.display = 'block';
        }
    }

    settingsBtn.addEventListener('click', () => {
        setFontPopoverOpen(false);
        setSettingsOpen(!isSettingsOpen);
    });

    refreshBtn.addEventListener('click', () => {
        if (currentText) {
            triggerFetch(currentText, currentSelectionFormat, true);
        }
    });

    function renderSettingsUI() {
        const isExtensionEnv = isChromeExtensionRuntime();
        const isKimi = CONFIG.llmProvider === 'kimi_free';
        const legacyCredentialSectionsHtml = isExtensionEnv ? '' : `
                <div class="imt-settings-group" id="kimi-settings-group" style="display: ${isKimi ? 'block' : 'none'};">
                    <div class="imt-settings-group" style="margin-bottom: 6px;">
                        <label for="kimi-refresh-token">Kimi Refresh Token *</label>
                        <div class="imt-token-input-wrapper">
                            <input type="password" class="form-input" id="kimi-refresh-token" placeholder="粘贴 refresh_token" value="${escapeHtml(CONFIG.llmProviders.kimi_free.refreshToken || '')}" />
                            <button type="button" class="imt-token-toggle-btn" data-target="kimi-refresh-token" title="显示/隐藏">👁️</button>
                        </div>
                    </div>

                    <div class="imt-settings-group" style="margin-bottom: 6px;">
                        <label for="kimi-access-token">Kimi Access Token *</label>
                        <div class="imt-token-input-wrapper">
                            <input type="password" class="form-input" id="kimi-access-token" placeholder="粘贴 access_token" value="${escapeHtml(CONFIG.llmProviders.kimi_free.accessToken || '')}" />
                            <button type="button" class="imt-token-toggle-btn" data-target="kimi-access-token" title="显示/隐藏">👁️</button>
                        </div>
                    </div>

                    <div class="imt-settings-hint" style="margin-top: 4px;">
                        <a href="https://kimi.moonshot.cn" target="_blank" rel="noopener noreferrer" style="color:var(--aiu-primary-dark);text-decoration:underline;">kimi.moonshot.cn</a> → F12 → Local Storage 复制 Token
                    </div>
                </div>

                <div class="imt-settings-group" id="notion-settings-group" style="margin-top: 6px; padding-top: 8px; border-top: 1px dashed rgba(216, 200, 171, .6);">
                    <div class="imt-settings-switch-copy" style="margin-bottom: 4px;">
                        <label>📓 Notion 生词本同步 (可选)</label>
                    </div>
                    <div class="imt-settings-group" style="margin-bottom: 6px;">
                        <label for="imt-notion-token">Notion Token</label>
                        <div class="imt-token-input-wrapper">
                            <input type="password" class="form-input" id="imt-notion-token" placeholder="ntn_... 或 secret_..." value="${escapeHtml(CONFIG.notionToken || '')}" />
                            <button type="button" class="imt-token-toggle-btn" data-target="imt-notion-token" title="显示/隐藏">👁️</button>
                        </div>
                    </div>
                    <div class="imt-settings-group">
                        <label for="imt-notion-db">Notion 数据库 ID</label>
                        <input type="text" class="form-input" id="imt-notion-db" placeholder="32 位数据库 ID" value="${escapeHtml(CONFIG.notionDatabaseId || '')}" />
                    </div>
                </div>
        `;
        const extensionOptionsFooterHtml = isExtensionEnv ? `
                <div class="imt-ext-settings-footer">
                    <button type="button" class="imt-ext-settings-link-btn" id="imt-open-ext-options-btn">
                        <span>打开扩展设置（Kimi Token / API Key / Notion）</span>
                        <span aria-hidden="true">↗</span>
                    </button>
                </div>
        ` : '';
        const userscriptControlFooterHtml = (!isExtensionEnv && typeof window !== 'undefined' && typeof window.__lexipro_open_control_center === 'function') ? `
                <div class="imt-ext-settings-footer">
                    <button type="button" class="imt-ext-settings-link-btn" id="imt-open-us-center-btn">
                        <span>打开完整控制与生词本中心（站点 / 规则 / 导出）</span>
                        <span aria-hidden="true">↗</span>
                    </button>
                </div>
        ` : '';

        const activeUiSkin = typeof currentUiSkin !== 'undefined' ? currentUiSkin : 'modern';
        const activeModernBg = typeof currentModernBg !== 'undefined' ? currentModernBg : 'dots';

        settingsBox.innerHTML = `
            <div class="imt-settings-panel">
                <div class="imt-settings-title">选项设置</div>
                <div class="imt-settings-group" id="imt-modern-bg-group" style="display: ${activeUiSkin !== 'animal_island' ? 'block' : 'none'};">
                    <label for="imt-modern-bg-select">背景纹理</label>
                    <select class="form-input" id="imt-modern-bg-select">
                        <option value="dots" ${activeModernBg === 'dots' ? 'selected' : ''}>极简圆点</option>
                        <option value="grid" ${activeModernBg === 'grid' ? 'selected' : ''}>细线方格</option>
                        <option value="blueprint" ${activeModernBg === 'blueprint' ? 'selected' : ''}>工程双网格</option>
                        <option value="dot-grid" ${activeModernBg === 'dot-grid' ? 'selected' : ''}>交点网格</option>
                        <option value="diagonal" ${activeModernBg === 'diagonal' ? 'selected' : ''}>极细斜纹</option>
                        <option value="diamond" ${activeModernBg === 'diamond' ? 'selected' : ''}>菱形交叉网</option>
                        <option value="lined" ${activeModernBg === 'lined' ? 'selected' : ''}>手账横线</option>
                        <option value="checkers" ${activeModernBg === 'checkers' ? 'selected' : ''}>微格棋盘</option>
                        <option value="staggered" ${activeModernBg === 'staggered' ? 'selected' : ''}>错位星点</option>
                        <option value="solid" ${activeModernBg === 'solid' ? 'selected' : ''}>纯净留白</option>
                    </select>
                </div>
                <div class="imt-settings-group">
                    <label for="imt-provider-select">AI 服务商</label>
                    <select class="form-input" id="imt-provider-select">
                        <option value="siliconflow" ${CONFIG.llmProvider === 'siliconflow' ? 'selected' : ''}>硅基流动</option>
                        <option value="kimi_free" ${CONFIG.llmProvider === 'kimi_free' ? 'selected' : ''}>Kimi (网页免费版)</option>
                    </select>
                </div>
                
                <div class="imt-settings-group" id="sf-model-group" style="display: ${!isKimi ? 'block' : 'none'};">
                    <label for="sf-model-select">推理模型</label>
                    <select class="form-input" id="sf-model-select">
                        <option value="Qwen/Qwen2.5-7B-Instruct" ${CONFIG.llmProviders.siliconflow.model === 'Qwen/Qwen2.5-7B-Instruct' ? 'selected' : ''}>Qwen2.5-7B-Instruct (免费/推荐)</option>
                        <option value="Qwen/Qwen3.5-4B" ${CONFIG.llmProviders.siliconflow.model === 'Qwen/Qwen3.5-4B' ? 'selected' : ''}>Qwen3.5-4B (免费)</option>
                        <option value="Qwen/Qwen3-8B" ${CONFIG.llmProviders.siliconflow.model === 'Qwen/Qwen3-8B' ? 'selected' : ''}>Qwen3-8B (免费)</option>
                        <option value="THUDM/GLM-4-9B-0414" ${CONFIG.llmProviders.siliconflow.model === 'THUDM/GLM-4-9B-0414' ? 'selected' : ''}>GLM-4-9B-0414 (免费)</option>
                    </select>
                </div>

                <div class="imt-settings-group" id="imt-thinking-group">
                    <div class="imt-settings-switch-row">
                        <div class="imt-settings-switch-copy">
                            <label for="imt-thinking-switch">
                                关闭深度思考
                                <span class="imt-switch-status-badge ${Boolean(CONFIG.disableThinking) ? 'imt-status-off' : 'imt-status-on'}" id="imt-thinking-status-text">
                                    ${Boolean(CONFIG.disableThinking) ? '已关闭思考（极速直出）' : '未关闭（深度推理）'}
                                </span>
                            </label>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked="${Boolean(CONFIG.disableThinking)}"
                            class="imt-animal-switch ${Boolean(CONFIG.disableThinking) ? 'imt-animal-switch-checked' : ''}"
                            id="imt-thinking-switch"
                            title="${Boolean(CONFIG.disableThinking) ? '当前已关闭深度思考（点击开启深度思考）' : '当前保留深度思考（点击关闭深度思考）'}"
                        >
                            <span class="imt-animal-switch-handle" aria-hidden="true"></span>
                        </button>
                    </div>
                </div>

                <div class="imt-settings-group" id="imt-pronounce-group">
                    <div class="imt-settings-switch-row">
                        <div class="imt-settings-switch-copy">
                            <label for="imt-pronounce-switch">
                                查词自动朗读发音
                                <span class="imt-switch-status-badge ${Boolean(CONFIG.autoPronounce) ? 'imt-status-on' : 'imt-status-off'}" id="imt-pronounce-status-text">
                                    ${Boolean(CONFIG.autoPronounce) ? '已开启' : '点击发音'}
                                </span>
                            </label>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked="${Boolean(CONFIG.autoPronounce)}"
                            class="imt-animal-switch ${Boolean(CONFIG.autoPronounce) ? 'imt-animal-switch-checked' : ''}"
                            id="imt-pronounce-switch"
                            title="${Boolean(CONFIG.autoPronounce) ? '当前已开启自动发音（点击改为点击发音）' : '当前为点击发音（点击开启自动发音）'}"
                        >
                            <span class="imt-animal-switch-handle" aria-hidden="true"></span>
                        </button>
                    </div>
                </div>
${legacyCredentialSectionsHtml}${extensionOptionsFooterHtml}${userscriptControlFooterHtml}
            </div>
        `;

        const modernBgSelect = settingsBox.querySelector('#imt-modern-bg-select');
        if (modernBgSelect) {
            modernBgSelect.onchange = (e) => {
                const nextBg = normalizeModernBg(e.target.value);
                GM_setValue('lexipro_modern_background', nextBg);
                applyUISkin(undefined, undefined, undefined, nextBg);
            };
        }
        const providerSelect = settingsBox.querySelector('#imt-provider-select');
        const sfModelGroup = settingsBox.querySelector('#sf-model-group');
        const kimiSettingsGroup = settingsBox.querySelector('#kimi-settings-group');
        const sfModelSelect = settingsBox.querySelector('#sf-model-select');
        const thinkingSwitch = settingsBox.querySelector('#imt-thinking-switch');
        const thinkingStatusBadge = settingsBox.querySelector('#imt-thinking-status-text');
        const thinkingLabel = settingsBox.querySelector('label[for="imt-thinking-switch"]');
        const kimiRefreshTokenInput = settingsBox.querySelector('#kimi-refresh-token');
        const kimiAccessTokenInput = settingsBox.querySelector('#kimi-access-token');

        function updateThinkingSwitchUI(disabled) {
            if (!thinkingSwitch) return;
            thinkingSwitch.classList.toggle('imt-animal-switch-checked', disabled);
            thinkingSwitch.setAttribute('aria-checked', String(disabled));
            thinkingSwitch.title = disabled
                ? '当前已关闭深度思考（点击开启深度思考）'
                : '当前保留深度思考（点击关闭深度思考）';
            if (thinkingStatusBadge) {
                thinkingStatusBadge.textContent = disabled ? '已关闭思考（极速直出）' : '未关闭（深度推理）';
                thinkingStatusBadge.className = `imt-switch-status-badge ${disabled ? 'imt-status-off' : 'imt-status-on'}`;
            }
        }

        function toggleThinkingSetting() {
            const nextValue = !Boolean(CONFIG.disableThinking);
            CONFIG.disableThinking = nextValue;
            if (CONFIG.llmProviders?.siliconflow) {
                CONFIG.llmProviders.siliconflow.disableThinking = nextValue;
            }
            if (CONFIG.llmProviders?.kimi_free) {
                CONFIG.llmProviders.kimi_free.enableThinking = !nextValue;
            }
            GM_setValue('lexipro_disable_thinking', nextValue);
            GM_setValue('lexipro_kimi_thinking', !nextValue);
            updateThinkingSwitchUI(nextValue);
        }

        thinkingSwitch?.addEventListener('click', toggleThinkingSetting);
        thinkingLabel?.addEventListener('click', (e) => {
            e.preventDefault();
            thinkingSwitch?.click();
        });

        const pronounceSwitch = settingsBox.querySelector('#imt-pronounce-switch');
        const pronounceStatusBadge = settingsBox.querySelector('#imt-pronounce-status-text');
        const pronounceLabel = settingsBox.querySelector('label[for="imt-pronounce-switch"]');

        function updatePronounceSwitchUI(enabled) {
            if (!pronounceSwitch) return;
            pronounceSwitch.classList.toggle('imt-animal-switch-checked', enabled);
            pronounceSwitch.setAttribute('aria-checked', String(enabled));
            pronounceSwitch.title = enabled
                ? '当前已开启自动发音（点击改为点击发音）'
                : '当前为点击发音（点击开启自动发音）';
            if (pronounceStatusBadge) {
                pronounceStatusBadge.textContent = enabled ? '已开启' : '点击发音';
                pronounceStatusBadge.className = `imt-switch-status-badge ${enabled ? 'imt-status-on' : 'imt-status-off'}`;
            }
        }

        function togglePronounceSetting() {
            const nextValue = !Boolean(CONFIG.autoPronounce);
            CONFIG.autoPronounce = nextValue;
            GM_setValue('lexipro_auto_pronounce', nextValue);
            updatePronounceSwitchUI(nextValue);
        }

        pronounceSwitch?.addEventListener('click', togglePronounceSetting);
        pronounceLabel?.addEventListener('click', (e) => {
            e.preventDefault();
            pronounceSwitch?.click();
        });

        providerSelect.addEventListener('change', () => {
            const provider = providerSelect.value;
            CONFIG.llmProvider = provider;
            GM_setValue('lexipro_llm_provider', provider);

            if (sfModelGroup) {
                sfModelGroup.style.display = provider === 'siliconflow' ? 'block' : 'none';
            }
            if (kimiSettingsGroup) {
                kimiSettingsGroup.style.display = provider === 'kimi_free' ? 'block' : 'none';
            }
        });

        sfModelSelect?.addEventListener('change', () => {
            const model = sfModelSelect.value;
            CONFIG.llmProviders.siliconflow.model = model;
            GM_setValue('lexipro_sf_model', model);
        });

        const openExtOptionsBtn = settingsBox.querySelector('#imt-open-ext-options-btn');
        openExtOptionsBtn?.addEventListener('click', () => {
            if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
                try {
                    chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS_PAGE' }, (res) => {
                        const runtimeAvailable = typeof chrome !== 'undefined' && chrome.runtime;
                        const lastError = runtimeAvailable ? chrome.runtime.lastError : null;
                        if ((lastError || !res || !res.success) && runtimeAvailable && typeof chrome.runtime.getURL === 'function') {
                            window.open(chrome.runtime.getURL('options.html'), '_blank', 'noopener');
                        }
                    });
                    return;
                } catch (e) {}
            }
            if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
                window.open(chrome.runtime.getURL('options.html'), '_blank', 'noopener');
            }
        });

        kimiRefreshTokenInput?.addEventListener('input', () => {
            const val = kimiRefreshTokenInput.value.trim();
            CONFIG.llmProviders.kimi_free.refreshToken = val;
            GM_setValue('lexipro_kimi_refresh_token', val);
        });

        kimiAccessTokenInput?.addEventListener('input', () => {
            const val = kimiAccessTokenInput.value.trim();
            CONFIG.llmProviders.kimi_free.accessToken = val;
            GM_setValue('lexipro_kimi_access_token', val);
        });

        const notionTokenInput = settingsBox.querySelector('#imt-notion-token');
        const notionDbInput = settingsBox.querySelector('#imt-notion-db');

        function onNotionConfigChange() {
            const rawToken = notionTokenInput?.value.trim() || '';
            let rawDb = notionDbInput?.value.trim() || '';
            const m = rawDb.match(/([a-f0-9]{32})/i) || rawDb.match(/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i);
            if (m) rawDb = m[1].replace(/-/g, '');

            CONFIG.notionToken = rawToken;
            CONFIG.notionDatabaseId = rawDb;
            GM_setValue('lexipro_notion_token', rawToken);
            GM_setValue('lexipro_notion_database_id', rawDb);

            if (rawToken && rawDb) {
                syncVocabData();
            }
        }

        notionTokenInput?.addEventListener('change', onNotionConfigChange);
        notionDbInput?.addEventListener('change', onNotionConfigChange);

        const openUsCenterBtn = settingsBox.querySelector('#imt-open-us-center-btn');
        openUsCenterBtn?.addEventListener('click', () => {
            setSettingsOpen(false);
            if (typeof window.__lexipro_open_control_center === 'function') {
                window.__lexipro_open_control_center('site');
            }
        });

        settingsBox.querySelectorAll('.imt-token-toggle-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetId = btn.getAttribute('data-target');
                const targetInput = settingsBox.querySelector(`#${targetId}`);
                if (targetInput) {
                    const isPass = targetInput.type === 'password';
                    targetInput.type = isPass ? 'text' : 'password';
                    btn.textContent = isPass ? '🔒' : '👁️';
                }
            });
        });
    }

    // ================= Notion 收藏 / 取消收藏逻辑 =================
    function getMeaningToSave(word, sourceText) {
        const cached = translationCache.get(sourceText) || translationCache.get(word);

        // 智能抓取并提取大模型生成的释义
        if (cached && cached.entries && cached.entries.length > 0) {
            const entry = cached.entries[0];
            if (cached.mode === 'en_word' || cached.mode === 'ja_word') {
                return entry.pos ? `${entry.pos} ${entry.meaning}` : entry.meaning;
            }
            if (cached.mode === 'zh_word') {
                return entry.pos ? `${entry.pos} ${entry.translation}` : entry.translation;
            }
        }

        const existing = vocabMap.get(normalizeWord(word));
        return existing?.exp || "从网页端收藏（暂无释义）";
    }

    async function setVocabStarState(word, willStar, sourceText = word) {
        const key = normalizeWord(word);
        const hasNotionConfig = Boolean(CONFIG.notionToken && CONFIG.notionDatabaseId);

        if (willStar) {
            const meaningToSave = getMeaningToSave(key, sourceText);
            let savedPageId = `local_${Date.now()}`;

            if (hasNotionConfig) {
                const properties = {
                    "Words": { title: [{ text: { content: key } }] },
                    "Meaning": { rich_text: [{ text: { content: meaningToSave } }] }
                };

                if (noColumnName) {
                    currentMaxNo += 1;
                    properties[noColumnName] = { number: currentMaxNo };
                    GM_setValue(CACHE_KEYS.maxNo, currentMaxNo);
                }

                const data = {
                    parent: { database_id: CONFIG.notionDatabaseId },
                    properties: properties
                };

                const res = await requestNotion('https://api.notion.com/v1/pages', 'POST', data);
                if (res && res.id) savedPageId = res.id;
            }

            const cached = translationCache.get(sourceText) || translationCache.get(key);
            const wordLang = cached?.mode === 'ja_word' ? 'ja' : '';
            vocabMap.set(key, {
                word: key,
                originalWord: sourceText || key,
                exp: meaningToSave,
                id: savedPageId,
                ...(wordLang ? { lang: wordLang } : {})
            });

            globalRegex = buildRegex([...vocabMap.keys()]);
            if (!isCurrentSiteExcluded() && globalRegex) {
                scanPage(globalRegex);
                observeDynamicContent(globalRegex);
            }
        } else {
            const pageId = vocabMap.get(key)?.id;
            if (hasNotionConfig && pageId && !String(pageId).startsWith('local_')) {
                await requestNotion(`https://api.notion.com/v1/pages/${pageId}`, 'PATCH', { archived: true });
            }
            vocabMap.delete(key);
            globalRegex = buildRegex([...vocabMap.keys()]);

            // 即时移除当前页面上对应单词的高亮标签
            const selector = `.${CONFIG.highlightClass}[data-word="${CSS && CSS.escape ? CSS.escape(key) : key.replace(/"/g, '\\"')}"]`;
            document.querySelectorAll(selector).forEach(node => {
                const parent = node.parentNode;
                if (parent) {
                    parent.replaceChild(document.createTextNode(node.textContent || ''), node);
                    try { parent.normalize(); } catch (e) {}
                }
            });
        }

        // 操作完成后，将内存中的字典立刻同步到本地磁盘缓存
        saveVocabToCache();
    }

    starBtn.addEventListener('click', async () => {
        if (!currentTranslatedWord) return;
        const willStar = !isStarred;
        starBtn.style.opacity = '0.5';

        try {
            await setVocabStarState(currentTranslatedWord, willStar, currentText);

            // 更新 UI 和 Regex 高亮挂载
            isStarred = willStar;
            updateStarUI();
            updateHighlightPopupStarUI(quickTooltip.dataset.word || currentTranslatedWord);
        } catch (e) {
            console.error('[Popup Translation] 生词同步失败，已回退保存至本地生词本', e);
            // 即使 Notion 云端请求异常，也确保本地生词状态不丢失且不弹打断式原生 alert
            const key = normalizeWord(currentTranslatedWord);
            if (willStar) {
                vocabMap.set(key, {
                    word: key,
                    originalWord: currentText || key,
                    exp: getMeaningToSave(key, currentText),
                    id: `local_${Date.now()}`
                });
            } else {
                vocabMap.delete(key);
            }
            saveVocabToCache();
            isStarred = willStar;
            updateStarUI();
        } finally {
            starBtn.style.opacity = '1';
        }
    });

    quickStarBtn.addEventListener('click', async () => {
        const word = quickTooltip.dataset.word;
        if (!word) return;

        const willStar = !vocabMap.has(normalizeWord(word));
        const lookupText = quickTooltip.dataset.lookupText || word;
        quickStarBtn.style.opacity = '0.5';

        try {
            await setVocabStarState(word, willStar, lookupText);
            updateHighlightPopupStarUI(word);

            if (normalizeWord(currentTranslatedWord) === normalizeWord(word)) {
                isStarred = willStar;
                updateStarUI();
            }
        } catch (e) {
            console.error('[Popup Translation] 生词同步失败，已回退保存至本地生词本', e);
        } finally {
            quickStarBtn.style.opacity = '1';
        }
    });

    // 动态更新收藏星星 UI 状态
    function updateStarUI() {
        if (!currentTranslatedWord) {
            starBtn.style.display = 'none';
            starBtn.classList.remove('imt-favorited');
            return;
        }
        starBtn.style.display = 'flex';
        starBtn.innerHTML = isStarred ? IMT_ICONS.starFilled : IMT_ICONS.starEmpty;
        starBtn.title = isStarred ? '从生词本移除' : '加入生词本（网页自动高亮）';
        starBtn.classList.toggle('imt-favorited', Boolean(isStarred));
        starBtn.style.color = '';
    }

    // ================= 触发 AI 大语言模型详解 =================
    aiBtn.addEventListener('click', () => {
        // [核心生命周期转变]：当点击 AI 按钮时，移除极简模式。
        // 从此刻起，鼠标移开弹窗将不再使其消失，变为纯粹的点击空白处消失逻辑。
        tooltip.classList.remove('quick-mode');
        triggerFetch(currentText, currentSelectionFormat);
    });
    quickAiBtn.addEventListener('click', () => {
        const word = quickTooltip.dataset.lookupText || quickTooltip.dataset.word;
        if (!word) return;
        clearTimeout(highlightPopupHideTimeout);

        // 1. 记录并计算当前气泡弹窗在页面上的位置
        const rect = quickTooltip.getBoundingClientRect();
        let left = rect.left + window.scrollX;
        let top = rect.top + window.scrollY;

        // 防溢出调整，确保标准弹窗（宽度约 410px）在可视区域内
        const maxLeft = window.innerWidth + window.scrollX - 425;
        if (left > maxLeft) {
            left = Math.max(8, maxLeft);
        }

        // 2. 关闭悬停速查气泡弹窗
        closeHighlightPopup();

        // 3. 更新全局选词状态
        currentText = word;
        currentSelectionFormat = null;

        // 4. 将标准弹窗定位到原气泡弹窗位置（未固定时）
        if (!isPinned) {
            tooltip.style.left = `${Math.max(8, left)}px`;
            tooltip.style.top = `${Math.max(8, top)}px`;
        }

        // 5. 展示标准弹窗，并移除 quick-mode，转为标准弹窗交互（鼠标移出不会误关/闪退）
        tooltip.style.display = 'flex';
        tooltip.classList.remove('quick-mode');
        requestAnimationFrame(() => tooltip.style.opacity = '1');

        // 6. 触发 AI 详细解析并渲染至标准弹窗
        triggerFetch(word);
    });

    // ================= 全局网页/例句单词点击：高亮下划线 + 读音/AI解释操作胶囊 =================
    let activeWordSpan = null;
    let activeWordText = '';

    function clearActiveWordHighlight() {
        if (activeWordSpan && activeWordSpan.parentNode) {
            const parent = activeWordSpan.parentNode;
            while (activeWordSpan.firstChild) {
                parent.insertBefore(activeWordSpan.firstChild, activeWordSpan);
            }
            activeWordSpan.remove();
            try { parent.normalize(); } catch (e) {}
        }
        activeWordSpan = null;
        activeWordText = '';
        if (wordActionCapsule) {
            wordActionCapsule.classList.remove('show');
            wordActionCapsule.style.display = 'none';
        }
    }

    function isClickInsideCapsule(e) {
        if (!wordActionCapsule || wordActionCapsule.style.display === 'none') return false;
        try {
            const rect = wordActionCapsule.getBoundingClientRect();
            return (
                e.clientX >= rect.left &&
                e.clientX <= rect.right &&
                e.clientY >= rect.top &&
                e.clientY <= rect.bottom
            );
        } catch (err) {
            return false;
        }
    }

    function isGlobalImmersionTranslationPage() {
        try {
            // 严格门控：仅在当前页面已启用沉浸式翻译时允许单字点击查词，通用网页（如 TradingView）默认绝不拦截单字点击
            if (typeof isCurrentSiteImmersionEnabled === 'function' && !isCurrentSiteImmersionEnabled()) {
                return false;
            }

            const hostname = location.hostname.toLowerCase();
            const isImmersionSite = hostname === 'reddit.com' || hostname.endsWith('.reddit.com') ||
                                    hostname === 'reuters.com' || hostname.endsWith('.reuters.com');
            if (isImmersionSite) return true;

            if (CONFIG.isSessionImmersionEnabled) return true;

            const list = Array.isArray(CONFIG.immersionSites) ? CONFIG.immersionSites : [];
            if (list.some(pat => matchesDomainPattern(hostname, pat))) return true;

            if (
                Boolean(window.__lexipro_site_showing_translation) ||
                Boolean(window.__lexipro_site_translating) ||
                Boolean(document.querySelector('[data-lexipro-site-id]')) ||
                Boolean(document.querySelector('#lexipro-site-fab-root'))
            ) {
                return true;
            }
        } catch (e) {
            return false;
        }
        return false;
    }

    function extractWordFromTextOffset(text, offset) {
        if (!text || offset < 0) return null;
        let charIndex = offset;
        if (charIndex >= text.length) charIndex = text.length - 1;
        if (charIndex < 0) charIndex = 0;

        // 字符容差：若当前位置非英文字母，尝试左右移动 1 字符命中
        if (!/[a-zA-Z]/.test(text[charIndex])) {
            if (charIndex > 0 && /[a-zA-Z]/.test(text[charIndex - 1])) {
                charIndex--;
            } else if (charIndex + 1 < text.length && /[a-zA-Z]/.test(text[charIndex + 1])) {
                charIndex++;
            } else {
                return null;
            }
        }

        let start = charIndex;
        let end = charIndex;
        while (start > 0 && /[a-zA-Z0-9'-]/.test(text[start - 1])) {
            start--;
        }
        while (end < text.length && /[a-zA-Z0-9'-]/.test(text[end])) {
            end++;
        }

        let rawWord = text.slice(start, end).replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '');
        if (!rawWord || rawWord.length < 2 || !/^[a-zA-Z]+(?:[-'][a-zA-Z]+)*$/.test(rawWord)) {
            return null;
        }

        const realStart = text.indexOf(rawWord, start);
        if (realStart === -1) return null;
        const realEnd = realStart + rawWord.length;

        return {
            word: rawWord,
            start: realStart,
            end: realEnd
        };
    }

    function showWordActionCapsule(targetSpan, word) {
        if (!wordActionCapsule || !targetSpan) return;

        prefetchEdgeNeuralTTS(word);

        wordActionCapsule.dataset.word = word;
        if (capsuleWordEl) {
            capsuleWordEl.innerText = word;
            capsuleWordEl.title = word;
            capsuleWordEl.dataset.word = word;
            capsuleWordEl.style.cursor = 'pointer';
        }
        if (capsuleAiBtn) {
            capsuleAiBtn.dataset.word = word;
        }
        if (capsuleAudioBtn) {
            capsuleAudioBtn.dataset.word = word;
        }

        wordActionCapsule.style.display = 'flex';
        wordActionCapsule.style.visibility = 'hidden';
        wordActionCapsule.classList.remove('show', 'imt-flip-up');

        const rect = targetSpan.getBoundingClientRect();
        const capsuleRect = wordActionCapsule.getBoundingClientRect();
        const capsuleWidth = capsuleRect.width || 190;
        const capsuleHeight = capsuleRect.height || 36;

        let left = rect.left + window.scrollX + (rect.width / 2) - (capsuleWidth / 2);
        let top = rect.bottom + window.scrollY + 8;
        let isFlipUp = false;

        if (rect.bottom + capsuleHeight + 16 > window.innerHeight) {
            top = rect.top + window.scrollY - capsuleHeight - 8;
            isFlipUp = true;
        }

        const minLeft = window.scrollX + 10;
        const maxLeft = window.scrollX + window.innerWidth - capsuleWidth - 10;
        left = Math.max(minLeft, Math.min(maxLeft, left));

        wordActionCapsule.style.left = `${Math.round(left)}px`;
        wordActionCapsule.style.top = `${Math.round(top)}px`;
        if (isFlipUp) {
            wordActionCapsule.classList.add('imt-flip-up');
        }

        wordActionCapsule.style.visibility = 'visible';
        requestAnimationFrame(() => {
            wordActionCapsule.classList.add('show');
        });
    }

    function executeCapsuleExplain(e) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        const word = (capsuleAiBtn && capsuleAiBtn.dataset.word) || (capsuleWordEl ? capsuleWordEl.innerText : '') || activeWordText;
        if (!word) return;

        let left = 0, top = 0;
        if (activeWordSpan) {
            const rect = activeWordSpan.getBoundingClientRect();
            left = rect.left + window.scrollX;
            top = rect.bottom + window.scrollY + 8;
        } else if (wordActionCapsule) {
            const rect = wordActionCapsule.getBoundingClientRect();
            left = rect.left + window.scrollX;
            top = rect.bottom + window.scrollY + 4;
        }

        const maxLeft = window.innerWidth + window.scrollX - 425;
        if (left > maxLeft) {
            left = Math.max(8, maxLeft);
        }

        clearActiveWordHighlight();

        currentText = word;
        currentSelectionFormat = null;

        if (!isPinned) {
            tooltip.style.left = `${Math.max(8, left)}px`;
            tooltip.style.top = `${Math.max(8, top)}px`;
        }

        tooltip.style.display = 'flex';
        tooltip.classList.remove('quick-mode');
        requestAnimationFrame(() => tooltip.style.opacity = '1');

        triggerFetch(word);
    }

    // 胶囊内“读音”按钮点击
    capsuleAudioBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const word = (capsuleAudioBtn && capsuleAudioBtn.dataset.word) || activeWordText;
        if (word) {
            playAudio(word);
        }
    });

    // 胶囊内“AI 解释”按钮及单词文本点击：直接调用全局 AI 查词解释函数
    capsuleAiBtn.addEventListener('click', executeCapsuleExplain);
    if (capsuleWordEl) {
        capsuleWordEl.addEventListener('click', executeCapsuleExplain);
    }
    wordActionCapsule.addEventListener('click', (e) => {
        e.stopPropagation();
    });
    wordActionCapsule.addEventListener('mousedown', (e) => {
        e.stopPropagation();
    });

    // 监听全局点击：支持网页正文与弹窗例句点击单词触发高亮下划线与操作胶囊
    let lastMouseDownCoords = { x: 0, y: 0, time: 0 };
    document.addEventListener('mousedown', (e) => {
        lastMouseDownCoords = { x: e.clientX, y: e.clientY, time: Date.now() };
    }, true);

    document.addEventListener('click', (e) => {
        // 关键防护 1：若点击落在单词操作胶囊区域内，直接放行，绝不阻断胶囊按钮响应与清空状态
        if (isClickInsideCapsule(e)) return;

        const path = e.composedPath ? e.composedPath() : [];
        if (path.includes(wordActionCapsule)) return;

        // 若鼠标移动位移大于 5px（正在进行拖拽划选），不触发单击查词
        const dist = Math.hypot(e.clientX - lastMouseDownCoords.x, e.clientY - lastMouseDownCoords.y);
        if (dist > 5) return;

        const target = e.target;
        if (!target) return;

        // 避免在输入框或交互按钮上误触发
        if (target.closest('input, textarea, select, [contenteditable="true"], button, a')) {
            clearActiveWordHighlight();
            return;
        }
        if (target.closest('#lexipro-site-fab-root')) return;

        // 如果点击的是已经激活的同一个单词，保持
        if (activeWordSpan && (target === activeWordSpan || activeWordSpan.contains(target))) {
            return;
        }

        // 尝试从点击位置提取英文单词
        let range = null;
        if (document.caretRangeFromPoint) {
            range = document.caretRangeFromPoint(e.clientX, e.clientY);
        } else if (document.caretPositionFromPoint) {
            const pos = document.caretPositionFromPoint(e.clientX, e.clientY);
            if (pos) {
                range = document.createRange();
                range.setStart(pos.offsetNode, pos.offset);
                range.collapse(true);
            }
        }

        let textNode = null;
        let offset = 0;

        if (range && range.startContainer.nodeType === Node.TEXT_NODE) {
            textNode = range.startContainer;
            offset = range.startOffset;
        } else if (target.childNodes.length === 1 && target.firstChild.nodeType === Node.TEXT_NODE) {
            textNode = target.firstChild;
            offset = 0;
        }

        if (!textNode || !textNode.textContent) {
            clearActiveWordHighlight();
            return;
        }

        // 过滤弹窗自身控件（但允许在词典例句 .imt-ex-src 中点击单词）
        if (path.includes(host)) {
            const isInsideExample = path.some(el => el.classList && (el.classList.contains('imt-ex-src') || el.classList.contains('imt-example')));
            if (!isInsideExample) {
                clearActiveWordHighlight();
                return;
            }
        }

        // 关键限制：宿主页面单字点击查词（高亮下划线与悬浮胶囊）仅在全局沉浸式翻译页面出现
        if (!path.includes(host) && !isGlobalImmersionTranslationPage()) {
            clearActiveWordHighlight();
            return;
        }

        const extracted = extractWordFromTextOffset(textNode.textContent, offset);
        if (!extracted) {
            clearActiveWordHighlight();
            return;
        }

        clearActiveWordHighlight();

        // 避免与生词悬停冲突：若悬停速查气泡正在显示或等待显示，关闭它
        clearTimeout(hoverTimeout);
        clearTimeout(highlightPopupHideTimeout);
        closeHighlightPopup();

        // 隐藏常规划选小圆点
        if (dot) dot.style.display = 'none';

        try {
            const wordRange = document.createRange();
            wordRange.setStart(textNode, extracted.start);
            wordRange.setEnd(textNode, extracted.end);

            const span = document.createElement('span');
            span.className = 'imt-word-click-active';
            wordRange.surroundContents(span);

            activeWordSpan = span;
            activeWordText = extracted.word;

            showWordActionCapsule(span, extracted.word);
        } catch (err) {
            clearActiveWordHighlight();
        }
    }, true);

    // ================= 选词、拖拽与全局事件 =================
    header.addEventListener('mousedown', (e) => {
        // 极简模式下禁止拖拽操作
        if (tooltip.classList.contains('quick-mode')) return;
        if (e.target.closest('.imt-action-btn')) return;

        isDragging = true;
        if (!isPinned) togglePin(true);
        const rect = tooltip.getBoundingClientRect();
        dragOffsetX = e.clientX - rect.left;
        dragOffsetY = e.clientY - rect.top;
    });

    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        tooltip.style.left = `${e.clientX - dragOffsetX}px`;
        tooltip.style.top = `${e.clientY - dragOffsetY}px`;
        updateFontPopoverPosition();
    });

    window.addEventListener('resize', updateFontPopoverPosition);
    window.addEventListener('scroll', updateFontPopoverPosition, { passive: true });

    function shouldAllowChineseSelection(text) {
        if (typeof isLikelyChineseText === 'function' && !isLikelyChineseText(text)) return true;
        const mode = CONFIG.chineseSelectionMode || 'word_only';
        if (mode === 'always') return true;
        if (mode === 'off') return false;
        // word_only：仅允许 1~6 个汉字的纯中文短词触发中译英词典，不拦截整段中文阅读复制
        const trimmed = String(text || '').trim();
        return /^[\u4e00-\u9fa5]{1,6}$/.test(trimmed);
    }

    function openTooltipDirectlyAt(pageX, pageY) {
        dot.style.display = 'none';
        dot.dataset.animating = 'false';
        const estWidth = 392;
        if (!isPinned) {
            const maxLeft = window.scrollX + window.innerWidth - estWidth - 14;
            tooltip.style.left = `${Math.max(8, Math.min(maxLeft, pageX - 12))}px`;
            tooltip.style.top = `${Math.max(8, pageY + 8)}px`;
        }
        tooltip.style.display = 'flex';
        tooltip.classList.remove('quick-mode');
        requestAnimationFrame(() => { tooltip.style.opacity = '1'; });
        triggerFetch(currentText, currentSelectionFormat);
    }

    document.addEventListener('mouseup', (e) => {
        isDragging = false;

        if (e.composedPath().includes(host)) return;
        const mouseX = e.clientX + window.scrollX + 10;
        const mouseY = e.clientY + window.scrollY + 10;
        const altPressed = Boolean(e.altKey);

        setTimeout(() => {
            const selection = window.getSelection();
            const selectionFormat = getSelectionFormat(selection);
            const text = (selectionFormat?.text || selection.toString()).trim();

            if (!text) return;

            // 若配置为“仅按住 Alt 划词触发”，未按 Alt 时静默放行，不打扰复制与代码编辑
            if (triggerMode === 'alt_select' && !altPressed) {
                dot.style.display = 'none';
                dot.dataset.animating = 'false';
                return;
            }

            // 根据用户的中文划词策略决定是否响应中文选区
            if (isLikelyChineseText(text) && !shouldAllowChineseSelection(text)) {
                dot.style.display = 'none';
                dot.dataset.animating = 'false';
                return;
            }

            // 如果选中了文本，且选中的不是已经高亮的生词
            if (!e.target.closest(`.${CONFIG.highlightClass}`)) {
                currentText = text;
                currentSelectionFormat = selectionFormat;

                if (triggerMode === 'direct' || triggerMode === 'alt_select') {
                    openTooltipDirectlyAt(mouseX, mouseY);
                    return;
                }

                dot.style.display = 'block';
                dot.style.transform = 'translate(4px,4px) scale(1)';
                dot.style.opacity = '1';
                dot.dataset.animating = 'false';
                dot.style.left = `${mouseX}px`;
                dot.style.top = `${mouseY}px`;

                // 兜底：如果正在进行全功能划词，但弹窗没被 pin，先隐藏弹窗准备展示小圆点
                if (!isPinned) {
                    tooltip.style.opacity = '0';
                    setTimeout(() => { if (!isPinned) tooltip.style.display = 'none'; }, 200);
                }
            }
        }, 10);
    });

    // 全局点击空白处关闭全功能弹窗
    document.addEventListener('mousedown', (e) => {
        const eventPath = e.composedPath();
        if (
            isFontPopoverOpen
            && !eventPath.includes(fontPopover)
            && !eventPath.includes(fontMenuBtn)
        ) {
            setFontPopoverOpen(false);
        }

        // 点击阴影DOM、正在拖拽、已固定时都不处理
        if (eventPath.includes(host) || isDragging || isPinned) return;

        const isClickOnHighlight = e.target.closest(`.${CONFIG.highlightClass}`);
        const isClickOnDot = eventPath.includes(dot);

        // 如果点击的既不是弹窗本身，也不是高亮词，也不是小圆点，执行全局关闭
        if (!isClickOnHighlight && !isClickOnDot) {
            dot.style.display = 'none';
            closeTooltip({ stopAudio: true });
        }
    });

    // 触发划词翻译与小红点爆炸特效
    function triggerDotTranslate() {
        if (dot.dataset.animating === 'true') return;
        dot.dataset.animating = 'true';
        dot.style.transform = 'translate(4px,4px) scale(1.6)';
        dot.style.opacity = '0';

        const centerX = parseFloat(dot.style.left) + 11;
        const centerY = parseFloat(dot.style.top) + 11;

        setTimeout(() => {
            dot.style.display = 'none';
            dot.dataset.animating = 'false';

            // 泡泡破裂：动森 Checkbox 同款 splash 迸发特效
            const splash = document.createElement('div');
            splash.className = 'imt-splash';
            splash.style.left = `${centerX}px`;
            splash.style.top = `${centerY}px`;
            // 动画结束即移除，并加 800ms 兜底，确保不残留
            splash.addEventListener('animationend', () => splash.remove());
            shadow.appendChild(splash);
            setTimeout(() => splash.remove(), 800);

            const estWidth = 392;
            if (!isPinned) {
                const maxLeft = window.scrollX + window.innerWidth - estWidth - 14;
                tooltip.style.left = `${Math.max(8, Math.min(maxLeft, parseFloat(dot.style.left) - 15))}px`;
                tooltip.style.top = `${parseFloat(dot.style.top) - 15}px`;
            }

            tooltip.style.display = 'flex';
            requestAnimationFrame(() => tooltip.style.opacity = '1');

            // [核心生命周期转变]：当触发完整划词翻译时，必须确保移除 quick-mode 限制
            // 这样一来，鼠标离开弹窗时就不会自动消失了，必须由用户点击空白处关闭。
            tooltip.classList.remove('quick-mode');
            triggerFetch(currentText, currentSelectionFormat);
        }, 150);
    }

    // 划词后悬浮青绿色小点 -> 自动触发 AI 解析 (如果为 hover 模式)
    dot.addEventListener('mouseenter', () => {
        if (triggerMode === 'hover') {
            triggerDotTranslate();
        }
    });

    // 划词后点击青绿色小点 -> 触发 AI 解析 (如果为 click 模式)
    dot.addEventListener('click', (e) => {
        e.stopPropagation();
        if (triggerMode === 'click') {
            triggerDotTranslate();
        }
    });

    // ================= 硅基流动 AI 大语言模型翻译系统 =================

    // 给 LLM 的 System Prompt 指令
    const SYSTEM_PROMPT = `You are a professional multilingual (English / Japanese / Chinese) dictionary and translation engine.

You must first classify the input:
Mode 1: Single English Word
Mode 2: Single Japanese Word (hiragana, katakana, or kanji+okurigana / Japanese vocabulary)
Mode 3: Single Chinese Word
Mode 4: Phrase or Sentence (English, Japanese, or Chinese)

Return RAW JSON ONLY. Do not use markdown code blocks.

For Mode 1: Single English Word
Return this JSON structure:
{
  "mode": "en_word",
  "word": "input word",
  "phonetic": "IPA phonetic symbol",
  "entries": [
    {
      "pos": "词性缩写, such as n./v./adj./adv.",
      "meaning": "中文核心释义",
      "examples": [
        {"source": "Natural English example sentence 1.", "target": "地道中文例句翻译 1。"},
        {"source": "Natural English example sentence 2 in another context.", "target": "另一语境下的地道中文例句翻译 2。"}
      ]
    }
  ]
}

For Mode 2: Single Japanese Word
Return this JSON structure:
{
  "mode": "ja_word",
  "word": "日本語の単語",
  "phonetic": "ふりがな（仮名读音，例：こもれび）",
  "etymology": "仅当为片假名外来语/舶来语时填写词源（格式：源自<语言> <原词>，如：源自法语 enquête / 源自英语 schedule / 源自葡萄牙语 pão / 源自西班牙语 ...）；非外来语留空字符串 \"\"",
  "entries": [
    {
      "pos": "词性（如 名詞 / 動詞 / 形容詞 / 副詞）",
      "meaning": "中文核心释义",
      "examples": [
        {"source": "自然な日本語の例文 1。", "target": "地道中文例句翻译 1。"},
        {"source": "自然な日本語の例文 2。", "target": "地道中文例句翻译 2。"}
      ]
    }
  ]
}

For Mode 3: Single Chinese Word
Return this JSON structure:
{
  "mode": "zh_word",
  "word": "中文词语",
  "entries": [
    {
      "pos": "中文词性",
      "translation": "English translation",
      "examples": [
        {"source": "自然中文例句 1。", "target": "Natural English translation 1."},
        {"source": "不同语境中文例句 2。", "target": "Natural English translation 2."}
      ]
    }
  ]
}

Vocabulary rules for Mode 1, Mode 2 & Mode 3:
- Do NOT include synonyms, antonyms, or related words.
- Only provide part of speech (pos), core definitions/meanings, and example sentences with translations.
- For every entry in "entries", the "examples" array MUST contain at least 2 diverse, natural bilingual example sentences (up to 3 for common core senses) — never return only 1 example sentence.
- For Mode 2 (ja_word): if the word is a katakana loanword (片假名外来语/舶来语, e.g. from English, French, Spanish, Portuguese, German, Dutch, etc.), ALWAYS populate "etymology" with the source language and original word (e.g. "源自法语 enquête", "源自英语 personal computer") to aid memorization; otherwise set "etymology" to "".

For Mode 4: Phrase or Sentence
Return this JSON structure:
{
  "mode": "sentence",
  "translation": "Simplified Chinese translation (or English if input is Chinese). Preserve distinct paragraph or list item line breaks.",
  "segments": ["Optional. One translated segment per original FORMAT_BLOCKS item or per original line, in the same order."]
}

Format preservation rules for Mode 4:
- If the user message includes FORMAT_BLOCKS, return a "segments" array with exactly the same number of items as FORMAT_BLOCKS.
- If the input contains multiple lines, preserve line breaks in "translation" when lines represent distinct paragraphs, headings, or list items. If multiple lines are fragments of a single continuous sentence, translate them as one coherent sentence.
- Do not merge separate titles, list items, bullets, paragraphs, or table cells.
- Do not add numbering or bullets unless they already exist in the source segment.

Formatting requirements: Output valid JSON only.`;

    function buildUserPrompt(text, format = null) {
        let prompt = `【Content to Translate】:\n"${text}"`;

        if (format && format.blocks && format.blocks.length > 1) {
            const blockLines = format.blocks
                .map((block, index) => `${index + 1}. [${block.type}] ${block.text}`)
                .join('\n');

            prompt += `\n\nFORMAT_BLOCKS:\n${blockLines}\n\nTranslate each FORMAT_BLOCKS item independently. Return "segments" with exactly ${format.blocks.length} translated strings in the same order.`;
        }

        return prompt;
    }

    function getPreservedSegments(data, originalText, format) {
        if (!format || !format.blocks || format.blocks.length <= 1) return null;

        const expectedCount = format.blocks.length;
        const segments = Array.isArray(data.segments)
            ? data.segments.map(item => String(item || '').trim()).filter(Boolean)
            : [];

        if (segments.length === expectedCount) return segments;

        const translationLines = String(data.translation || '')
            .split(/\r?\n+/)
            .map(line => line.trim())
            .filter(Boolean);

        return translationLines.length === expectedCount ? translationLines : null;
    }

    function renderPreservedBlocks(blocks, segments) {
        const allListItems = blocks.every(block => block.type === 'li');

        if (allListItems) {
            return `<ul class="imt-translation imt-preserved-list">${segments.map(segment => `<li>${escapeHtml(segment)}</li>`).join('')}</ul>`;
        }

        const html = segments.map((segment, index) => {
            const type = blocks[index]?.type || 'line';
            const safeSegment = escapeHtml(segment);

            if (type === 'li') return `<div class="imt-preserved-line">• ${safeSegment}</div>`;
            if (/^h[1-6]$/.test(type)) return `<div class="imt-preserved-heading">${safeSegment}</div>`;
            if (type === 'p' || type === 'blockquote') return `<div class="imt-preserved-paragraph">${safeSegment}</div>`;
            return `<div class="imt-preserved-line">${safeSegment}</div>`;
        }).join('');

        return `<div class="imt-translation imt-preserved-blocks">${html}</div>`;
    }

    function renderSentenceTranslation(data, originalText, format = null) {
        const segments = getPreservedSegments(data, originalText, format);
        if (segments) return renderPreservedBlocks(format.blocks, segments);

        return `<div class="imt-translation">${escapeHtml(data.translation || String(data))}</div>`;
    }

    // 将 AI 返回的 JSON 渲染为漂亮的 HTML 结构
    function renderTranslation(data, originalText, { syncMainState = true, format = null } = {}) {
        if (syncMainState) {
            if (data.mode === "en_word" || data.mode === "ja_word" || data.mode === "zh_word") {
                currentTranslatedWord = normalizeWord(data.word || originalText);
                isStarred = vocabMap.has(currentTranslatedWord);
                updateStarUI();
            } else {
                currentTranslatedWord = "";
                updateStarUI();
            }
        }

        if (data.mode === "en_word") {
            let html = `<div class="imt-word-title">${escapeHtml(data.word || originalText)}<span class="imt-phonetic">${escapeHtml(data.phonetic || '')}</span><span class="imt-speaker" data-text="${escapeHtml(data.word || originalText)}" data-lang="en" title="点击朗读单词">${IMT_ICONS.speaker}</span></div>`;
            (data.entries || []).forEach(entry => {
                html += `<div class="imt-section"><div><span class="imt-pos">${escapeHtml(entry.pos || '')}</span><span class="imt-meaning">${escapeHtml(entry.meaning || '')}</span></div></div>`;
                if (entry.examples && entry.examples.length > 0) {
                    html += `<div class="imt-example"><strong>例句：</strong>`;
                    entry.examples.forEach((ex, index) => {
                        html += `
                        <div class="imt-example-item">
                            <span class="imt-example-num">${index + 1}.</span>
                            <div class="imt-example-body">
                                <div class="imt-ex-src">
                                    <span class="imt-ex-text">${escapeHtml(ex.source || '')}</span>
                                    <span class="imt-speaker imt-ex-speaker" data-text="${escapeHtml(ex.source || '')}" data-lang="en" title="朗读英文例句">${IMT_ICONS.speakerMini}</span>
                                </div>
                                <div class="imt-ex-tgt">${escapeHtml(ex.target || '')}</div>
                            </div>
                        </div>`;
                    });
                    html += `</div>`;
                }
            });
            return html;
        }

        if (data.mode === "ja_word") {
            const readingText = data.phonetic || data.kana || '';
            const etymologyText = String(data.etymology || '').trim();
            let html = `<div class="imt-word-title">${escapeHtml(data.word || originalText)}${readingText ? `<span class="imt-phonetic">${escapeHtml(readingText)}</span>` : ''}<span class="imt-speaker" data-text="${escapeHtml(data.word || originalText)}" data-lang="ja" title="点击朗读日语单词">${IMT_ICONS.speaker}</span></div>`;
            if (etymologyText) {
                html += `<div class="imt-etymology"><span class="imt-etymology-label">词源</span><span class="imt-etymology-text">${escapeHtml(etymologyText)}</span></div>`;
            }
            (data.entries || []).forEach(entry => {
                html += `<div class="imt-section"><div><span class="imt-pos">${escapeHtml(entry.pos || '')}</span><span class="imt-meaning">${escapeHtml(entry.meaning || '')}</span></div></div>`;
                if (entry.examples && entry.examples.length > 0) {
                    html += `<div class="imt-example"><strong>例句：</strong>`;
                    entry.examples.forEach((ex, index) => {
                        html += `
                        <div class="imt-example-item">
                            <span class="imt-example-num">${index + 1}.</span>
                            <div class="imt-example-body">
                                <div class="imt-ex-src">
                                    <span class="imt-ex-text">${escapeHtml(ex.source || '')}</span>
                                    <span class="imt-speaker imt-ex-speaker" data-text="${escapeHtml(ex.source || '')}" data-lang="ja" title="朗读日语例句">${IMT_ICONS.speakerMini}</span>
                                </div>
                                <div class="imt-ex-tgt">${escapeHtml(ex.target || '')}</div>
                            </div>
                        </div>`;
                    });
                    html += `</div>`;
                }
            });
            return html;
        }

        if (data.mode === "zh_word") {
            let html = `<div class="imt-word-title">${escapeHtml(data.word || originalText)}</div>`;
            (data.entries || []).forEach(entry => {
                html += `<div class="imt-section"><div><span class="imt-pos">${escapeHtml(entry.pos || '')}</span><span class="imt-meaning">${escapeHtml(entry.translation || '')}</span></div></div>`;
                if (entry.examples && entry.examples.length > 0) {
                    html += `<div class="imt-example"><strong>例句：</strong>`;
                    entry.examples.forEach((ex, index) => {
                        html += `
                        <div class="imt-example-item">
                            <span class="imt-example-num">${index + 1}.</span>
                            <div class="imt-example-body">
                                <div class="imt-ex-src">
                                    <span class="imt-ex-text">${escapeHtml(ex.source || '')}</span>
                                </div>
                                <div class="imt-ex-tgt">
                                    <span class="imt-ex-text">${escapeHtml(ex.target || '')}</span>
                                    <span class="imt-speaker imt-ex-speaker" data-text="${escapeHtml(ex.target || '')}" data-lang="en" title="朗读英文例句">${IMT_ICONS.speakerMini}</span>
                                </div>
                            </div>
                        </div>`;
                    });
                    html += `</div>`;
                }
            });
            return html;
        }

        return renderSentenceTranslation(data, originalText, format);
    }

    // ================= 打字机渐显（动森 Typewriter：自适应流式律动，保留富文本结构） =================
    // 与 animal-island-ui 的 Typewriter 同款升级版：按字符与喇叭控件严格按文档流律动显现，英文智能加速，喇叭图标与打字机同步弹出。
    let typewriterToken = 0;

    // 中断当前打字机（重新发起翻译时调用，并安全唤出所有挂起的喇叭）
    function cancelTypewriter() {
        typewriterToken++;
        [contentBox, quickContentBox].forEach(box => {
            if (box) {
                const pendingSpeakers = box.querySelectorAll('.imt-speaker-pending');
                pendingSpeakers.forEach(sp => {
                    sp.classList.remove('imt-speaker-pending');
                    sp.classList.add('imt-speaker-visible');
                });
            }
        });
    }

    // 递归按文档顺序收集待打字项目（包含纯文本与随着打字进度出现的发音喇叭按钮）
    function collectTypewriterItems(root) {
        const items = [];
        function walk(node) {
            if (!node) return;
            if (node.nodeType === 1) { // ELEMENT_NODE
                if (node.classList && node.classList.contains('imt-speaker')) {
                    items.push({ type: 'speaker', element: node });
                    return; // 遇到发音喇叭不深入其子文本节点，避免 🔊 字符被意外抹去
                }
                for (let child = node.firstChild; child; child = child.nextSibling) {
                    walk(child);
                }
            } else if (node.nodeType === 3) { // TEXT_NODE
                if (node.nodeValue && node.nodeValue.length > 0) {
                    items.push({ type: 'text', node: node, fullText: node.nodeValue });
                }
            }
        }
        walk(root);
        return items;
    }

    // 在容器内逐字“打”出内容，保留其内部所有 HTML 结构。
    // 智能自适应步长：英文单词 2~3 字符加速打字，中文 1 字符自然流淌，发音喇叭图标与打字机严格同步弹出。
    function typewriterReveal(container, { speed = 14 } = {}) {
        typewriterToken++;
        const myToken = typewriterToken;

        // 现代极简皮肤或开启“减弱动态效果”时，跳过逐字打字延迟，瞬间直出全文与发音喇叭
        const reduceMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if ((typeof currentUiSkin !== 'undefined' && currentUiSkin !== 'animal_island') || reduceMotion) {
            container.querySelectorAll('.imt-speaker').forEach(sp => {
                sp.classList.remove('imt-speaker-pending');
                sp.classList.add('imt-speaker-visible');
            });
            return;
        }

        // 1. 初始化按文档流收集全部打字项
        const items = collectTypewriterItems(container);
        if (!items.length) return;

        // 2. 初始将所有发音喇叭设为隐藏状态，杜绝例句尚未打出时喇叭提前孤立悬空的 Bug
        const allSpeakers = container.querySelectorAll('.imt-speaker');
        allSpeakers.forEach(sp => {
            sp.classList.add('imt-speaker-pending');
            sp.classList.remove('imt-speaker-visible');
        });

        // 3. 先清空全部文本节点内容，准备打字机逐字回填
        items.forEach(item => {
            if (item.type === 'text') {
                item.node.nodeValue = '';
            }
        });

        let itemIndex = 0;
        let charPos = 0;

        function step() {
            if (myToken !== typewriterToken) return; // 已被新的请求中断

            while (itemIndex < items.length) {
                const item = items[itemIndex];

                if (item.type === 'speaker') {
                    // 随着打字机流式到达此处，唤出喇叭发音按钮
                    item.element.classList.remove('imt-speaker-pending');
                    item.element.classList.add('imt-speaker-visible');
                    itemIndex++;
                    continue; // 喇叭就位后立即打字下一个文本
                }

                if (item.type === 'text') {
                    if (charPos < item.fullText.length) {
                        const remaining = item.fullText.length - charPos;
                        const firstCode = item.fullText.charCodeAt(charPos);
                        const isAscii = firstCode <= 127;
                        // 英文/数字/符号：2~3 字符自适应推进；中文/宽字符：1 字符推进
                        let stepChars = isAscii ? Math.min(3, remaining) : 1;

                        // 吞并后续紧跟的空格，避免标点与单词间产生顿挫
                        if (charPos + stepChars < item.fullText.length && item.fullText.charCodeAt(charPos + stepChars) === 32) {
                            stepChars++;
                        }

                        charPos += stepChars;
                        item.node.nodeValue = item.fullText.slice(0, charPos);
                        container.scrollTop = container.scrollHeight;

                        const delay = isAscii ? 12 : 16;
                        setTimeout(step, delay);
                        return;
                    }

                    // 当前文本节点已全部输出完毕，转到下一个 item
                    itemIndex++;
                    charPos = 0;
                }
            }

            // 全部打字完成，确保所有喇叭均已显示
            allSpeakers.forEach(sp => {
                sp.classList.remove('imt-speaker-pending');
                sp.classList.add('imt-speaker-visible');
            });
        }

        step();
    }

    // 触发翻译调度：优先查缓存，缓存不存在则调用 API
    function triggerFetch(text, format = null, bypassCache = false) {
        cancelTypewriter();
        setSettingsOpen(false);
        contentBox.innerHTML = '<div class="imt-loading"><div class="imt-spinner"></div>正在获取 AI 详细解析...</div>';
        starBtn.style.display = 'none';
        aiBtn.style.display = 'none';

        if (!bypassCache && translationCache.has(text)) {
            abortActiveFetch();
            const data = translationCache.get(text);
            contentBox.innerHTML = renderTranslation(data, text, { format });
            typewriterReveal(contentBox);
            if (CONFIG.autoPronounce && (data.mode === "en_word" || data.mode === "ja_word")) {
                playAudio(data.word || text, data.mode === "ja_word" ? "ja" : "en");
            } else if (data.mode === "en_word" || data.mode === "ja_word") {
                prefetchEdgeNeuralTTS(data.word || text, data.mode === "ja_word" ? "ja" : "en");
            }
            return;
        }

        if (String(text || '').trim().length <= 45) {
            prefetchEdgeNeuralTTS(text);
        }
        fetchTranslation(text, contentBox, { format });
    }

    function triggerQuickFetch(text) {
        cancelTypewriter();
        setSettingsOpen(false);
        quickContentBox.innerHTML = '<div class="imt-loading"><div class="imt-spinner"></div>正在获取 AI 详细解析...</div>';

        if (translationCache.has(text)) {
            abortActiveFetch();
            const data = translationCache.get(text);
            quickContentBox.innerHTML = renderTranslation(data, text, { syncMainState: false });
            typewriterReveal(quickContentBox);
            quickTooltip.dataset.word = normalizeWord(data.word || text);
            updateHighlightPopupStarUI(quickTooltip.dataset.word);
            if (CONFIG.autoPronounce && (data.mode === "en_word" || data.mode === "ja_word")) {
                playAudio(data.word || text, data.mode === "ja_word" ? "ja" : "en");
            } else if (data.mode === "en_word" || data.mode === "ja_word") {
                prefetchEdgeNeuralTTS(data.word || text, data.mode === "ja_word" ? "ja" : "en");
            }
            return;
        }

        if (String(text || '').trim().length <= 45) {
            prefetchEdgeNeuralTTS(text);
        }
        fetchTranslation(text, quickContentBox, { syncMainState: false });
    }

    function getActiveLLMProvider() {
        const providerKey = CONFIG.llmProvider || 'siliconflow';
        const provider = CONFIG.llmProviders && CONFIG.llmProviders[providerKey];

        if (!provider) {
            throw new Error(`未知大模型服务商: ${providerKey}`);
        }

        if (providerKey === 'siliconflow') {
            if (!provider.apiUrl || !provider.apiKey || !provider.model) {
                const cfgPlace = isChromeExtensionRuntime() ? '扩展设置（AI 翻译引擎）' : '⚙️ 设置面板';
                throw new Error(`硅基流动配置不完整，请在${cfgPlace}中填写 API Key`);
            }
        } else if (providerKey === 'kimi_free') {
            const storedAccess = GM_getValue('lexipro_kimi_access_token', null);
            const storedRefresh = GM_getValue('lexipro_kimi_refresh_token', null);
            const effAccess = (storedAccess !== null && storedAccess !== undefined) ? storedAccess : (provider.accessToken || '');
            const effRefresh = (storedRefresh !== null && storedRefresh !== undefined) ? storedRefresh : (provider.refreshToken || '');
            if (!effAccess && !effRefresh) {
                const cfgPlace = isChromeExtensionRuntime() ? '扩展设置（AI 翻译引擎）' : '⚙️ 设置面板';
                throw new Error(`未配置 Kimi Token，请在${cfgPlace}中填写 Access Token 与 Refresh Token`);
            }
        }

        return provider;
    }

    function getLLMErrorDetail(response) {
        const rawText = String(response?.responseText || '').trim();
        if (!rawText) return String(response?.statusText || '').trim();

        try {
            const payload = JSON.parse(rawText);
            const detail = payload?.error?.message
                || payload?.error?.msg
                || payload?.message
                || payload?.msg
                || payload?.error?.code;
            return detail ? String(detail).slice(0, 300) : '';
        } catch (e) {
            return rawText.replace(/\s+/g, ' ').slice(0, 300);
        }
    }

    function createLLMRequestId() {
        return `lexipro-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }

    // ================= Kimi 网页免费版逆向通信核心 =================
    function generateKimiTrafficId() {
        return Array.from({ length: 20 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
    }

    function getKimiHeaders(token) {
        return {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Origin': 'https://kimi.moonshot.cn',
            'Referer': 'https://kimi.moonshot.cn/',
            'X-Traffic-Id': generateKimiTrafficId()
        };
    }

    function refreshKimiAccessToken() {
        return new Promise((resolve, reject) => {
            const storedRefresh = GM_getValue('lexipro_kimi_refresh_token', null);
            const refreshToken = (storedRefresh !== null && storedRefresh !== undefined)
                ? storedRefresh
                : (CONFIG.llmProviders.kimi_free?.refreshToken || '');
            if (!refreshToken) {
                reject(new Error('未配置 Kimi Refresh Token，无法自动刷新凭证'));
                return;
            }

            const req = GM_xmlhttpRequest({
                method: 'GET',
                url: 'https://kimi.moonshot.cn/api/auth/token/refresh',
                headers: getKimiHeaders(refreshToken),
                timeout: 20000,
                onload: function(response) {
                    if (response.status === 200) {
                        try {
                            const data = JSON.parse(response.responseText);
                            if (data.access_token) {
                                CONFIG.llmProviders.kimi_free.accessToken = data.access_token;
                                GM_setValue('lexipro_kimi_access_token', data.access_token);
                                if (data.refresh_token) {
                                    CONFIG.llmProviders.kimi_free.refreshToken = data.refresh_token;
                                    GM_setValue('lexipro_kimi_refresh_token', data.refresh_token);
                                }
                                resolve(data.access_token);
                                return;
                            }
                        } catch (e) {}
                    }
                    let errorMsg = `Kimi Token 刷新失败 (HTTP ${response.status})`;
                    try {
                        const errJson = JSON.parse(response.responseText);
                        if (errJson.message || errJson.msg) errorMsg += `：${errJson.message || errJson.msg}`;
                    } catch(e) {}
                    reject(new Error(`${errorMsg}，请在设置中重新填写最新 Token`));
                },
                onerror: function(err) {
                    reject(err?.isExtensionContextInvalidated && err?.message ? err : new Error('Kimi Token 刷新网络连接出错'));
                },
                ontimeout: function() {
                    reject(new Error('Kimi Token 刷新超时'));
                },
                onabort: function() {
                    reject(new Error('Kimi 请求已取消'));
                }
            });
            activeFetchRequest = req;
        });
    }

    function createKimiChat(accessToken) {
        return new Promise((resolve, reject) => {
            const req = GM_xmlhttpRequest({
                method: 'POST',
                url: 'https://kimi.moonshot.cn/api/chat',
                headers: getKimiHeaders(accessToken),
                data: JSON.stringify({
                    name: 'Popup Translation',
                    is_example: false
                }),
                timeout: 20000,
                onload: function(response) {
                    if (response.status === 200) {
                        try {
                            const data = JSON.parse(response.responseText);
                            if (data.id) {
                                resolve({ ok: true, chatId: data.id });
                                return;
                            }
                        } catch (e) {}
                    }
                    if (response.status === 401) {
                        resolve({ ok: false, status: 401, error: 'Unauthorized' });
                        return;
                    }
                    let errorDetail = '';
                    try {
                        const errJson = JSON.parse(response.responseText);
                        errorDetail = errJson.message || errJson.msg || errJson.error_msg || '';
                    } catch (e) {}
                    const suffix = errorDetail ? `：${errorDetail}` : '';
                    resolve({ ok: false, status: response.status, error: `Kimi 创建会话失败 (HTTP ${response.status})${suffix}` });
                },
                onerror: function(err) {
                    reject(err?.isExtensionContextInvalidated && err?.message ? err : new Error('Kimi 会话创建网络连接出错'));
                },
                ontimeout: function() {
                    reject(new Error('Kimi 会话创建超时'));
                },
                onabort: function() {
                    reject(new Error('Kimi 会话创建已取消'));
                }
            });
            activeFetchRequest = req;
        });
    }

    async function requestKimiWebCompletion({ messages, timeout = 60000 }) {
        getActiveLLMProvider();

        const storedAccess = GM_getValue('lexipro_kimi_access_token', null);
        const storedRefresh = GM_getValue('lexipro_kimi_refresh_token', null);
        let accessToken = (storedAccess !== null && storedAccess !== undefined)
            ? storedAccess
            : (CONFIG.llmProviders.kimi_free?.accessToken || '');
        const refreshToken = (storedRefresh !== null && storedRefresh !== undefined)
            ? storedRefresh
            : (CONFIG.llmProviders.kimi_free?.refreshToken || '');

        if (!accessToken && refreshToken) {
            accessToken = await refreshKimiAccessToken();
        }
        if (!accessToken) {
            throw new Error('未检测到有效 Kimi Access Token，请在设置中填写');
        }

        let chatResult = await createKimiChat(accessToken);
        if (!chatResult.ok && chatResult.status === 401 && refreshToken) {
            accessToken = await refreshKimiAccessToken();
            chatResult = await createKimiChat(accessToken);
        }

        if (!chatResult.ok) {
            throw new Error(chatResult.error || '创建 Kimi 会话失败');
        }

        const chatId = chatResult.chatId;
        const combinedPrompt = messages.map(m => m.content).filter(Boolean).join('\n\n');
        const kimiMessages = [{ role: 'user', content: combinedPrompt }];

        return new Promise((resolve, reject) => {
            let processedLength = 0;
            let sseBuffer = '';
            let accumulatedText = '';
            let isStreamDone = false;

            function parseSSE(chunk) {
                sseBuffer += chunk;
                const lines = sseBuffer.split('\n');
                sseBuffer = lines.pop();
                for (const rawLine of lines) {
                    const line = rawLine.trim();
                    if (!line.startsWith('data:')) continue;
                    const dataStr = line.slice(5).trim();
                    if (!dataStr || dataStr === '[DONE]') {
                        if (dataStr === '[DONE]') isStreamDone = true;
                        continue;
                    }
                    try {
                        const parsed = JSON.parse(dataStr);
                        if (parsed.event === 'cmpl' && typeof parsed.text === 'string') {
                            accumulatedText += parsed.text;
                        } else if (parsed.event === 'all_done') {
                            isStreamDone = true;
                        } else if (parsed.error || parsed.event === 'error') {
                            const errText = parsed.error?.message || parsed.message || 'Kimi 流式生成返回错误';
                            throw new Error(errText);
                        }
                    } catch (e) {
                        if (e.message && !e.message.includes('Unexpected token') && !e.message.includes('JSON')) {
                            throw e;
                        }
                    }
                }
            }

            const req = GM_xmlhttpRequest({
                method: 'POST',
                url: `https://kimi.moonshot.cn/api/chat/${chatId}/completion/stream`,
                headers: getKimiHeaders(accessToken),
                data: JSON.stringify({
                    messages: kimiMessages,
                    refs: [],
                    use_search: !Boolean(CONFIG.disableThinking),
                    user_search: !Boolean(CONFIG.disableThinking)
                }),
                timeout,
                onprogress: function(response) {
                    const currentText = response.responseText || '';
                    const newChunk = currentText.slice(processedLength);
                    processedLength = currentText.length;
                    try {
                        parseSSE(newChunk);
                    } catch (err) {
                        reject(err);
                    }
                },
                onload: function(response) {
                    if (response.status >= 200 && response.status < 300) {
                        const currentText = response.responseText || '';
                        const newChunk = currentText.slice(processedLength);
                        try {
                            parseSSE(newChunk);
                            parseSSE('\n');
                            if (!accumulatedText.trim()) {
                                throw new Error('Kimi 未返回有效翻译文本');
                            }
                            resolve(accumulatedText);
                        } catch (err) {
                            reject(err);
                        }
                    } else {
                        let errDetail = '';
                        try {
                            const errJson = JSON.parse(response.responseText);
                            errDetail = errJson.message || errJson.msg || '';
                        } catch(e) {}
                        const suffix = errDetail ? `：${errDetail}` : '';
                        reject(new Error(`Kimi 翻译流请求失败 (HTTP ${response.status})${suffix}`));
                    }
                },
                onerror: function(err) {
                    reject(err?.isExtensionContextInvalidated && err?.message ? err : new Error('Kimi 翻译请求网络连接异常'));
                },
                ontimeout: function() {
                    reject(new Error(`Kimi 在 ${Math.round(timeout / 1000)} 秒内未完成响应，请稍后重试`));
                },
                onabort: function() {
                    reject(new Error('Kimi 请求已取消'));
                }
            });
            activeFetchRequest = req;
        });
    }

    function extractJsonFromContent(content) {
        if (typeof content !== 'string') return content;
        let cleanStr = content.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
        try {
            return JSON.parse(cleanStr);
        } catch (e) {
            const firstBrace = cleanStr.indexOf('{');
            const lastBrace = cleanStr.lastIndexOf('}');
            if (firstBrace !== -1 && lastBrace > firstBrace) {
                return JSON.parse(cleanStr.slice(firstBrace, lastBrace + 1));
            }
            throw e;
        }
    }

    // 页面级翻译请求独立管理器（与划词查词请求完全隔离，避免划词互踩取消）
    const activePageRequests = new Set();

    function requestLLMChatCompletion({
        messages,
        temperature = 0.1,
        responseFormat = null,
        timeout = 45000,
        maxTokens = 2048,
        modelOverride = null,
        requestScope = 'selection'
    }) {
        const providerKey = CONFIG.llmProvider || 'siliconflow';
        if (providerKey === 'kimi_free') {
            return requestKimiWebCompletion({ messages, timeout });
        }

        return new Promise((resolve, reject) => {
            let provider;
            try {
                provider = getActiveLLMProvider();
            } catch (e) {
                reject(e);
                return;
            }

            const body = {
                model: modelOverride || provider.model,
                messages,
                temperature,
                stream: false,
                max_tokens: maxTokens
            };

            if (responseFormat && provider.supportsJsonResponse !== false) {
                body.response_format = responseFormat;
            }

            const shouldDisableThinking = typeof CONFIG.disableThinking === 'boolean'
                ? CONFIG.disableThinking
                : Boolean(provider.disableThinking);

            if (shouldDisableThinking) {
                body.enable_thinking = false;
                body.thinking = { type: 'disabled' };
            } else {
                body.enable_thinking = true;
                body.thinking = { type: 'enabled' };
            }

            let reqHandle = null;
            const cleanupReq = () => {
                if (requestScope === 'page' && reqHandle) {
                    activePageRequests.delete(reqHandle);
                } else if (activeFetchRequest === reqHandle) {
                    activeFetchRequest = null;
                }
            };

            reqHandle = GM_xmlhttpRequest({
                method: "POST",
                url: provider.apiUrl,
                timeout,
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${provider.apiKey}`
                },
                data: JSON.stringify(body),
                onload: function(response) {
                    cleanupReq();
                    if (response.status >= 200 && response.status < 300) {
                        try {
                            const resJson = JSON.parse(response.responseText);
                            const choice = resJson.choices?.[0];
                            if (choice?.finish_reason === 'length') {
                                throw new Error(`输出达到 ${maxTokens} tokens 上限`);
                            }
                            const content = choice?.message?.content;
                            if (!content) {
                                throw new Error("响应中缺少 choices[0].message.content");
                            }
                            resolve(content);
                        } catch (e) {
                            reject(new Error(`解析 ${provider.name} 响应失败: ${e.message}`));
                        }
                    } else {
                        const detail = getLLMErrorDetail(response);
                        const suffix = detail ? `：${detail}` : '';
                        reject(new Error(`${provider.name} API 请求失败（HTTP ${response.status}）${suffix}`));
                    }
                },
                onerror: function(err) {
                    cleanupReq();
                    reject(err?.isExtensionContextInvalidated && err?.message ? err : new Error(`${provider.name} 网络连接出错`));
                },
                ontimeout: function() {
                    cleanupReq();
                    reject(new Error(`${provider.name} 在 ${Math.round(timeout / 1000)} 秒内未完成响应，请稍后重试`));
                },
                onabort: function() {
                    cleanupReq();
                    reject(new Error(`${provider.name} 请求已取消`));
                }
            });

            if (requestScope === 'page') {
                activePageRequests.add(reqHandle);
            } else {
                activeFetchRequest = reqHandle;
            }
        });
    }

    // 发起真实的 API Post 请求
    function openAiEngineConfigFromTooltip() {
        if (isChromeExtensionRuntime()) {
            if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
                try {
                    chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS_PAGE', hash: 'ai' }, (res) => {
                        const runtimeAvailable = typeof chrome !== 'undefined' && chrome.runtime;
                        const lastError = runtimeAvailable ? chrome.runtime.lastError : null;
                        if (lastError || !res || !res.success) {
                            setSettingsOpen(true);
                        }
                    });
                    return;
                } catch (e) {}
            }
        }
        setSettingsOpen(true);
    }

    function fetchFastWordBrief(word, onBrief) {
        const clean = String(word || '').trim();
        if (!/^[a-zA-Z]+(?:[-'][a-zA-Z]+)*$/.test(clean) || clean.length > 42) return;
        try {
            GM_xmlhttpRequest({
                method: 'GET',
                url: `https://dict.youdao.com/suggest?num=1&doctype=json&q=${encodeURIComponent(clean)}`,
                timeout: 2200,
                onload: (res) => {
                    if (res && res.status === 200 && res.responseText) {
                        try {
                            const json = JSON.parse(res.responseText);
                            const entry = json?.data?.entries?.[0];
                            if (entry && entry.explain) {
                                onBrief({
                                    word: entry.entry || clean,
                                    explain: String(entry.explain).trim()
                                });
                            }
                        } catch (e) {}
                    }
                }
            });
        } catch (e) {}
    }

    function fetchTranslation(text, targetBox = contentBox, { syncMainState = true, format = null } = {}) {
        // 如果有上一次正在进行的请求，立即中断取消
        abortActiveFetch();

        currentRequestId++;
        const requestId = currentRequestId;
        isRequesting = true;

        // 针对单个英文生词：并行发起 0.15s 极速简明词典首屏预渲染，消除大模型长例句生成期间的空白转圈等待
        let hasRenderedFastBrief = false;
        const trimmedQuery = String(text || '').trim();
        if (/^[a-zA-Z]+(?:[-'][a-zA-Z]+)*$/.test(trimmedQuery) && trimmedQuery.length <= 42) {
            fetchFastWordBrief(trimmedQuery, (brief) => {
                if (requestId !== currentRequestId || !isRequesting) return;
                hasRenderedFastBrief = true;
                if (syncMainState) {
                    currentTranslatedWord = normalizeWord(brief.word || trimmedQuery);
                    isStarred = vocabMap.has(currentTranslatedWord);
                    updateStarUI();
                }
                // 写入轻量级释义缓存兜底，确保即便未配置 AI 密钥也可正常收藏该生词及释义
                if (!translationCache.has(text)) {
                    translationCache.set(text, {
                        mode: 'en_word',
                        word: brief.word || trimmedQuery,
                        phonetic: '',
                        entries: [{ pos: '', meaning: brief.explain, examples: [] }]
                    });
                }
                targetBox.innerHTML = `
                    <div class="imt-word-title">
                        ${escapeHtml(brief.word || trimmedQuery)}
                        <span class="imt-speaker imt-speaker-visible" data-text="${escapeHtml(brief.word || trimmedQuery)}" title="点击朗读单词">${IMT_ICONS.speaker}</span>
                    </div>
                    <div class="imt-quick-exp">${escapeHtml(brief.explain)}</div>
                    <div class="imt-brief-subhint"><div class="imt-spinner" style="width:12px;height:12px;border-width:2px;"></div><span>正在补充 AI 词性与双语例句...</span></div>
                `;
            });
        }

        requestLLMChatCompletion({
            timeout: 45000,
            maxTokens: 2048,
            responseFormat: { type: "json_object" },
            temperature: 0.1,
            messages: [
                { role: "system", content: SYSTEM_PROMPT },
                { role: "user", content: buildUserPrompt(text, format) }
            ]
        }).then(content => {
            if (requestId !== currentRequestId) return;
            isRequesting = false;
            activeFetchRequest = null;
            try {
                const resultData = extractJsonFromContent(content);

                // 存入内存翻译缓存
                translationCache.set(text, resultData);
                targetBox.innerHTML = renderTranslation(resultData, text, { syncMainState, format });
                typewriterReveal(targetBox);
                if (!syncMainState) {
                    quickTooltip.dataset.word = normalizeWord(resultData.word || text);
                    updateHighlightPopupStarUI(quickTooltip.dataset.word);
                }

                // 单词模式下仅在开启自动发音设置时自动朗读；否则后台静默预取，确保用户点击喇叭秒响
                if (CONFIG.autoPronounce && (resultData.mode === "en_word" || resultData.mode === "ja_word")) {
                    playAudio(resultData.word || text, resultData.mode === "ja_word" ? "ja" : "en");
                } else if (resultData.mode === "en_word" || resultData.mode === "ja_word") {
                    prefetchEdgeNeuralTTS(resultData.word || text, resultData.mode === "ja_word" ? "ja" : "en");
                }
            } catch (e) {
                if (!hasRenderedFastBrief) {
                    targetBox.innerHTML = `<div style="color:var(--aiu-red);font-weight:normal;">解析失败: ${escapeHtml(e.message)}</div>`;
                }
            }
        }).catch(e => {
            if (requestId !== currentRequestId) return;
            isRequesting = false;
            activeFetchRequest = null;
            const errMsg = String(e?.message || e || '');
            const isMissingCreds = /填写 API Key|未配置 Kimi|Token/i.test(errMsg);

            if (hasRenderedFastBrief) {
                const hintEl = targetBox.querySelector('.imt-brief-subhint');
                if (hintEl) {
                    if (isMissingCreds) {
                        hintEl.innerHTML = `<button type="button" class="imt-error-guide-btn" data-open-ai-cfg="1">配置 AI 密钥以解锁双语例句 ↗</button>`;
                        hintEl.querySelector('[data-open-ai-cfg]')?.addEventListener('click', openAiEngineConfigFromTooltip);
                    } else {
                        hintEl.remove();
                    }
                }
                return;
            }

            if (isMissingCreds) {
                targetBox.innerHTML = `
                    <div class="imt-error-guide-card">
                        <div style="color:var(--aiu-red);">${escapeHtml(errMsg)}</div>
                        <button type="button" class="imt-error-guide-btn" data-open-ai-cfg="1">立即前往配置 AI 翻译引擎 ↗</button>
                    </div>
                `;
                targetBox.querySelector('[data-open-ai-cfg]')?.addEventListener('click', openAiEngineConfigFromTooltip);
            } else {
                targetBox.innerHTML = `<div style="color:var(--aiu-red);font-weight:normal;">${escapeHtml(errMsg)}</div>`;
            }
        });
    }

    // ================= 输入框三连击空格自动翻译模块 =================
    let spacePressHistory = [];

    function isTextEditableElement(target) {
        if (!target) return false;
        if (target.isContentEditable) return true;

        const tagName = target.tagName;
        if (tagName === 'TEXTAREA') return true;
        if (tagName === 'INPUT') {
            const type = (target.type || 'text').toLowerCase();
            const allowedTypes = ['text', 'search', 'url', 'tel', 'email', ''];
            return allowedTypes.includes(type);
        }
        return false;
    }

    function translateText(text) {
        // 精确判定输入语言：日语或英文定向译为中文，中文定向译为英文
        const hasJapanese = /[\u3040-\u309F\u30A0-\u30FF]/.test(text);
        const hasChinese = !hasJapanese && /[\u4e00-\u9fa5\u3000-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]/.test(text);

        let systemPrompt;
        if (hasChinese) {
            // 中文 -> 英文（强约束：只做翻译，即使是问句也绝不回答问题）
            systemPrompt = `You are a professional translator. The user entered Chinese text. Your SOLE task is to translate it into natural, fluent, and idiomatic English.
CRITICAL RULES:
1. Translate to English ONLY.
2. Even if the input is a question (e.g. "为什么不..."), do NOT answer the question! You must translate the question sentence itself into English.
3. Return ONLY the translated English sentence. No quotes, no markdown fences, no explanatory prefix or suffix.`;
        } else {
            // 英文/日语 -> 中文（强约束：只做翻译，严禁回答问题）
            systemPrompt = `你是一名专业多语种翻译官。用户输入的是外文（英文或日文）内容，你的唯一任务是将其翻译为地道、自然的简体中文。
严格要求：
1. 必须且仅翻译为简体中文。即使输入是一个问题，也绝对不要去回答问题本身，必须仅翻译该句子。
2. 仅输出最终的中文译文，不要引号，不要 markdown 格式，不要多余的前缀、后缀或解释。`;
        }

        return requestLLMChatCompletion({
            timeout: 30000,
            maxTokens: 2048,
            temperature: 0.2,
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: text }
            ]
        }).then(content => {
            content = content.trim();
            // 移除可能存在的 markdown 代码块包裹
            if (content.startsWith('```') && content.endsWith('```')) {
                content = content.replace(/^```[a-zA-Z]*\n?/, '').replace(/\n?```$/, '').trim();
            }
            // 移除首尾引号
            if ((content.startsWith('"') && content.endsWith('"')) || (content.startsWith("'") && content.endsWith("'"))) {
                content = content.slice(1, -1).trim();
            }
            return content.trim();
        }).catch(e => {
            throw new Error("解析翻译响应失败: " + e.message);
        });
    }

    function showInputLoading(target) {
        let inputLoadingEl = shadow.querySelector('#imt-input-loading');
        if (!inputLoadingEl) {
            inputLoadingEl = document.createElement('div');
            inputLoadingEl.id = 'imt-input-loading';
            inputLoadingEl.innerHTML = '<div class="imt-mini-spinner"></div><span>✨ 翻译中...</span>';
            shadow.appendChild(inputLoadingEl);
        }

        const rect = target.getBoundingClientRect();
        const x = rect.left + window.scrollX + (rect.width / 2);
        const y = rect.top + window.scrollY - 38;

        inputLoadingEl.style.left = `${x}px`;
        inputLoadingEl.style.top = `${y}px`;
        inputLoadingEl.style.transform = 'translateX(-50%)';
        inputLoadingEl.style.display = 'flex';

        requestAnimationFrame(() => {
            inputLoadingEl.style.opacity = '1';
        });

        target.style.transition = 'opacity 0.2s';
        target.style.opacity = '0.5';
        target.style.pointerEvents = 'none';
    }

    function hideInputLoading(target) {
        const inputLoadingEl = shadow.querySelector('#imt-input-loading');
        if (inputLoadingEl) {
            inputLoadingEl.style.opacity = '0';
            setTimeout(() => {
                inputLoadingEl.style.display = 'none';
            }, 150);
        }
        if (target) {
            target.style.opacity = '';
            target.style.pointerEvents = '';
        }
    }

    function replaceElementContent(target, newText) {
        target.focus();
        let success = false;
        try {
            if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
                target.select();
                success = document.execCommand('insertText', false, newText);
                if (!success) {
                    setNativeInputValue(target, newText);
                }
            } else if (target.isContentEditable) {
                const range = document.createRange();
                range.selectNodeContents(target);
                const sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
                success = document.execCommand('insertText', false, newText);
                if (!success) {
                    target.innerHTML = '';
                    target.appendChild(document.createTextNode(newText));
                }
            }
        } catch (e) {
            console.error('[Popup Translation] execCommand 替换失败，采用原生赋值兜底:', e);
            if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
                setNativeInputValue(target, newText);
            } else if (target.isContentEditable) {
                target.innerText = newText;
            }
        }

        // 统一派发 React/Lit/原生事件通知输入框状态更新
        target.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: newText }));
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.dispatchEvent(new Event('change', { bubbles: true }));

        // 光标定位至文本末尾
        try {
            if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
                if (typeof target.setSelectionRange === 'function') {
                    target.setSelectionRange(target.value.length, target.value.length);
                }
            } else if (target.isContentEditable) {
                const range = document.createRange();
                range.selectNodeContents(target);
                range.collapse(false);
                const sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
            }
        } catch (posErr) {}
    }

    // 兼容 React / Vue 受控组件的原生 setter
    function setNativeInputValue(element, value) {
        const valueSetter = Object.getOwnPropertyDescriptor(element, 'value')?.set;
        const prototype = Object.getPrototypeOf(element);
        const prototypeValueSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;

        if (prototypeValueSetter && valueSetter !== prototypeValueSetter) {
            prototypeValueSetter.call(element, value);
        } else if (valueSetter) {
            valueSetter.call(element, value);
        } else {
            element.value = value;
        }
    }

    async function handleInlineTranslation(target) {
        // 定位真正的可编辑目标节点（如在外层 contenteditable 容器内的子节点）
        const editable = (target.isContentEditable ? (target.closest('[contenteditable="true"]') || target) : target);
        let originalText = '';
        if (editable.tagName === 'INPUT' || editable.tagName === 'TEXTAREA') {
            originalText = editable.value;
        } else if (editable.isContentEditable) {
            originalText = editable.innerText || editable.textContent || '';
        }

        const textToTranslate = originalText.replace(/[\s\u00A0]+$/, '');
        if (!textToTranslate) return;

        editable.dataset.translating = 'true';
        showInputLoading(editable);

        try {
            const translated = await translateText(textToTranslate);
            if (translated) {
                replaceElementContent(editable, translated);
            }
        } catch (err) {
            console.error('[Popup Translation] 连续空格键自动翻译出错:', err);
            // 发生异常时清理刚才输入的连续空格
            replaceElementContent(editable, textToTranslate);
        } finally {
            editable.dataset.translating = 'false';
            hideInputLoading(editable);
        }
    }

    document.addEventListener('keydown', function(e) {
        // 1. 全局 Escape 快速关闭弹窗、菜单与单词胶囊
        if (e.key === 'Escape') {
            if (isFontPopoverOpen) {
                e.preventDefault();
                setFontPopoverOpen(false);
                return;
            }
            if (activeWordSpan || (wordActionCapsule && wordActionCapsule.style.display !== 'none')) {
                clearActiveWordHighlight();
            }
            if (quickTooltip && quickTooltip.style.display === 'block') {
                closeHighlightPopup();
            }
            if (dot && dot.style.display !== 'none') {
                dot.style.display = 'none';
            }
            if (tooltip && tooltip.style.display !== 'none') {
                togglePin(false);
                closeTooltip({ stopAudio: true });
            }
            return;
        }

        // 2. 全局 Alt+T 一键开启/切换当前网页沉浸式全文双语翻译（非编辑框焦点时生效）
        if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyT' && !isTextEditableElement(e.target)) {
            if (!isCurrentSiteExcluded()) {
                e.preventDefault();
                CONFIG.isSessionImmersionEnabled = true;
                if (!window.__lexipro_site_initialized) {
                    initSiteSpecificTranslator();
                }
                if (typeof window.__lexipro_get_page_state === 'function') {
                    const st = window.__lexipro_get_page_state();
                    if (st.jobState === 'completed' && typeof window.__lexipro_toggle_original === 'function') {
                        window.__lexipro_toggle_original();
                    } else if (typeof window.__lexipro_run_site_translation === 'function') {
                        window.__lexipro_run_site_translation();
                    }
                } else if (typeof window.__lexipro_run_site_translation === 'function') {
                    window.__lexipro_run_site_translation();
                }
            }
            return;
        }

        // 3. 输入框连续三击空格自动互译
        if (e.key === ' ' || e.code === 'Space') {
            const target = e.target;
            if (!isTextEditableElement(target)) return;

            if (target.dataset.translating === 'true') {
                e.preventDefault();
                return;
            }

            const now = Date.now();
            spacePressHistory = spacePressHistory.filter(t => now - t < 800);
            spacePressHistory.push(now);

            if (spacePressHistory.length >= 3) {
                spacePressHistory = [];
                e.preventDefault();
                handleInlineTranslation(target);
            }
        } else {
            spacePressHistory = [];
        }
    }, true);

    // ================= 脚本初始化入口 =================
    function init() {
        // 优先启动 Reddit 与路透社 (Reuters) 及白名单站点全文/帖子翻译增强
        initSiteSpecificTranslator();

        // 启动本地生词本高亮与可选的 Notion SWR 增量同步机制
        syncVocabData();
    }

    // ================= 全文/帖子/段落双语沉浸式翻译增强模块 =================
    function initSiteSpecificTranslator() {
        // 未开启沉浸式翻译的通用网页（如股市看盘 TradingView 等），默认绝不挂载悬浮胶囊，绝不监听 DOM
        if (!isCurrentSiteImmersionEnabled()) {
            return;
        }
        if (document.getElementById('lexipro-site-fab-root') || window.__lexipro_site_initialized) {
            return;
        }

        const hostname = location.hostname.toLowerCase();
        const isReddit = hostname === 'reddit.com' || hostname.endsWith('.reddit.com');
        const isReuters = hostname === 'reuters.com' || hostname.endsWith('.reuters.com');

        // 沉浸式翻译开源设计：全网通用语义块识别配置（保留专有站点精细规则 + 通用网页全覆盖）
        const siteConfig = {
            name: isReddit ? 'Reddit' : (isReuters ? '路透社' : '网页正文'),
            isReddit,
            isReuters,
            isGeneral: !isReddit && !isReuters,
            desc: isReddit ? 'Reddit 帖子与评论专属双语/沉浸式增强' : (isReuters ? '路透社新闻专属双语/沉浸式增强' : '通用网页沉浸式双语翻译增强')
        };

        // 页面任务生命周期与代数（SPA 路由切换与隔离管理）
        let siteGeneration = 0;
        let isSiteTranslating = false;
        let isSiteShowingTranslation = false;
        let siteTotalCount = 0;
        let siteTranslatedCount = 0;
        let siteUntranslatedNewCount = 0;
        let siteItemCounter = 0;
        const siteItemsMap = new Map();

        // 3 种呈现模式：replace（中文阅读，默认）、underline（双语对照）、card（独立卡片）
        let siteTranslationStyle = GM_getValue('lexipro_site_translation_style', 'replace');
        let siteAutoTranslate = isCurrentSiteAutoTranslate();
        let siteUITheme = normalizeUiSkin(GM_getValue('lexipro_ui_theme', 'modern'));

        // 多模型备用轮询与竞速池（SiliconFlow 高质模型梯队）
        const SF_FALLBACK_MODELS = [
            'Qwen/Qwen2.5-7B-Instruct',
            'Qwen/Qwen3.5-4B',
            'Qwen/Qwen3-8B',
            'THUDM/GLM-4-9B-0414'
        ];

        function getModelForBatch(seedIndex = 0) {
            const configuredModel = CONFIG.llmProvider === 'siliconflow' ? CONFIG.siliconflowModel : null;
            if (configuredModel && seedIndex === 0) return configuredModel;
            return SF_FALLBACK_MODELS[Math.abs(seedIndex) % SF_FALLBACK_MODELS.length];
        }

        // 注入双皮肤宿主页沉浸式翻译控件与卡片 CSS（现代极简浅/深 + 动森经典）
        GM_addStyle(`
            .lexipro-site-fab-container {
                position: fixed;
                z-index: 2147483646;
                display: flex;
                flex-direction: column;
                align-items: flex-end;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
                user-select: none;
            }
            .lexipro-site-fab-toolbar {
                position: relative;
                display: flex;
                align-items: center;
            }
            .lexipro-site-fab {
                position: relative;
                overflow: hidden;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 0;
                padding: 0;
                height: 44px;
                min-height: 44px;
                min-width: 44px;
                border-radius: 999px;
                background: linear-gradient(180deg, #FFFFFF, #F9F9F9);
                color: #101010;
                border: 2px solid #CECECE;
                border-bottom: 5px solid #AFAFAF;
                box-shadow: 0 10px 24px rgba(16, 16, 16, 0.14);
                cursor: pointer;
                outline: none;
                opacity: 0.92;
                font-weight: 800;
                transition:
                    padding 0.24s cubic-bezier(0.22, 1, 0.36, 1),
                    gap 0.24s cubic-bezier(0.22, 1, 0.36, 1),
                    opacity 0.2s ease,
                    transform 0.16s cubic-bezier(0.34, 1.56, 0.64, 1),
                    box-shadow 0.16s ease,
                    border-color 0.16s ease,
                    background 0.16s ease,
                    color 0.16s ease;
                box-sizing: border-box;
                -webkit-tap-highlight-color: transparent;
            }
            .lexipro-site-fab:hover,
            .lexipro-site-fab:focus-visible,
            .lexipro-site-fab.is-translating {
                gap: 9px;
                padding: 0 18px 0 8px;
                opacity: 1;
            }
            .lexipro-site-fab:hover {
                background: #EEF5FF;
                border-color: #2976FF;
                border-bottom-color: #174789;
                color: #2976FF;
                transform: translateY(-2px) scale(1.02);
                box-shadow: 0 14px 28px rgba(41, 118, 255, 0.22);
            }
            .lexipro-site-fab:not(.dragging):active {
                transform: translateY(3px) scale(0.96);
                border-bottom-width: 2px;
                border-color: #174789;
                box-shadow: 0 3px 8px rgba(41, 118, 255, 0.16);
                transition-duration: 0.08s;
            }
            .lexipro-site-fab:focus-visible {
                border-color: #2976FF;
                box-shadow: 0 0 0 3px rgba(41, 118, 255, 0.28), 0 10px 26px rgba(16, 16, 16, 0.14);
            }
            .lexipro-site-fab.dragging {
                opacity: 0.82;
                cursor: grabbing;
                transform: scale(0.98);
                transition: opacity 0.12s ease;
            }
            .lexipro-site-fab.lexipro-fab-clicked {
                animation: lexipro-fab-click-pop 0.36s cubic-bezier(0.34, 1.56, 0.64, 1);
            }
            @keyframes lexipro-fab-click-pop {
                0% {
                    transform: translateY(3px) scale(0.94);
                }
                48% {
                    transform: translateY(-2px) scale(1.04);
                }
                100% {
                    transform: translateY(0) scale(1);
                }
            }
            .lexipro-fab-ripple {
                position: absolute;
                border-radius: 50%;
                pointer-events: none;
                z-index: 0;
                background: radial-gradient(circle, rgba(41, 118, 255, 0.32) 0%, rgba(168, 206, 245, 0.16) 55%, transparent 72%);
                transform: scale(0);
                animation: lexipro-fab-ripple-expand 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards;
            }
            @keyframes lexipro-fab-ripple-expand {
                0% {
                    transform: scale(0);
                    opacity: 0.9;
                }
                100% {
                    transform: scale(1);
                    opacity: 0;
                }
            }
            .lexipro-site-fab-icon,
            .lexipro-site-fab-label {
                position: relative;
                z-index: 1;
            }
            .lexipro-site-fab-icon {
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 19px;
                flex-shrink: 0;
            }
            .lexipro-site-logo-icon {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 30px;
                height: 30px;
                border-radius: 999px;
                background: linear-gradient(180deg, #4384EC, #2976FF);
                color: #FFFFFF;
                border: 1.5px solid #174789;
                font-weight: 800;
                font-size: 15px;
                line-height: 1;
                box-shadow: 0 2px 0 #17468A;
                transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
            }
            .lexipro-site-fab:hover .lexipro-site-logo-icon {
                transform: scale(1.06);
            }
            .lexipro-site-fab:not(.dragging):active .lexipro-site-logo-icon {
                transform: scale(0.92);
            }
            .lexipro-site-spinner {
                display: inline-block;
                animation: lexipro-spin 1s infinite linear;
            }
            @keyframes lexipro-spin {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
            }
            .lexipro-site-fab-label {
                font-size: 14px;
                font-weight: 700;
                letter-spacing: 0.1px;
                line-height: 1;
                white-space: nowrap;
                max-width: 0;
                opacity: 0;
                overflow: hidden;
                transition: max-width 0.26s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease;
            }
            .lexipro-site-fab:hover .lexipro-site-fab-label,
            .lexipro-site-fab:focus-visible .lexipro-site-fab-label,
            .lexipro-site-fab.is-translating .lexipro-site-fab-label {
                max-width: 168px;
                opacity: 1;
            }
            .lexipro-site-badge {
                position: absolute;
                top: -4px;
                right: 4px;
                background: #1D56D8;
                color: #FFFFFF;
                font-size: 12px;
                font-weight: 700;
                padding: 2px 7px;
                border-radius: 999px;
                border: 2px solid #FFFFFF;
                box-shadow: 0 2px 0 #174789, 0 3px 10px rgba(41, 118, 255, 0.28);
                cursor: pointer;
                z-index: 2;
                transition: transform 0.12s ease;
            }
            .lexipro-site-badge:active {
                transform: translateY(1px) scale(0.95);
            }

            /* 原文/中文 切换微型胶囊按钮（与动森统一立体按压手感，仅随系统主色切换） */
            .lexipro-orig-toggle-btn {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                margin-left: 8px;
                padding: 2px 9px;
                font-size: 12px;
                line-height: 16px;
                border-radius: 999px;
                border: 1px solid #CECECE;
                border-bottom: 2.5px solid #AFAFAF;
                background: linear-gradient(180deg, #FFFFFF, #F9F9F9);
                color: #595959;
                cursor: pointer;
                vertical-align: middle;
                transition: transform 0.12s ease, background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
                user-select: none;
                font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;
                font-weight: 600;
                box-sizing: border-box;
                white-space: nowrap;
            }
            .lexipro-orig-toggle-btn:hover {
                background: #EEF5FF;
                border-color: #95B6F9;
                border-bottom-color: #2976FF;
                color: #1D4ED8;
                transform: translateY(-1px);
            }
            .lexipro-orig-toggle-btn:active {
                transform: translateY(2px);
                border-bottom-width: 1px;
            }
            .lexipro-orig-toggle-btn.showing-orig {
                background: #EEF5FF;
                border-color: #95B6F9;
                border-bottom-color: #2976FF;
                color: #174789;
            }
            .lexipro-orig-toggle-btn[data-host-theme="dark"] {
                background: #101010 !important;
                border-color: #2D2D2D !important;
                border-bottom-color: #000000 !important;
                color: #FFFFFF !important;
            }
            .lexipro-orig-toggle-btn[data-host-theme="dark"]:hover,
            .lexipro-orig-toggle-btn[data-host-theme="dark"].showing-orig {
                background: rgba(67, 132, 236, 0.24) !important;
                border-color: #4384EC !important;
                border-bottom-color: #174789 !important;
                color: #A8CEF5 !important;
            }
            .lexipro-orig-toggle-btn[data-host-theme="light"] {
                background: linear-gradient(180deg, #FFFFFF, #F9F9F9) !important;
                border-color: #CECECE !important;
                border-bottom-color: #AFAFAF !important;
                color: #595959 !important;
            }
            .lexipro-orig-toggle-btn[data-host-theme="light"]:hover,
            .lexipro-orig-toggle-btn[data-host-theme="light"].showing-orig {
                background: #EEF5FF !important;
                border-color: #95B6F9 !important;
                border-bottom-color: #2976FF !important;
                color: #1D4ED8 !important;
            }
            .lexipro-orig-toggle-icon {
                font-size: 12px;
                opacity: 0.85;
            }

            /* FluentRead 全文双语容器与排版安全约束 */
            .fluent-read-bilingual-content {
                display: block;
                word-break: break-word;
                overflow-wrap: break-word;
                box-sizing: border-box;
                max-width: 100%;
            }
            .fluent-read-source-line[data-fr-translation-segment="true"][data-fr-has-translation="true"] {
                display: block;
                width: 100%;
                max-width: 100%;
            }
            .fluent-read-bilingual-content[data-fr-flow-contained="true"] {
                contain: inline-size !important;
                max-width: 100%;
            }
            .fr-preserved-inline-token {
                font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Microsoft YaHei UI", "Microsoft YaHei", monospace;
                font-size: 0.9em;
                padding: 0.08em 0.36em;
                margin: 0 0.12em;
                border-radius: 5px;
                background: rgba(41, 118, 255, 0.12);
                color: inherit;
                word-break: break-all;
            }

            /* FluentRead 延迟加载指示器（180ms 防闪烁三点呼吸动效） */
            .fluent-read-loading {
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                gap: 2.5px !important;
                width: 18px !important;
                height: 14px !important;
                margin: 0 0 0 6px !important;
                padding: 0 !important;
                vertical-align: -1px !important;
                pointer-events: none !important;
                user-select: none !important;
            }
            .fluent-read-loading > i {
                display: block !important;
                width: 3.5px !important;
                height: 3.5px !important;
                border-radius: 50% !important;
                background: #2976FF !important;
                opacity: 0.45 !important;
                animation: fluent-read-loading-dot 1.05s ease-in-out infinite !important;
            }
            .fluent-read-loading > i:nth-child(2) {
                animation-delay: 0.14s !important;
            }
            .fluent-read-loading > i:nth-child(3) {
                animation-delay: 0.28s !important;
            }
            @keyframes fluent-read-loading-dot {
                0%, 80%, 100% {
                    opacity: 0.35;
                    transform: scale(0.8);
                }
                40% {
                    opacity: 1;
                    transform: scale(1.15);
                }
            }

            /* FluentRead 失败重试局部胶囊控件 */
            .fluent-read-retry-wrapper {
                display: inline-flex !important;
                max-width: 100% !important;
                margin-inline-start: 6px !important;
                align-items: center !important;
                flex-wrap: wrap !important;
                gap: 4px !important;
                vertical-align: middle !important;
                pointer-events: auto !important;
            }
            .fluent-read-failure-action {
                box-sizing: border-box !important;
                display: inline-flex !important;
                min-height: 22px !important;
                margin: 0 !important;
                padding: 2px 9px !important;
                border: 1px solid #95B6F9 !important;
                border-bottom: 2.5px solid #2976FF !important;
                align-items: center !important;
                gap: 4px !important;
                border-radius: 999px !important;
                color: #174789 !important;
                background: linear-gradient(180deg, #FFFFFF, #EEF5FF) !important;
                font-family: inherit !important;
                font-size: 11px !important;
                font-weight: 700 !important;
                line-height: 1.2 !important;
                white-space: nowrap !important;
                cursor: pointer !important;
                user-select: none !important;
                transition: transform 0.12s ease, border-bottom-width 0.12s ease, background 0.12s ease !important;
            }
            .fluent-read-failure-action:hover {
                background: #A8CEF5 !important;
                transform: translateY(-1px) !important;
            }
            .fluent-read-failure-action:active {
                transform: translateY(2px) !important;
                border-bottom-width: 1px !important;
            }

            /* FluentRead 全文翻译浮动进度面板 (TranslationProgressPanel UI) */
            .fr-translation-progress {
                box-sizing: border-box;
                position: fixed;
                right: 32px;
                bottom: 108px;
                z-index: 2147483645;
                display: grid;
                grid-template-columns: 34px minmax(0, 1fr) 28px;
                gap: 10px;
                align-items: center;
                width: min(296px, calc(100vw - 32px));
                padding: 11px 10px 11px 12px;
                border: 2px solid #CECECE;
                border-radius: 16px;
                background: #FFFFFF;
                box-shadow: 0 6px 0 #CFCFCF, 0 12px 26px rgba(16, 16, 16, 0.14);
                color: #101010;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
                font-size: 12px;
                line-height: 1.38;
                pointer-events: auto;
                transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
            }
            .fr-translation-progress.fr-hidden {
                opacity: 0;
                pointer-events: none;
                transform: translateY(8px) scale(0.97);
            }
            .fr-progress-indicator {
                display: flex;
                align-items: flex-end;
                justify-content: center;
                gap: 3px;
                width: 34px;
                height: 34px;
                padding: 8px 7px;
                border-radius: 10px;
                background: #EEF5FF;
                border: 1px solid #95B6F9;
                color: #2976FF;
                box-sizing: border-box;
            }
            .fr-progress-indicator i {
                display: block;
                width: 4px;
                height: 8px;
                border-radius: 999px;
                background: currentColor;
                animation: fr-progress-pulse 0.72s ease-in-out infinite alternate;
            }
            .fr-progress-indicator i:nth-child(2) {
                height: 14px;
                animation-delay: 0.16s;
            }
            .fr-progress-indicator i:nth-child(3) {
                height: 11px;
                animation-delay: 0.32s;
            }
            .fr-translation-progress.fr-idle:not(.fr-failed) .fr-progress-indicator i {
                animation: none;
                opacity: 0.9;
            }
            .fr-progress-warning {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 34px;
                height: 34px;
                border-radius: 10px;
                background: rgb(255, 190, 136);
                color: #DF4F46;
                font-weight: 800;
                font-size: 15px;
            }
            @keyframes fr-progress-pulse {
                from { transform: scaleY(0.45); opacity: 0.48; }
                to { transform: scaleY(1); opacity: 1; }
            }
            .fr-progress-copy {
                display: flex;
                min-width: 0;
                flex-direction: column;
                gap: 3px;
            }
            .fr-progress-copy strong {
                color: #101010;
                font-size: 13px;
                font-weight: 700;
                letter-spacing: 0.01em;
            }
            .fr-progress-counts {
                display: flex;
                align-items: center;
                gap: 7px;
                color: #6C6C6C;
                font-size: 11.5px;
                white-space: nowrap;
                flex-wrap: wrap;
            }
            .fr-progress-counts b {
                color: #2976FF;
                font-variant-numeric: tabular-nums;
                font-weight: 750;
            }
            .fr-progress-divider {
                width: 1px;
                height: 10px;
                background: #CECECE;
            }
            .fr-progress-actions {
                display: flex;
                align-items: center;
                gap: 6px;
                margin-top: 3px;
            }
            .fr-progress-action {
                appearance: none;
                border: 1px solid #CECECE;
                border-bottom: 2.5px solid #AFAFAF;
                border-radius: 999px;
                background: linear-gradient(180deg, #FFFFFF, #F9F9F9);
                color: #101010;
                padding: 3px 10px;
                font-size: 12px;
                font-weight: 700;
                cursor: pointer;
                transition: transform 0.12s ease, border-bottom-width 0.12s ease, background 0.12s ease, color 0.12s ease;
            }
            .fr-progress-action:hover:not(:disabled) {
                background: #EEF5FF;
                border-color: #95B6F9;
                border-bottom-color: #2976FF;
                color: #174789;
                transform: translateY(-1px);
            }
            .fr-progress-action:active:not(:disabled) {
                transform: translateY(2px);
                border-bottom-width: 1px;
            }
            .fr-progress-dismiss {
                display: grid;
                width: 28px;
                height: 28px;
                margin: 0;
                padding: 0;
                place-items: center;
                border: 1px solid #CECECE;
                border-bottom: 2.5px solid #AFAFAF;
                border-radius: 999px;
                background: linear-gradient(180deg, #FFFFFF, #F9F9F9);
                color: #6C6C6C;
                cursor: pointer;
                font-size: 13px;
                font-weight: 700;
                line-height: 1;
                transition: transform 0.12s ease, border-bottom-width 0.12s ease, background 0.12s ease, color 0.12s ease;
            }
            .fr-progress-dismiss:hover {
                background: #EEF5FF;
                border-color: #95B6F9;
                border-bottom-color: #2976FF;
                color: #174789;
                transform: translateY(-1px);
            }
            .fr-progress-dismiss:active {
                transform: translateY(2px);
                border-bottom-width: 1px;
            }
            @keyframes fr-locate-flash {
                0% { box-shadow: 0 0 0 0 rgba(41, 118, 255, 0.52); background-color: rgba(41, 118, 255, 0.16); }
                70% { box-shadow: 0 0 0 10px rgba(41, 118, 255, 0); background-color: rgba(41, 118, 255, 0.08); }
                100% { box-shadow: none; background-color: transparent; }
            }
            .fr-locate-highlight {
                animation: fr-locate-flash 1.6s ease-out;
                border-radius: 6px;
            }

            /* 样式 2: 左导引线 + 虚线下划线双语对照（颜色、字重、大小严格继承原文，左导引线防止阅读串行） */
            .lexipro-trans-underline {
                margin-top: 6px;
                padding: 1px 0 3px 10px;
                border-left: 2.5px solid rgba(41, 118, 255, 0.78);
                border-bottom: 1px dashed rgba(41, 118, 255, 0.45);
                color: inherit !important;
                font-family: inherit;
                font-size: inherit;
                line-height: inherit;
                font-weight: inherit !important;
                display: block;
                max-width: 100%;
                box-sizing: border-box;
                overflow-wrap: break-word;
                word-break: break-word;
                opacity: 1 !important;
            }

            /* 样式 3: 独立轻量卡片（与动森统一圆角实体卡片边框，仅配色随系统规范切换） */
            .lexipro-trans-card {
                margin: 6px 0 10px 0;
                padding: 10px 14px;
                max-width: 100%;
                box-sizing: border-box;
                overflow-wrap: break-word;
                word-break: break-word;
                background: #FFFFFF;
                border: 2px solid #CECECE;
                border-left: 4px solid #2976FF;
                border-radius: 16px;
                box-shadow: 0 3px 0 #CFCFCF;
                font-size: 13.5px;
                line-height: 1.62;
                color: #101010;
                clear: both;
            }
            .lexipro-trans-card[data-host-theme="light"] {
                background: #FFFFFF !important;
                border-color: #CECECE !important;
                border-left: 4px solid #2976FF !important;
                color: #101010 !important;
                box-shadow: 0 3px 0 #CFCFCF !important;
            }
            .lexipro-trans-card[data-host-theme="light"] .lexipro-trans-card-badge {
                color: #1D4ED8 !important;
            }
            .lexipro-trans-card[data-host-theme="light"] .lexipro-trans-card-btn {
                background: #F9F9F9 !important;
                border-color: #CECECE !important;
                border-bottom-color: #AFAFAF !important;
                color: #101010 !important;
            }
            .lexipro-trans-card[data-host-theme="dark"] {
                background: #101010 !important;
                border-color: #2D2D2D !important;
                border-left: 4px solid #4384EC !important;
                color: #FFFFFF !important;
                box-shadow: 0 4px 0 #2D2D2D !important;
            }
            .lexipro-trans-card[data-host-theme="dark"] .lexipro-trans-card-badge {
                color: #A8CEF5 !important;
            }
            .lexipro-trans-card[data-host-theme="dark"] .lexipro-trans-card-btn {
                background: #2D2D2D !important;
                border-color: #2D2D2D !important;
                border-bottom-color: #000000 !important;
                color: #FFFFFF !important;
            }
            .lexipro-trans-card-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 4px;
                font-size: 12px;
                user-select: none;
            }
            .lexipro-trans-card-badge {
                color: #1D4ED8;
                font-weight: 700;
            }
            .lexipro-trans-card-btn {
                background: #F9F9F9;
                border: 1px solid #CECECE;
                border-bottom: 2px solid #AFAFAF;
                font-size: 12px;
                color: #101010;
                cursor: pointer;
                padding: 2px 10px;
                border-radius: 999px;
                font-weight: 700;
                transition: transform 0.12s ease, border-bottom-width 0.12s ease, background 0.12s ease, color 0.12s ease;
            }
            .lexipro-trans-card-btn:hover {
                background: #EEF5FF;
                border-color: #95B6F9;
                border-bottom-color: #2976FF;
                color: #174789;
                transform: translateY(-1px);
            }
            .lexipro-trans-card-btn:active {
                transform: translateY(2px);
                border-bottom-width: 1px;
            }

            .lexipro-site-toast {
                position: fixed;
                bottom: 24px;
                left: 50%;
                transform: translateX(-50%) translateY(20px);
                background: linear-gradient(180deg, #4384EC, #2976FF);
                border: 2px solid #FFFFFF;
                border-bottom: 4px solid #174789;
                color: #FFFFFF;
                padding: 8px 18px;
                border-radius: 999px;
                font-size: 12.5px;
                font-weight: 800;
                box-shadow: 0 6px 20px rgba(41, 118, 255, 0.34);
                backdrop-filter: blur(12px);
                -webkit-backdrop-filter: blur(12px);
                z-index: 2147483647;
                opacity: 0;
                pointer-events: none;
                transition: all 0.22s ease;
            }
            .lexipro-site-toast.show {
                opacity: 1;
                transform: translateX(-50%) translateY(0);
            }

            /* ================= 现代极简 · 黑夜模式 (html[data-lexipro-skin="modern"][data-lexipro-theme="dark"]) ================= */
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-site-fab {
                background: #101010;
                color: #FFFFFF;
                border: 2px solid #2D2D2D;
                border-bottom: 5px solid #000000;
                box-shadow: 0 10px 26px rgba(0, 0, 0, 0.54);
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-site-fab:hover {
                background: #2D2D2D;
                border-color: #4384EC;
                border-bottom-color: #174789;
                color: #A8CEF5;
                transform: translateY(-2px) scale(1.02);
                box-shadow: 0 14px 28px rgba(41, 118, 255, 0.28);
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-site-fab:not(.dragging):active {
                transform: translateY(3px) scale(0.96);
                border-bottom-width: 2px;
                border-color: #174789;
                box-shadow: 0 3px 8px rgba(41, 118, 255, 0.2);
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-fab-ripple {
                background: radial-gradient(circle, rgba(67, 132, 236, 0.36) 0%, rgba(168, 206, 245, 0.18) 55%, transparent 72%);
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-site-logo-icon {
                background: linear-gradient(180deg, #4384EC, #2976FF);
                color: #FFFFFF;
                border: 1.5px solid #174789;
                box-shadow: 0 2px 0 #17468A;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-orig-toggle-btn {
                background: #101010;
                border-color: #2D2D2D;
                border-bottom-color: #000000;
                color: #FFFFFF;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-orig-toggle-btn:hover {
                background: rgba(67, 132, 236, 0.24);
                border-color: #4384EC;
                border-bottom-color: #174789;
                color: #A8CEF5;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-orig-toggle-btn:active {
                transform: translateY(2px);
                border-bottom-width: 1px;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-orig-toggle-btn.showing-orig {
                background: rgba(67, 132, 236, 0.22);
                border-color: #4384EC;
                border-bottom-color: #174789;
                color: #A8CEF5;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-trans-underline {
                border-left-color: rgba(67, 132, 236, 0.85);
                border-bottom-color: rgba(67, 132, 236, 0.55);
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-trans-card {
                background: #101010;
                border-color: #2D2D2D;
                border-left-color: #4384EC;
                color: #FFFFFF;
                box-shadow: 0 4px 0 #2D2D2D;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-trans-card-badge {
                color: #A8CEF5;
            }
            html[data-lexipro-skin="modern"][data-theme="dark"] .lexipro-trans-card-btn,
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-trans-card-btn {
                background: #2D2D2D;
                border-color: #2D2D2D;
                border-bottom-color: #000000;
                color: #FFFFFF;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-trans-card-btn:hover {
                background: rgba(67, 132, 236, 0.24);
                border-color: #4384EC;
                border-bottom-color: #174789;
                color: #A8CEF5;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-trans-card-btn:active {
                transform: translateY(2px);
                border-bottom-width: 1px;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .lexipro-site-toast {
                background: linear-gradient(180deg, #4384EC, #2976FF);
                border-color: #FFFFFF;
                border-bottom-color: #174789;
                color: #FFFFFF;
                box-shadow: 0 8px 28px rgba(41, 118, 255, 0.42);
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .fr-translation-progress,
            .fr-translation-progress.fr-dark {
                border-color: #2D2D2D;
                background: #101010;
                box-shadow: 0 6px 0 #2D2D2D, 0 14px 30px rgba(0, 0, 0, 0.56);
                color: #FFFFFF;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .fr-progress-indicator,
            .fr-translation-progress.fr-dark .fr-progress-indicator {
                background: rgba(67, 132, 236, 0.2);
                border-color: #3F67BF;
                color: #A8CEF5;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .fr-progress-copy strong,
            .fr-translation-progress.fr-dark .fr-progress-copy strong {
                color: #FFFFFF;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .fr-progress-counts,
            .fr-translation-progress.fr-dark .fr-progress-counts {
                color: #AFAFAF;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .fr-progress-counts b,
            .fr-translation-progress.fr-dark .fr-progress-counts b {
                color: #A8CEF5;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .fr-progress-action,
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .fr-progress-dismiss {
                background: #2D2D2D;
                border-color: #2D2D2D;
                border-bottom-color: #000000;
                color: #FFFFFF;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .fr-progress-action:hover,
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .fr-progress-dismiss:hover {
                background: rgba(67, 132, 236, 0.24);
                border-color: #4384EC;
                border-bottom-color: #174789;
                color: #A8CEF5;
            }
            html[data-lexipro-skin="modern"][data-lexipro-theme="dark"] .fluent-read-failure-action {
                background: rgba(67, 132, 236, 0.2) !important;
                border-color: #3F67BF !important;
                border-bottom-color: #174789 !important;
                color: #A8CEF5 !important;
            }

            /* ================= 皮肤二：动森经典风格 (html[data-lexipro-skin="animal_island"]) ================= */
            html[data-lexipro-skin="animal_island"] .lexipro-site-fab-container {
                font-family: "Nunito", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-site-fab {
                background: #ffffff;
                color: #794f27;
                border: 2px solid #dcd8d1;
                border-bottom: 5px solid #bdae9d;
                box-shadow: 0 10px 24px rgba(114, 93, 66, 0.18);
                backdrop-filter: none;
                font-weight: 800;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-site-fab:hover {
                background: linear-gradient(180deg, #effdf8, #dff8ef);
                border-color: #82d5bb;
                border-bottom-color: #5cb8a1;
                color: #0b8079;
                transform: translateY(-2px) scale(1.02);
                box-shadow: 0 14px 28px rgba(18, 169, 157, 0.28);
            }
            html[data-lexipro-skin="animal_island"] .lexipro-site-fab:not(.dragging):active {
                transform: translateY(3px) scale(0.96);
                border-bottom-width: 2px;
                box-shadow: 0 3px 8px rgba(18, 169, 157, 0.16);
            }
            html[data-lexipro-skin="animal_island"] .lexipro-fab-ripple {
                background: radial-gradient(circle, rgba(25, 200, 185, 0.34) 0%, rgba(25, 200, 185, 0.14) 55%, transparent 72%);
            }
            html[data-lexipro-skin="animal_island"] .lexipro-site-logo-icon {
                background: linear-gradient(180deg, #ffe18d, #f7cd67);
                color: #794f27;
                border: 1.5px solid #d6a943;
                border-radius: 999px;
                box-shadow: 0 2px 0 #c69a37;
                font-size: 15px;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-site-badge {
                background: #19c8b9;
                color: #ffffff;
                border: 2px solid #ffffff;
                box-shadow: 0 2px 0 #12a99d;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-orig-toggle-btn {
                background: #ffffff;
                border: 1px solid #dcd8d1;
                border-bottom: 2.5px solid #c4b89e;
                border-radius: 999px;
                color: #725d42;
                font-weight: 700;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-orig-toggle-btn:hover {
                background: #effdf8;
                border-color: #82d5bb;
                border-bottom-color: #60bba5;
                color: #0b8079;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-orig-toggle-btn.showing-orig {
                background: #e8faf5;
                border-color: #82d5bb;
                border-bottom-color: #60bba5;
                color: #0b8079;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-trans-underline {
                border-left-color: rgba(25, 200, 185, 0.85);
                border-bottom-color: rgba(25, 200, 185, 0.42);
            }
            html[data-lexipro-skin="animal_island"][data-lexipro-theme="dark"] .lexipro-site-fab {
                background: #2b251e;
                color: #f3e7d3;
                border-color: #4a3f32;
                border-bottom-color: #16130f;
                box-shadow: 0 10px 26px rgba(0, 0, 0, 0.48);
            }
            html[data-lexipro-skin="animal_island"][data-lexipro-theme="dark"] .lexipro-site-fab:hover {
                background: #332b23;
                border-color: #2dd4bf;
                border-bottom-color: #0f766e;
                color: #5eead4;
            }
            html[data-lexipro-skin="animal_island"][data-lexipro-theme="dark"] .fr-translation-progress {
                background: rgba(42, 36, 29, 0.96);
                border-color: #4a3f32;
                box-shadow: 0 6px 0 #16130f, 0 14px 30px rgba(0, 0, 0, 0.48);
                color: #f3e7d3;
            }
            html[data-lexipro-skin="animal_island"][data-lexipro-theme="dark"] .fr-progress-copy strong {
                color: #f5ead8;
            }
            html[data-lexipro-skin="animal_island"][data-lexipro-theme="dark"] .fr-progress-counts {
                color: #bda88e;
            }
            html[data-lexipro-skin="animal_island"][data-lexipro-theme="dark"] .fr-progress-counts b {
                color: #5eead4;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-trans-card {
                background: #ffffff;
                border: 2px solid #dcd8d1;
                border-left: 4px solid #19c8b9;
                border-radius: 16px;
                color: #725d42;
                box-shadow: 0 3px 0 rgba(196, 184, 158, 0.42);
            }
            html[data-lexipro-skin="animal_island"] .lexipro-trans-card-badge {
                color: #0b8079;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-trans-card-btn {
                background: #ffffff;
                border: 1px solid #dcd8d1;
                border-bottom: 2px solid #c4b89e;
                border-radius: 999px;
                color: #725d42;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-trans-card-btn:hover {
                background: #e8faf5;
                border-color: #82d5bb;
                color: #0b8079;
            }
            html[data-lexipro-skin="animal_island"] .lexipro-site-toast {
                background: linear-gradient(180deg, #26d9c6, #19c8b9);
                border: 2px solid #ffffff;
                border-bottom: 4px solid #12a99d;
                color: #ffffff;
                font-weight: 800;
                box-shadow: 0 6px 20px rgba(18, 169, 157, 0.35);
            }
            html[data-lexipro-skin="animal_island"] .fr-translation-progress {
                font-family: "Nunito", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif;
                border: 2px solid #dcd8d1;
                background: #ffffff;
                box-shadow: 0 6px 0 #c4b89e, 0 12px 26px rgba(114, 93, 66, 0.18);
                color: #725d42;
            }
            html[data-lexipro-skin="animal_island"] .fr-progress-indicator {
                background: linear-gradient(180deg, #e8faf5, #d2f6ec);
                border: 1px solid #82d5bb;
                color: #0b8079;
            }
            html[data-lexipro-skin="animal_island"] .fr-progress-copy strong {
                color: #794f27;
            }
            html[data-lexipro-skin="animal_island"] .fr-progress-counts {
                color: #8b765b;
            }
            html[data-lexipro-skin="animal_island"] .fr-progress-counts b {
                color: #0b8079;
            }
            html[data-lexipro-skin="animal_island"] .fr-progress-action,
            html[data-lexipro-skin="animal_island"] .fr-progress-dismiss {
                background: #ffffff;
                border-color: #dcd8d1;
                border-bottom-color: #c4b89e;
                color: #725d42;
            }
            html[data-lexipro-skin="animal_island"] .fr-progress-action:hover,
            html[data-lexipro-skin="animal_island"] .fr-progress-dismiss:hover {
                background: #effdf8;
                border-color: #82d5bb;
                border-bottom-color: #60bba5;
                color: #0b8079;
            }
            html[data-lexipro-skin="animal_island"] .fluent-read-failure-action {
                background: #ffffff !important;
                border-color: #dcd8d1 !important;
                border-bottom-color: #c4b89e !important;
                color: #725d42 !important;
            }
            html[data-lexipro-skin="animal_island"] .fluent-read-loading > i {
                background: #19c8b9 !important;
            }
            #lexipro-site-fab .lexipro-site-logo-icon {
                background: var(--pt-site-logo) center / contain no-repeat;
                border: 0;
                border-radius: 0;
                box-shadow: none;
            }
            html[data-lexipro-skin="mono"] :is(.lexipro-site-fab, .lexipro-site-toast, .fr-translation-progress) {
                color: var(--pt-text);
                background: var(--pt-float);
                border: 2px solid var(--pt-edge);
                box-shadow: 0 5px 0 var(--pt-lip), 0 12px 24px rgba(0, 0, 0, 0.14);
            }
            html[data-lexipro-skin="mono"] .lexipro-site-fab {
                border-bottom: 4px solid var(--pt-lip);
            }
            html[data-lexipro-skin="mono"] .lexipro-site-fab:hover {
                border-color: var(--pt-strong);
                border-bottom-color: var(--pt-strong-lip);
                transform: translateY(-2px) scale(1.02);
                box-shadow: 0 6px 0 var(--pt-lip), 0 14px 26px rgba(0, 0, 0, 0.16);
            }
            html[data-lexipro-skin="mono"] .lexipro-site-fab:not(.dragging):active {
                transform: translateY(3px) scale(0.96);
                border-bottom-width: 2px;
                box-shadow: 0 2px 0 var(--pt-lip);
            }
            html[data-lexipro-skin="mono"] .lexipro-fab-ripple { background: var(--pt-hover); }
            html[data-lexipro-skin="mono"] .fr-progress-warning { background: #FEF3C7; color: #92400E; }
            html[data-lexipro-skin="mono"][data-lexipro-theme="dark"] .fr-progress-warning { background: rgba(245, 158, 11, 0.2); color: #FCD34D; }
            html[data-lexipro-skin="mono"] .lexipro-site-toast { backdrop-filter: none; }
            html[data-lexipro-skin="mono"] .lexipro-site-badge {
                background: var(--pt-strong);
                color: var(--pt-on-strong);
                border-color: var(--pt-float);
            }
            html[data-lexipro-skin="mono"] .lexipro-trans-card[data-host-theme] {
                color: var(--pt-text) !important;
                background: var(--pt-card) !important;
                border: 1.5px solid var(--pt-edge) !important;
                border-left: 3.5px solid #1D63ED !important;
                box-shadow: 0 3px 0 var(--pt-lip) !important;
            }
            html[data-lexipro-skin="mono"][data-lexipro-theme="dark"] .lexipro-trans-card[data-host-theme] {
                border-left-color: #60A5FA !important;
            }
            html[data-lexipro-skin="mono"] .lexipro-trans-card .lexipro-trans-card-badge { color: #1D4ED8 !important; }
            html[data-lexipro-skin="mono"][data-lexipro-theme="dark"] .lexipro-trans-card .lexipro-trans-card-badge { color: #93C5FD !important; }
            html[data-lexipro-skin="mono"] :is(.lexipro-trans-card .lexipro-trans-card-btn, .lexipro-orig-toggle-btn[data-host-theme], .fr-progress-action, .fr-progress-dismiss, .fluent-read-failure-action) {
                background: var(--pt-card) !important;
                color: var(--pt-text) !important;
                border: 1.5px solid var(--pt-edge) !important;
                border-bottom-width: 2.5px !important;
                box-shadow: 0 2px 0 var(--pt-lip);
                transition: transform 0.12s ease, box-shadow 0.12s ease, background 0.14s ease, border-color 0.14s ease;
            }
            html[data-lexipro-skin="mono"] :is(.lexipro-trans-card .lexipro-trans-card-btn, .lexipro-orig-toggle-btn[data-host-theme], .fr-progress-action, .fr-progress-dismiss, .fluent-read-failure-action):hover {
                background: var(--pt-hover) !important;
                border-color: var(--pt-strong) !important;
                transform: translateY(-1px);
                box-shadow: 0 3px 0 var(--pt-lip);
            }
            html[data-lexipro-skin="mono"] :is(.lexipro-trans-card .lexipro-trans-card-btn, .lexipro-orig-toggle-btn[data-host-theme], .fr-progress-action, .fr-progress-dismiss, .fluent-read-failure-action):active {
                transform: translateY(2px);
                border-bottom-width: 1px !important;
                box-shadow: 0 1px 0 var(--pt-lip);
            }
            html[data-lexipro-skin="mono"] .fr-progress-copy strong,
            html[data-lexipro-skin="mono"] .fr-progress-counts b { color: var(--pt-text); }
            html[data-lexipro-skin="mono"] .fr-progress-counts { color: var(--pt-secondary); }
            html[data-lexipro-skin="mono"] .fr-progress-indicator { background: #EEF5FF; border-color: #95B6F9; }
            html[data-lexipro-skin="mono"][data-lexipro-theme="dark"] .fr-progress-indicator { background: rgba(67, 132, 236, 0.2); border-color: #3F67BF; }
            html[data-lexipro-skin="mono"] :is(.fr-progress-indicator i, .fluent-read-loading > i) { background: #1D63ED !important; }
            html[data-lexipro-skin="mono"][data-lexipro-theme="dark"] :is(.fr-progress-indicator i, .fluent-read-loading > i) { background: #60A5FA !important; }
            html[data-lexipro-skin="mono"] .lexipro-trans-underline { border-color: rgba(29, 99, 237, 0.65) !important; }
            html[data-lexipro-skin="mono"][data-lexipro-theme="dark"] .lexipro-trans-underline { border-color: rgba(96, 165, 250, 0.7) !important; }

            @media (prefers-reduced-motion: reduce) {
                .lexipro-site-fab-container *,
                .lexipro-site-toast,
                #fr-progress-panel,
                #fr-progress-panel *,
                .fluent-read-loading > i {
                    animation-duration: 0.001ms !important;
                    animation-iteration-count: 1 !important;
                    transition-duration: 0.001ms !important;
                }
            }
            @media (prefers-reduced-transparency: reduce) {
                .lexipro-site-toast {
                    backdrop-filter: none !important;
                    -webkit-backdrop-filter: none !important;
                }
            }
        `);

        // ================= 移植 FluentRead 全文沉浸式翻译核心算法与 UI 设计 =================
        // 沉浸式翻译基础块级语义标签与排除标签（兼容历史检测与通用回退）
        const IMMERSIVE_BLOCK_TAGS = new Set([
            'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
            'LI', 'BLOCKQUOTE', 'ARTICLE', 'SECTION',
            'DD', 'DT', 'FIGCAPTION'
        ]);

        const IMMERSIVE_EXCLUDE_TAGS = new Set([
            'SCRIPT', 'STYLE', 'CODE', 'PRE', 'SVG', 'MATH',
            'NOSCRIPT', 'IFRAME', 'CANVAS', 'VIDEO', 'AUDIO',
            'INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'BUTTON'
        ]);

        // FluentRead 硬剪枝标签、内联受保护代码标签与结构过滤规则
        const FR_HARD_PRUNE_TAGS = new Set([
            'HEAD', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME',
            'INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'MATH',
            'SVG', 'CANVAS', 'AUDIO', 'VIDEO', 'OBJECT',
            'TEMPLATE', 'XMP', 'IMG', 'BR', 'HR'
        ]);
        const FR_PROTECTED_INLINE_TAGS = new Set(['PRE', 'CODE', 'KBD', 'SAMP', 'VAR', 'TIME']);
        const FR_STRUCTURAL_EXCLUSION_TAGS = new Set(['NAV', 'FOOTER', 'HEADER']);
        const FR_SEMANTIC_HEADING_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
        const FR_LEAF_TEXT_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'DD', 'DT', 'FIGCAPTION', 'TD', 'TH']);
        const FR_MIXED_CONTAINER_TAGS = new Set(['DIV', 'ARTICLE', 'SECTION', 'MAIN']);
        const FR_CALLOUT_HINT_PATTERN = /\b(note|tip|warning|caution|important|callout|admonition|aside-note)\b/i;
        const FR_ICON_FONT_PATTERN = /(Material\s*(?:Icons|Symbols)|Font\s*Awesome|Google\s*Symbols|Glyphicons|icomoon|codicon|lucide|heroicon|feather)/i;
        const FR_MATH_SELECTOR = 'mjx-container, .MathJax, .MathJax_Display, .katex, .mwe-math-element, .ltx_Math';
        const FR_FOREIGN_TRANSLATION_SELECTOR = '.immersive-translate-target-translation, .immersive-translate-target-wrapper, .fluent-read-bilingual-content, .lexipro-site-fab-container, #imt-shadow-host, #fr-progress-panel';
        const FR_INTERACTIVE_CONTROL_SELECTOR = 'button, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="checkbox"], [role="radio"], .btn, .button';

        // FluentRead 视口优先调度与防饥饿常量
        const FR_PREFETCH_MARGIN_PX = 600;
        const FR_BACKGROUND_MAX_WAIT_MS = 8000;
        const FR_FOREGROUND_DISPATCH_QUOTA = 8;

        const pageTranslationCache = new Map();
        const frVisibleIds = new Set();
        const frNearIds = new Set();
        let frScrollDirection = 'forward';
        let frLastScrollY = typeof window !== 'undefined' && typeof window.scrollY === 'number' ? window.scrollY : 0;
        let frForegroundDispatchedSinceBg = 0;
        let frProgressPanel = null;
        let frProgressDismissed = false;
        let frProgressAutoHideTimer = null;
        let frIntersectionObserver = null;

        function safeClosest(el, selector) {
            if (!el || typeof el.closest !== 'function') return null;
            try { return el.closest(selector); } catch (e) { return null; }
        }

        function safeMatches(el, selector) {
            if (!el || typeof el.matches !== 'function') return false;
            try { return el.matches(selector); } catch (e) { return false; }
        }

        function getComputedStyleSafe(el) {
            if (!el || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return null;
            try { return window.getComputedStyle(el); } catch (e) { return null; }
        }

        // FluentRead 图标字体与 MathJax/KaTeX 数学公式保护判定
        function isFluentIconOrMathElement(el) {
            if (!el || el.nodeType !== 1) return false;
            if (safeMatches(el, FR_MATH_SELECTOR) || safeClosest(el, FR_MATH_SELECTOR)) return true;
            const cls = typeof el.className === 'string' ? el.className : '';
            if (/\b(?:material-icons|material-symbols|fa|fas|far|fab|fal|fad|glyphicon|codicon)\b/i.test(cls)) {
                return true;
            }
            const style = getComputedStyleSafe(el);
            if (style && style.fontFamily) {
                const primaryFont = style.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
                if (FR_ICON_FONT_PATTERN.test(primaryFont)) return true;
            }
            return false;
        }

        // FluentRead 结构区域排除（nav/footer/header/marquee 默认不译，但保留其内部 semantic h1-h6 标题及正文中的 callout/aside）
        function isFluentStructuralExcluded(el) {
            if (!el || el.nodeType !== 1) return false;
            let current = el;
            let inHeading = false;
            while (current && current.nodeType === 1) {
                const tag = (current.tagName || '').toUpperCase();
                if (FR_SEMANTIC_HEADING_TAGS.has(tag)) inHeading = true;
                if (FR_STRUCTURAL_EXCLUSION_TAGS.has(tag)) {
                    if (tag === 'HEADER' && inHeading && safeClosest(current, 'article, main')) return false;
                    if (tag === 'HEADER' && inHeading && !safeClosest(current, 'nav') &&
                        !(typeof current.getAttribute === 'function' && /banner|navigation/i.test(current.getAttribute('role') || ''))) {
                        return false;
                    }
                    return true;
                }
                if (typeof current.getAttribute === 'function') {
                    const role = (current.getAttribute('role') || '').toLowerCase();
                    if (role === 'navigation' || role === 'banner' || role === 'marquee' || role === 'menubar' || role === 'tablist') {
                        return true;
                    }
                }
                if (tag === 'ASIDE') {
                    const cls = typeof current.className === 'string' ? current.className : '';
                    const role = typeof current.getAttribute === 'function' ? (current.getAttribute('role') || '') : '';
                    const inArticle = Boolean(safeClosest(current, 'article'));
                    const isMainCallout = Boolean(safeClosest(current, 'main')) && (FR_CALLOUT_HINT_PATTERN.test(cls) || /note/i.test(role));
                    if (!inArticle && !isMainCallout) return true;
                }
                if (tag === 'BODY' || tag === 'HTML') break;
                current = current.parentElement;
            }
            return false;
        }

        // 控件标签过滤：跳过短按钮/菜单开关文案，保留长文章卡片链接与按钮外正文
        function isFluentInteractiveControl(el, text) {
            if (!el || el.nodeType !== 1) return false;
            const ctrl = safeMatches(el, FR_INTERACTIVE_CONTROL_SELECTOR) ? el : safeClosest(el, FR_INTERACTIVE_CONTROL_SELECTOR);
            if (!ctrl) return false;
            const content = (text !== undefined ? text : (el.innerText || el.textContent || '')).trim();
            return content.length <= 64;
        }

        function isNotranslateGuardTriggered(el) {
            let cur = el;
            while (cur && cur.nodeType === 1) {
                const tag = (cur.tagName || '').toUpperCase();
                if (tag === 'HTML' || tag === 'BODY') break;
                const tr = typeof cur.getAttribute === 'function' ? cur.getAttribute('translate') : null;
                if (tr === 'no') return true;
                if (cur.classList && typeof cur.classList.contains === 'function' && cur.classList.contains('notranslate')) return true;
                if (typeof cur.getAttribute === 'function' && cur.getAttribute('aria-hidden') === 'true') return true;
                cur = cur.parentElement;
            }
            return false;
        }

        function isElementVisibleSafe(el) {
            if (!el || el.nodeType !== 1) return false;
            if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
            const cs = getComputedStyleSafe(el);
            if (cs) {
                if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
            }
            if (el.offsetParent === null && el.offsetWidth === 0 && el.offsetHeight === 0 && !cs) {
                return false;
            }
            return true;
        }

        // KISS Translator / FluentRead 混合计算布局判定（识别 display: block/flex/grid/contents 与隐藏辅助节点）
        const KISS_BLOCK_LAYOUT_TAGS = new Set([
            'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'CANVAS', 'DD', 'DIV', 'DL', 'DT',
            'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
            'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'NOSCRIPT', 'OL', 'P', 'PRE', 'SECTION',
            'TABLE', 'TFOOT', 'UL', 'VIDEO'
        ]);

        function getNodeLayoutKind(node) {
            if (!node || node.nodeType !== 1) return 'inline';
            const cs = getComputedStyleSafe(node);
            const display = cs && cs.display ? String(cs.display).trim().toLowerCase() : '';
            if (display === 'none') return 'hidden';
            if (display === 'contents') return 'contents';
            if (!display) {
                const tag = (node.tagName || '').toUpperCase();
                return KISS_BLOCK_LAYOUT_TAGS.has(tag) ? 'block' : 'inline';
            }
            if (display === 'inline' || display === 'inline flow') return 'inline';
            if (display.startsWith('inline') || display.startsWith('ruby') || display === 'math') return 'atomic';
            return 'block';
        }

        function isInlineElementHiddenSafe(el) {
            if (!el || el.nodeType !== 1) return false;
            if (el.hidden || (typeof el.hasAttribute === 'function' && el.hasAttribute('inert'))) return true;
            if (typeof el.getAttribute === 'function' && el.getAttribute('aria-hidden') === 'true') return true;
            if (el.classList && typeof el.classList.contains === 'function' &&
                (el.classList.contains('sr-only') || el.classList.contains('visually-hidden'))) return true;
            const cs = getComputedStyleSafe(el);
            if (!cs) return false;
            if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return true;
            if ((cs.position === 'absolute' || cs.position === 'fixed') &&
                (cs.overflow === 'hidden' || cs.overflow === 'clip') &&
                /^(?:0(?:\.\d+)?|1(?:\.0+)?)px$/.test(String(cs.width || '')) &&
                /^(?:0(?:\.\d+)?|1(?:\.0+)?)px$/.test(String(cs.height || ''))) {
                return true;
            }
            return false;
        }

        function hasReadableBlockChild(el) {
            if (!el) return false;
            if (typeof el.querySelector === 'function' &&
                el.querySelector('p, h1, h2, h3, h4, h5, h6, article, section, blockquote, li, dd, dt, figcaption')) {
                return true;
            }
            const children = el.children ? Array.from(el.children) : [];
            if (children.length === 0) return false;
            const stack = [...children];
            let probed = 0;
            while (stack.length > 0 && probed < 64) {
                const child = stack.pop();
                probed++;
                if (!child || child.nodeType !== 1) continue;
                const layout = getNodeLayoutKind(child);
                if (layout === 'hidden' || layout === 'atomic') continue;
                if (layout === 'block') return true;
                if (layout === 'inline' || layout === 'contents') {
                    const sub = child.children ? Array.from(child.children) : [];
                    for (const s of sub) stack.push(s);
                }
            }
            return false;
        }

        function hasDirectReadableText(el) {
            const nodes = el.childNodes ? Array.from(el.childNodes) : [];
            if (nodes.length === 0) {
                return isValidTranslatableText(el.innerText || el.textContent || '');
            }
            let directText = '';
            for (const child of nodes) {
                if (child.nodeType === 3) {
                    directText += child.nodeValue || '';
                } else if (child.nodeType === 1) {
                    const cTag = (child.tagName || '').toUpperCase();
                    if (!FR_MIXED_CONTAINER_TAGS.has(cTag) && !FR_LEAF_TEXT_TAGS.has(cTag) && !FR_HARD_PRUNE_TAGS.has(cTag)) {
                        directText += ' ' + (child.innerText || child.textContent || '');
                    }
                }
            }
            return isValidTranslatableText(directText);
        }

        // 判定元素是否为有效待翻译块级节点（融合 FluentRead DOM 保护与语义分类）
        function isTranslatableBlock(el) {
            if (!el || el.nodeType !== 1) return false;
            const tag = (el.tagName || '').toUpperCase();
            if (FR_HARD_PRUNE_TAGS.has(tag) || IMMERSIVE_EXCLUDE_TAGS.has(tag)) return false;
            if (FR_PROTECTED_INLINE_TAGS.has(tag)) return false;
            if (el.isContentEditable) return false;
            if (isNotranslateGuardTriggered(el)) return false;
            if (safeClosest(el, FR_FOREIGN_TRANSLATION_SELECTOR)) return false;
            if (safeClosest(el, '[data-lexipro-site-id]') || (typeof el.querySelector === 'function' && el.querySelector('[data-lexipro-site-id]'))) {
                return false;
            }
            if (!isElementVisibleSafe(el)) return false;
            if (isFluentIconOrMathElement(el)) return false;
            if (isFluentStructuralExcluded(el)) return false;

            const rawText = (el.innerText || el.textContent || '').trim();
            if (isFluentInteractiveControl(el, rawText)) return false;

            if (FR_LEAF_TEXT_TAGS.has(tag)) {
                return true;
            }
            if (IMMERSIVE_BLOCK_TAGS.has(tag) || tag === 'DIV' || (typeof el.getAttribute === 'function' && (el.getAttribute('role') === 'article' || el.getAttribute('role') === 'paragraph'))) {
                if (!hasReadableBlockChild(el) && rawText.length >= 16 && hasDirectReadableText(el)) {
                    return true;
                }
            }
            return false;
        }

        // FluentRead 有效文本校验与标识符排除（排除 URL、纯数字、哈希、版本号、@提及、中文主文）
        function isValidTranslatableText(text) {
            if (!text) return false;
            const trimmed = text.trim();
            if (trimmed.length < 3) return false;
            if (/^https?:\/\/\S+$/i.test(trimmed)) return false;
            if (/^@[a-zA-Z0-9_.-]+$/.test(trimmed)) return false;
            if (/^#[a-zA-Z0-9_-]+$/.test(trimmed) || /^#\d+$/.test(trimmed)) return false;
            if (/^[0-9a-f]{7,40}$/i.test(trimmed)) return false;
            if (/^v?\d+(?:\.\d+){1,3}(?:-[\w.-]+)?$/i.test(trimmed)) return false;
            if (/^[\w./-]+\.(?:js|ts|tsx|jsx|css|scss|html|json|md|py|go|rs|java|c|cpp|yml|yaml|lock)$/i.test(trimmed)) return false;
            if (/^[\d\s.,;:'"\/\\()\[\]{}#@!%&*+=_-]+$/.test(trimmed)) return false;
            if (!/[a-zA-Z]{2,}/.test(trimmed)) return false;
            const chineseChars = trimmed.match(/[\u4e00-\u9fa5]/g) || [];
            if (chineseChars.length > trimmed.length * 0.6) return false;
            return true;
        }

        // FluentRead 混合节点内联运行拆分（支持只读收集虚拟片段，避免翻译前提前改写 DOM 挤压页面排版）
        function getDirectInlineRuns(el) {
            const materialize = Boolean(arguments[1]?.materialize);
            if (!el || el.nodeType !== 1 || !el.childNodes || !hasReadableBlockChild(el)) return [];
            const tag = (el.tagName || '').toUpperCase();
            if (!FR_MIXED_CONTAINER_TAGS.has(tag) && tag !== 'LI') return [];
            if (el.dataset?.lexiproSiteId || safeClosest(el, '[data-lexipro-site-id]') || safeClosest(el, FR_FOREIGN_TRANSLATION_SELECTOR)) return [];
            if (isNotranslateGuardTriggered(el) || isFluentStructuralExcluded(el)) return [];

            const nodes = Array.from(el.childNodes);
            const runs = [];
            let currentNodes = [];
            let currentText = '';

            const flush = () => {
                if (currentNodes.length > 0 && currentText.trim().length >= 12 && isValidTranslatableText(currentText)) {
                    const alreadyWrapped = currentNodes.length === 1 && currentNodes[0].nodeType === 1 &&
                        typeof currentNodes[0].getAttribute === 'function' &&
                        currentNodes[0].getAttribute('data-fr-translation-segment') === 'true';
                    if (alreadyWrapped) {
                        runs.push(currentNodes[0]);
                    } else if (!materialize) {
                        runs.push({
                            __isVirtualInlineRun: true,
                            hostEl: el,
                            nodes: currentNodes.slice(),
                            text: currentText.trim()
                        });
                    } else if (typeof document.createElement === 'function' && typeof el.insertBefore === 'function') {
                        const seg = document.createElement('span');
                        seg.className = 'fluent-read-source-line';
                        seg.setAttribute('data-fr-translation-segment', 'true');
                        el.insertBefore(seg, currentNodes[0]);
                        currentNodes.forEach(n => seg.appendChild(n));
                        runs.push(seg);
                    }
                }
                currentNodes = [];
                currentText = '';
            };

            for (const child of nodes) {
                if (child.nodeType === 3) {
                    currentNodes.push(child);
                    currentText += child.nodeValue || '';
                } else if (child.nodeType === 1) {
                    const cTag = (child.tagName || '').toUpperCase();
                    if (cTag === 'BR' || FR_MIXED_CONTAINER_TAGS.has(cTag) || FR_LEAF_TEXT_TAGS.has(cTag) ||
                        safeMatches(child, FR_FOREIGN_TRANSLATION_SELECTOR) ||
                        (typeof child.getAttribute === 'function' && child.getAttribute('data-lexipro-site-id'))) {
                        flush();
                    } else {
                        currentNodes.push(child);
                        currentText += ' ' + (child.innerText || child.textContent || '');
                    }
                }
            }
            flush();
            return runs;
        }

        function ensureItemMaterialized(item) {
            if (!item) return null;
            if (item.element && item.element.isConnected !== false) return item.element;
            const run = item._virtualRun;
            if (!run || !run.hostEl || run.hostEl.isConnected === false || typeof document.createElement !== 'function') {
                return item.element || null;
            }
            const activeNodes = (run.nodes || []).filter(n => n && n.parentNode === run.hostEl);
            if (activeNodes.length === 0) return null;
            const seg = document.createElement('span');
            seg.className = 'fluent-read-source-line';
            seg.setAttribute('data-fr-translation-segment', 'true');
            run.hostEl.insertBefore(seg, activeNodes[0]);
            activeNodes.forEach(n => seg.appendChild(n));
            seg.dataset.lexiproSiteId = item.id;
            item.element = seg;
            item.syntheticSegment = true;
            item._virtualRun = null;
            return seg;
        }

        function unwrapSyntheticSegment(item) {
            if (!item || !item.syntheticSegment || !item.element) return;
            const seg = item.element;
            const parent = seg.parentNode;
            if (!parent) return;
            const children = Array.from(seg.childNodes);
            children.forEach(ch => {
                if (ch.nodeType === 1 && (ch.classList?.contains('fluent-read-bilingual-content') || ch.classList?.contains('fluent-read-loading') || ch.classList?.contains('fluent-read-retry-wrapper'))) {
                    return;
                }
                parent.insertBefore(ch, seg);
            });
            item._virtualRun = {
                __isVirtualInlineRun: true,
                hostEl: parent,
                nodes: children.filter(ch => ch.nodeType !== 1 || (!ch.classList?.contains('fluent-read-bilingual-content') && !ch.classList?.contains('fluent-read-loading') && !ch.classList?.contains('fluent-read-retry-wrapper'))),
                text: item.originalText
            };
            if (seg.parentNode) seg.remove();
            item.element = null;
            item.syntheticSegment = false;
            item.injectedNode = null;
            item.transContainer = null;
            item.origWrapper = null;
        }

        // FluentRead 内联代码与公式占位保护（防止 LLM 篡改 code/kbd/MathJax 内容，同时剥离不可见辅助文本）
        function protectInlineCodeAndFormulas(el) {
            if (!el || !el.childNodes || typeof el.childNodes.length !== 'number') {
                return { text: (el?.innerText || el?.textContent || '').trim(), tokens: [] };
            }
            const tokens = [];
            function walk(node) {
                if (!node) return '';
                if (node.nodeType === 3) return node.nodeValue || '';
                if (node.nodeType !== 1) return '';
                const tag = (node.tagName || '').toUpperCase();
                if (tag === 'BR') return '\n';
                if (safeMatches(node, FR_FOREIGN_TRANSLATION_SELECTOR)) return '';
                if (isInlineElementHiddenSafe(node)) return '';
                if (FR_PROTECTED_INLINE_TAGS.has(tag) || safeMatches(node, FR_MATH_SELECTOR)) {
                    const val = (node.innerText || node.textContent || '').trim();
                    if (!val) return '';
                    const tokenKey = `{{FR_P${tokens.length}}}`;
                    tokens.push({ key: tokenKey, text: val, tagName: tag });
                    return tokenKey;
                }
                let buf = '';
                const children = Array.from(node.childNodes || []);
                for (const ch of children) buf += walk(ch);
                return buf;
            }
            const raw = walk(el).replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').trim();
            const text = raw || (el.innerText || el.textContent || '').trim();
            return { text, tokens };
        }

        function renderProtectedTextInto(container, translatedText, tokens = []) {
            if (!container) return;
            const source = String(translatedText || '');
            if (!tokens || tokens.length === 0 || typeof document.createTextNode !== 'function') {
                container.innerText = source;
                return;
            }
            const tokenMap = new Map(tokens.map(t => [t.key, t]));
            const parts = source.split(/(\{\{FR_P\d+\}\})/g);
            parts.forEach(part => {
                if (!part) return;
                const tok = tokenMap.get(part);
                if (tok) {
                    const span = document.createElement('span');
                    span.className = 'fr-preserved-inline-token';
                    span.innerText = tok.text;
                    container.appendChild(span);
                } else {
                    const lines = part.split('\n');
                    lines.forEach((line, idx) => {
                        if (line) container.appendChild(document.createTextNode(line));
                        if (idx < lines.length - 1) container.appendChild(document.createElement('br'));
                    });
                }
            });
        }

        // FluentRead 后序 Light DOM + Open Shadow DOM 遍历器
        function walkFluentDiscovery(root, visitor, visited = new Set()) {
            if (!root || visited.has(root)) return;
            visited.add(root);

            const children = root.children ? Array.from(root.children) : [];
            for (const child of children) {
                const tag = (child.tagName || '').toUpperCase();
                if (FR_HARD_PRUNE_TAGS.has(tag)) continue;
                if (safeMatches(child, FR_FOREIGN_TRANSLATION_SELECTOR)) continue;
                if (child.shadowRoot) {
                    walkFluentDiscovery(child.shadowRoot, visitor, visited);
                }
                walkFluentDiscovery(child, visitor, visited);
            }
            if (root.nodeType === 1) {
                visitor(root);
            }
        }

        function collectSiteElements(roots = null) {
            const newlyCollected = [];

            if (!roots) {
                if (siteConfig.isReddit) {
                    document.querySelectorAll('shreddit-post [slot="title"], shreddit-post a[slot="title"], h1[slot="title"], [data-testid="post-title"], div[data-testid="post-container"] h1, p.title a.title').forEach(el => {
                        addSiteItem(el, 'title', newlyCollected);
                    });
                    document.querySelectorAll('shreddit-post [slot="text-body"] div[id*="-post-rtjson-content"], shreddit-post [slot="text-body"] > div, shreddit-post [slot="text-body"] p, [data-testid="post-body"], div[data-click-id="text"], div.expando div.usertext-body').forEach(el => {
                        addSiteItem(el, 'body', newlyCollected);
                    });
                    document.querySelectorAll('shreddit-post [slot="text-body"]').forEach(el => {
                        addSiteItem(el, 'body', newlyCollected);
                    });
                    document.querySelectorAll('shreddit-comment [slot="comment"], shreddit-comment div[id*="-comment-rtjson-content"], div[data-testid="comment"], div.Comment, div.comment div.usertext-body').forEach(el => {
                        addSiteItem(el, 'comment', newlyCollected);
                    });
                    document.querySelectorAll('shreddit-comment p').forEach(el => {
                        if (safeClosest(el, '[slot="comment"]') || safeClosest(el, 'div[id*="-comment-rtjson-content"]')) return;
                        addSiteItem(el, 'comment', newlyCollected);
                    });
                } else if (siteConfig.isReuters) {
                    document.querySelectorAll('h1[data-testid="Heading"], main header h1, article header h1, [data-testid="ArticleHeader"] h1, h1.article-header__title, article h1').forEach(el => {
                        if (!isFluentStructuralExcluded(el) && isElementVisibleSafe(el)) addSiteItem(el, 'title', newlyCollected);
                    });
                    document.querySelectorAll('p[data-testid*="paragraph-0"], p[data-testid="Paragraph"], main header p, article header p, [data-testid="MediaStoryCard"] [data-testid="Heading"], [data-testid="FeedCard"] [data-testid="Heading"], [data-testid="StoryCard"] [data-testid="Heading"]').forEach(el => {
                        if (!isFluentStructuralExcluded(el) && isElementVisibleSafe(el)) addSiteItem(el, 'lead', newlyCollected);
                    });
                    document.querySelectorAll('article div[data-testid*="paragraph-"], article p[data-testid*="paragraph-"], div[class*="article-body__content"] p, div[data-testid="article-body"] p').forEach(el => {
                        const text = (el.innerText || '').trim();
                        if (text.startsWith('Reporting by') || text.startsWith('Editing by') || text.includes('Our Standards:')) return;
                        addSiteItem(el, 'paragraph', newlyCollected);
                    });
                }
            }

            // FluentRead 通用块与混合内联运行提取
            const scanRoots = roots && roots.length > 0 ? roots : (document.body ? [document.body] : []);
            const visitedNodes = new Set();
            scanRoots.forEach(root => {
                walkFluentDiscovery(root, (el) => {
                    if (typeof el.getAttribute === 'function' && el.getAttribute('data-fr-translation-segment') === 'true') {
                        return;
                    }
                    const segments = getDirectInlineRuns(el);
                    if (segments.length > 0) {
                        segments.forEach(seg => {
                            if (isValidTranslatableText(seg.innerText || seg.textContent || '')) {
                                addSiteItem(seg, 'general_block', newlyCollected);
                            }
                        });
                    }
                    if (!isTranslatableBlock(el)) return;
                    const text = (el.innerText || el.textContent || '').trim();
                    if (!isValidTranslatableText(text)) return;
                    addSiteItem(el, 'general_block', newlyCollected);
                }, visitedNodes);
            });

            // 兼容回退：保障 querySelectorAll 通用块选择器覆盖（包括简化 DOM 测试环境）
            const generalBlocks = document.querySelectorAll(`
                p, h1, h2, h3, h4, h5, h6,
                blockquote, article p, section p, main p,
                div[role="article"] p, div[role="paragraph"],
                li, dt, dd, figcaption
            `);
            generalBlocks.forEach(el => {
                if (!isTranslatableBlock(el)) return;
                const text = (el.innerText || el.textContent || '').trim();
                if (!isValidTranslatableText(text)) return;
                addSiteItem(el, 'general_block', newlyCollected);
            });

            observeItemsInViewport(newlyCollected);
            return newlyCollected;
        }

        function ensureIntersectionObserver() {
            if (frIntersectionObserver || typeof IntersectionObserver !== 'function') return frIntersectionObserver;
            try {
                frIntersectionObserver = new IntersectionObserver((entries) => {
                    const vh = typeof window !== 'undefined' && typeof window.innerHeight === 'number' ? window.innerHeight : 800;
                    entries.forEach(entry => {
                        const id = entry.target?.dataset?.lexiproSiteId;
                        if (!id) return;
                        if (entry.isIntersecting) {
                            frNearIds.add(id);
                            const r = entry.boundingClientRect;
                            if (r && r.bottom >= 0 && r.top <= vh) {
                                frVisibleIds.add(id);
                            } else {
                                frVisibleIds.delete(id);
                            }
                        } else {
                            frNearIds.delete(id);
                            frVisibleIds.delete(id);
                        }
                    });
                }, { rootMargin: `${FR_PREFETCH_MARGIN_PX}px 0px` });
            } catch (e) {
                frIntersectionObserver = null;
            }
            return frIntersectionObserver;
        }

        function observeItemsInViewport(items) {
            if (!items || items.length === 0) return;
            const obs = ensureIntersectionObserver();
            if (!obs) return;
            items.forEach(it => {
                if (it && it.element) {
                    try { obs.observe(it.element); } catch (e) {}
                }
            });
        }

        function addSiteItem(element, type, collectorArray) {
            if (!element) return;
            if (element.__isVirtualInlineRun) {
                const host = element.hostEl;
                if (!host || !element.nodes || element.nodes.length === 0) return;
                if (safeClosest(host, FR_FOREIGN_TRANSLATION_SELECTOR)) return;
                const syntheticId = 'lpsite_' + (++siteItemCounter) + '_' + Date.now();
                const virtText = (element.text || '').trim();
                if (!virtText || virtText.length < 2 || /^https?:\/\/\S+$/i.test(virtText)) return;
                const virtItem = {
                    id: syntheticId,
                    type,
                    element: null,
                    _virtualRun: element,
                    syntheticSegment: false,
                    origWrapper: null,
                    transContainer: null,
                    originalText: virtText,
                    cacheKey: virtText.replace(/\s+/g, ' ').trim(),
                    protectedTokens: [],
                    translatedText: null,
                    injectedNode: null,
                    retryWrapper: null,
                    lastError: '',
                    enqueuedAt: Date.now(),
                    _loadingTimer: null,
                    _loadingEl: null,
                    _savedClampStyles: null,
                    isShowingOriginal: false,
                    status: 'pending'
                };
                siteItemsMap.set(syntheticId, virtItem);
                collectorArray.push(virtItem);
                return;
            }
            if (!element.dataset || element.dataset.lexiproSiteId) return;
            if (safeClosest(element, FR_FOREIGN_TRANSLATION_SELECTOR)) return;

            // 核心防御：防止父子节点重复收集、互踩覆盖
            if (element.closest('[data-lexipro-site-id]')) return;
            if (typeof element.querySelector === 'function' && element.querySelector('[data-lexipro-site-id]')) return;

            const protectedPayload = protectInlineCodeAndFormulas(element);
            const text = (protectedPayload.text || '').trim();
            if (!text || text.length < 2) return;
            if (/^https?:\/\/\S+$/i.test(text)) return;

            const id = 'lpsite_' + (++siteItemCounter) + '_' + Date.now();
            element.dataset.lexiproSiteId = id;

            const item = {
                id,
                type,
                element,
                _virtualRun: null,
                syntheticSegment: false,
                origWrapper: null,
                transContainer: null,
                originalText: text,
                cacheKey: text.replace(/\s+/g, ' ').trim(),
                protectedTokens: protectedPayload.tokens,
                translatedText: null,
                injectedNode: null,
                retryWrapper: null,
                lastError: '',
                enqueuedAt: Date.now(),
                _loadingTimer: null,
                _loadingEl: null,
                _savedClampStyles: null,
                isShowingOriginal: false,
                status: 'pending' // pending | translating | done | failed
            };

            siteItemsMap.set(id, item);
            collectorArray.push(item);
        }

        // FluentRead 三级视口优先评分算法（visible=0 > near(<=600px,含滚动方向加权)=1 > background=2，支持防饥饿提升）
        function scoreFullPageCandidatePriority(item, now = Date.now()) {
            const vh = typeof window !== 'undefined' && typeof window.innerHeight === 'number' ? window.innerHeight : 800;
            const sy = typeof window !== 'undefined' && typeof window.scrollY === 'number' ? window.scrollY : 0;
            let rectTop = 0;
            let rectBottom = 0;
            let hasRect = false;
            const anchorEl = item?.element || item?._virtualRun?.hostEl;
            if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
                const r = anchorEl.getBoundingClientRect();
                rectTop = r.top || 0;
                rectBottom = r.bottom !== undefined ? r.bottom : rectTop;
                hasRect = true;
            }

            const isVisible = frVisibleIds.has(item.id) || (hasRect && rectBottom >= 0 && rectTop <= vh);
            const isNear = !isVisible && (frNearIds.has(item.id) || (hasRect && rectBottom >= -FR_PREFETCH_MARGIN_PX && rectTop <= vh + FR_PREFETCH_MARGIN_PX));

            let band = isVisible ? 0 : (isNear ? 1 : 2);
            const waitedMs = now - (item.enqueuedAt || now);
            const isStarved = band === 2 && (waitedMs >= FR_BACKGROUND_MAX_WAIT_MS || frForegroundDispatchedSinceBg >= FR_FOREGROUND_DISPATCH_QUOTA);
            if (isStarved) {
                band = 1;
            }

            let directionPenalty = 0;
            if (band === 1 && hasRect) {
                if (frScrollDirection === 'forward' && rectBottom < 0) directionPenalty = 1;
                else if (frScrollDirection === 'backward' && rectTop > vh) directionPenalty = 1;
            }

            const typeRank = item.type === 'title' ? 0 : (item.type === 'body' ? 1 : 2);
            const absTop = rectTop + sy;
            return { band, directionPenalty, typeRank, absTop, enqueuedAt: item.enqueuedAt || 0 };
        }

        // 视口与语义排序：结合 FluentRead 三级优先级、滚动预取方向、标题正文优先与防饥饿公平调度
        function sortPendingItemsByVisualOrder(items) {
            const now = Date.now();
            return items.slice().sort((a, b) => {
                const sa = scoreFullPageCandidatePriority(a, now);
                const sb = scoreFullPageCandidatePriority(b, now);
                if (sa.band !== sb.band) return sa.band - sb.band;
                if (sa.directionPenalty !== sb.directionPenalty) return sa.directionPenalty - sb.directionPenalty;
                if (sa.typeRank !== sb.typeRank) return sa.typeRank - sb.typeRank;
                if (sa.absTop !== sb.absTop) return sa.absTop - sb.absTop;
                return sa.enqueuedAt - sb.enqueuedAt;
            });
        }

        function createBatches(items, maxPerBatch = 6) {
            const batches = [];
            let curBatch = [];
            let curLen = 0;
            for (const it of items) {
                if (it.originalText.length > 350 || it.type === 'body') {
                    if (curBatch.length > 0) {
                        batches.push(curBatch);
                        curBatch = [];
                        curLen = 0;
                    }
                    batches.push([it]);
                } else {
                    curBatch.push(it);
                    curLen += it.originalText.length;
                    if (curBatch.length >= maxPerBatch || curLen > 800) {
                        batches.push(curBatch);
                        curBatch = [];
                        curLen = 0;
                    }
                }
            }
            if (curBatch.length > 0) {
                batches.push(curBatch);
            }
            return batches;
        }

        function takeNextPriorityBatch(pool, maxPerBatch = 6) {
            if (!pool || pool.length === 0) return null;
            const now = Date.now();
            pool.sort((a, b) => {
                const sa = scoreFullPageCandidatePriority(a, now);
                const sb = scoreFullPageCandidatePriority(b, now);
                if (sa.band !== sb.band) return sa.band - sb.band;
                if (sa.directionPenalty !== sb.directionPenalty) return sa.directionPenalty - sb.directionPenalty;
                if (sa.typeRank !== sb.typeRank) return sa.typeRank - sb.typeRank;
                if (sa.absTop !== sb.absTop) return sa.absTop - sb.absTop;
                return sa.enqueuedAt - sb.enqueuedAt;
            });

            const first = pool.shift();
            const firstBand = scoreFullPageCandidatePriority(first, now).band;
            if (firstBand >= 2) {
                frForegroundDispatchedSinceBg = 0;
            } else {
                frForegroundDispatchedSinceBg++;
            }

            if (first.originalText.length > 350 || first.type === 'body') {
                return [first];
            }
            const batch = [first];
            let curLen = first.originalText.length;
            while (pool.length > 0 && batch.length < maxPerBatch) {
                const next = pool[0];
                if (next.originalText.length > 350 || next.type === 'body') break;
                if (curLen + next.originalText.length > 800) break;
                pool.shift();
                batch.push(next);
                curLen += next.originalText.length;
            }
            return batch;
        }

        // FluentRead 180ms 延迟加载指示器（避免缓存命中或极速响应闪烁）
        function showDeferredLoadingIndicator(item) {
            hideLoadingIndicator(item);
            const targetEl = ensureItemMaterialized(item);
            if (!item || !targetEl || typeof document.createElement !== 'function') return;
            item._loadingTimer = setTimeout(() => {
                if (!item || item.status !== 'translating' || targetEl.isConnected === false) return;
                if (!item._loadingEl) {
                    const loader = document.createElement('span');
                    loader.className = 'fluent-read-loading';
                    loader.setAttribute('data-fr-translation-owned', 'true');
                    loader.setAttribute('aria-hidden', 'true');
                    loader.appendChild(document.createElement('i'));
                    loader.appendChild(document.createElement('i'));
                    loader.appendChild(document.createElement('i'));
                    targetEl.appendChild(loader);
                    item._loadingEl = loader;
                }
            }, 180);
        }

        function hideLoadingIndicator(item) {
            if (!item) return;
            if (item._loadingTimer) {
                clearTimeout(item._loadingTimer);
                item._loadingTimer = null;
            }
            if (item._loadingEl) {
                try {
                    if (item._loadingEl.parentNode) item._loadingEl.remove();
                } catch (e) {}
                item._loadingEl = null;
            }
        }

        // FluentRead 排版防挤压保护：
        // 1) bilingualFlowLayout：检查元素及其祖先是否处于 shrink-to-fit / inline-block / 浮动上下文，仅对自有译文容器启用 contain: inline-size（不改变宿主宽高）；
        // 2) truncation/height：仅在译文激活时临时解除元素及直属卡片标题容器的 line-clamp/截断限制，还原原文时完整复原。
        const FR_INTRINSIC_DISPLAYS = new Set(['inline-block', 'inline-flex', 'inline-grid', 'inline-table']);
        const FR_FLOAT_VALUES = new Set(['left', 'right', 'inline-start', 'inline-end']);

        function applyBilingualFlowContainment(hostEl, contentEl) {
            if (!hostEl || !contentEl || typeof contentEl.setAttribute !== 'function') return;
            let intrinsic = false;
            let cur = hostEl;
            let depth = 0;
            const seen = new Set();
            while (cur && cur.nodeType === 1 && depth < 32 && !seen.has(cur)) {
                seen.add(cur);
                const cs = getComputedStyleSafe(cur);
                if (cs) {
                    const disp = String(cs.display || '').toLowerCase();
                    const flt = String(cs.cssFloat || '').toLowerCase();
                    if (FR_INTRINSIC_DISPLAYS.has(disp) || FR_FLOAT_VALUES.has(flt)) {
                        intrinsic = true;
                        break;
                    }
                    if (disp === 'table-cell') {
                        const tbl = safeClosest(cur, 'table');
                        const tblCs = tbl ? getComputedStyleSafe(tbl) : null;
                        if (!tblCs || String(tblCs.tableLayout || '').toLowerCase() !== 'fixed') {
                            intrinsic = true;
                            break;
                        }
                    }
                }
                cur = cur.parentElement;
                depth++;
            }
            if (intrinsic) {
                contentEl.setAttribute('data-fr-flow-contained', 'true');
            } else if (typeof contentEl.removeAttribute === 'function') {
                contentEl.removeAttribute('data-fr-flow-contained');
            }
        }

        function applyLayoutProtections(item) {
            const el = item?.element;
            if (!el || !el.style) return;
            if (item._savedClampList && item._savedClampList.length > 0) return;

            const savedList = [];
            let cur = el;
            for (let level = 0; level < 3 && cur && cur.nodeType === 1 && cur.style; level++) {
                const tag = (cur.tagName || '').toUpperCase();
                if (tag === 'BODY' || tag === 'HTML') break;
                const cs = getComputedStyleSafe(cur);
                if (!cs) break;
                const clamp = cs.webkitLineClamp || cs.lineClamp;
                const overflowVal = String(cs.overflowY || cs.overflow || '').toLowerCase();
                const isScrollable = overflowVal === 'auto' || overflowVal === 'scroll';
                const hasClamp = clamp && clamp !== 'none' && clamp !== 'unset';
                const hasClipMaxH = (overflowVal === 'hidden' || overflowVal === 'clip') &&
                    cs.maxHeight && cs.maxHeight !== 'none' && cs.maxHeight !== 'unset';
                const hasOverflowFixedH = level === 0 && !isScrollable &&
                    (overflowVal === 'hidden' || overflowVal === 'clip') &&
                    typeof cur.scrollHeight === 'number' && typeof cur.clientHeight === 'number' &&
                    cur.scrollHeight > cur.clientHeight + 1;
                if (hasClamp || hasClipMaxH || hasOverflowFixedH) {
                    savedList.push({
                        node: cur,
                        webkitLineClamp: cur.style.webkitLineClamp || '',
                        lineClamp: cur.style.lineClamp || '',
                        maxHeight: cur.style.maxHeight || '',
                        height: cur.style.height || '',
                        overflow: cur.style.overflow || ''
                    });
                    if (hasClamp) {
                        cur.style.webkitLineClamp = 'unset';
                        cur.style.lineClamp = 'unset';
                    }
                    if (hasClipMaxH) cur.style.maxHeight = 'unset';
                    if (hasOverflowFixedH) cur.style.height = 'auto';
                    if (hasClamp || hasClipMaxH) cur.style.overflow = 'visible';
                }
                cur = cur.parentElement;
            }
            if (savedList.length > 0) {
                item._savedClampList = savedList;
            }
        }

        function restoreLayoutProtections(item) {
            const el = item?.element;
            if (el && typeof el.removeAttribute === 'function') {
                try {
                    el.removeAttribute('data-fr-flow-contained');
                    el.removeAttribute('data-fr-has-translation');
                } catch (e) {}
            }
            if (Array.isArray(item?._savedClampList)) {
                item._savedClampList.forEach(entry => {
                    if (entry?.node?.style) {
                        entry.node.style.webkitLineClamp = entry.webkitLineClamp;
                        entry.node.style.lineClamp = entry.lineClamp;
                        entry.node.style.maxHeight = entry.maxHeight;
                        entry.node.style.height = entry.height;
                        entry.node.style.overflow = entry.overflow;
                    }
                });
                item._savedClampList = null;
            }
        }

        // FluentRead 单段落失败重试控件（.fluent-read-retry-wrapper）
        function clearItemRetryControl(item) {
            if (!item || !item.retryWrapper) return;
            try {
                if (item.retryWrapper.parentNode) item.retryWrapper.remove();
            } catch (e) {}
            item.retryWrapper = null;
        }

        function attachItemRetryControl(item) {
            const targetEl = ensureItemMaterialized(item);
            if (!item || !targetEl || typeof document.createElement !== 'function') return;
            clearItemRetryControl(item);
            const wrapper = document.createElement('span');
            wrapper.className = 'fluent-read-retry-wrapper';
            wrapper.setAttribute('data-fr-translation-owned', 'true');
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'fluent-read-failure-action';
            btn.title = item.lastError ? `翻译失败: ${item.lastError}` : '点击重试此段落';
            const lbl = document.createElement('span');
            lbl.className = 'fluent-read-action-label';
            lbl.innerText = '↻ 重试';
            btn.appendChild(lbl);
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                retrySingleSiteItem(item);
            });
            wrapper.appendChild(btn);
            targetEl.appendChild(wrapper);
            item.retryWrapper = wrapper;
        }

        async function retrySingleSiteItem(item) {
            if (!item || item.status === 'translating') return;
            const thisGen = siteGeneration;
            clearItemRetryControl(item);
            item.status = 'translating';
            isSiteShowingTranslation = true;
            showDeferredLoadingIndicator(item);
            updateProgressPanel();
            try {
                await processSiteBatch([item], 0, thisGen);
            } finally {
                updateSiteFabState();
                updateProgressPanel();
            }
        }

        function locateFirstFailedSiteItem() {
            const firstFailed = Array.from(siteItemsMap.values()).find(it => it.status === 'failed' || it.status === 'error');
            if (!firstFailed || !firstFailed.element) {
                showSiteToast('当前没有失败条目');
                return;
            }
            if (typeof firstFailed.element.scrollIntoView === 'function') {
                firstFailed.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            if (firstFailed.element.classList) {
                firstFailed.element.classList.remove('fr-locate-highlight');
                void firstFailed.element.offsetWidth;
                firstFailed.element.classList.add('fr-locate-highlight');
                setTimeout(() => firstFailed.element?.classList?.remove('fr-locate-highlight'), 1700);
            }
        }

        function removeProgressPanel() {
            if (frProgressAutoHideTimer) {
                clearTimeout(frProgressAutoHideTimer);
                frProgressAutoHideTimer = null;
            }
            if (frProgressPanel && frProgressPanel.parentNode) {
                frProgressPanel.remove();
            }
            frProgressPanel = null;
        }

        // FluentRead 浮动毛玻璃全文进度面板 (.fr-translation-progress)
        function updateProgressPanel() {
            if (frProgressDismissed) {
                if (frProgressPanel && frProgressPanel.classList) {
                    frProgressPanel.classList.add('fr-hidden');
                }
                return;
            }
            const total = siteItemsMap.size;
            if (total === 0) return;

            let running = 0;
            let completed = 0;
            let failed = 0;
            let pending = 0;
            siteItemsMap.forEach(it => {
                if (it.status === 'translating') running++;
                else if (it.status === 'done') completed++;
                else if (it.status === 'failed' || it.status === 'error') failed++;
                else pending++;
            });
            const remaining = pending + running;

            if (!isSiteTranslating && completed === 0 && failed === 0) return;

            if (!frProgressPanel || !frProgressPanel.isConnected) {
                if (typeof document.createElement !== 'function' || !document.body) return;
                const aside = document.createElement('aside');
                aside.id = 'fr-progress-panel';
                aside.className = 'fr-translation-progress';

                const indicator = document.createElement('span');
                indicator.className = 'fr-progress-indicator';
                indicator.setAttribute('aria-hidden', 'true');
                indicator.appendChild(document.createElement('i'));
                indicator.appendChild(document.createElement('i'));
                indicator.appendChild(document.createElement('i'));

                const copy = document.createElement('span');
                copy.className = 'fr-progress-copy';
                const titleEl = document.createElement('strong');
                titleEl.innerText = '全文翻译';
                const countsRow1 = document.createElement('span');
                countsRow1.className = 'fr-progress-counts';
                const countsRow2 = document.createElement('span');
                countsRow2.className = 'fr-progress-counts';
                const actionsRow = document.createElement('span');
                actionsRow.className = 'fr-progress-actions';

                const btnRetry = document.createElement('button');
                btnRetry.type = 'button';
                btnRetry.className = 'fr-progress-action fr-btn-retry';
                btnRetry.innerText = '重试失败';
                btnRetry.addEventListener('click', (e) => {
                    e.stopPropagation();
                    runSiteTranslation({ retryFailedOnly: true });
                });

                const btnLocate = document.createElement('button');
                btnLocate.type = 'button';
                btnLocate.className = 'fr-progress-action fr-btn-locate';
                btnLocate.innerText = '定位失败';
                btnLocate.addEventListener('click', (e) => {
                    e.stopPropagation();
                    locateFirstFailedSiteItem();
                });

                actionsRow.appendChild(btnRetry);
                actionsRow.appendChild(btnLocate);
                copy.appendChild(titleEl);
                copy.appendChild(countsRow1);
                copy.appendChild(countsRow2);
                copy.appendChild(actionsRow);

                const dismissBtn = document.createElement('button');
                dismissBtn.type = 'button';
                dismissBtn.className = 'fr-progress-dismiss';
                dismissBtn.setAttribute('aria-label', '隐藏进度面板');
                dismissBtn.title = '暂时收起';
                dismissBtn.innerText = '✕';
                dismissBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    frProgressDismissed = true;
                    aside.classList.add('fr-hidden');
                });

                aside.appendChild(indicator);
                aside.appendChild(copy);
                aside.appendChild(dismissBtn);
                document.body.appendChild(aside);
                frProgressPanel = aside;
                frProgressPanel._els = { indicator, titleEl, countsRow1, countsRow2, actionsRow };
            }

            if (fabWrapper && fabWrapper.style) {
                const baseRight = parseInt(fabWrapper.style.right, 10);
                const baseBottom = parseInt(fabWrapper.style.bottom, 10);
                if (!Number.isNaN(baseRight)) frProgressPanel.style.right = baseRight + 'px';
                if (!Number.isNaN(baseBottom)) frProgressPanel.style.bottom = (baseBottom + 68) + 'px';
            }

            const isModernDark = currentUiSkin === 'modern' &&
                typeof document !== 'undefined' &&
                document.documentElement?.getAttribute?.('data-lexipro-theme') === 'dark';
            frProgressPanel.classList.toggle('fr-dark', Boolean(isModernDark));
            frProgressPanel.classList.toggle('fr-failed', failed > 0);
            frProgressPanel.classList.toggle('fr-idle', !isSiteTranslating && remaining === 0);
            frProgressPanel.classList.remove('fr-hidden');

            const els = frProgressPanel._els;
            if (els) {
                els.titleEl.innerText = isSiteTranslating
                    ? '沉浸翻译中...'
                    : (failed > 0 ? `完成 ${completed} · ${failed} 项失败` : `本页翻译完成 (${completed})`);

                els.countsRow1.innerHTML = '';
                const sRun = document.createElement('span');
                sRun.innerHTML = `进行中 <b>${running}</b>`;
                const div1 = document.createElement('span');
                div1.className = 'fr-progress-divider';
                const sRem = document.createElement('span');
                sRem.innerHTML = `待处理 <b>${remaining}</b>`;
                els.countsRow1.appendChild(sRun);
                els.countsRow1.appendChild(div1);
                els.countsRow1.appendChild(sRem);

                if (completed > 0 || failed > 0) {
                    els.countsRow2.style.display = 'flex';
                    els.countsRow2.innerHTML = '';
                    const sDone = document.createElement('span');
                    sDone.innerHTML = `完成 <b>${completed}</b>`;
                    const div2 = document.createElement('span');
                    div2.className = 'fr-progress-divider';
                    const sFail = document.createElement('span');
                    sFail.innerHTML = `失败 <b>${failed}</b>`;
                    els.countsRow2.appendChild(sDone);
                    els.countsRow2.appendChild(div2);
                    els.countsRow2.appendChild(sFail);
                } else {
                    els.countsRow2.style.display = 'none';
                }

                els.actionsRow.style.display = failed > 0 ? 'flex' : 'none';
            }

            if (frProgressAutoHideTimer) {
                clearTimeout(frProgressAutoHideTimer);
                frProgressAutoHideTimer = null;
            }
            if (!isSiteTranslating && remaining === 0 && failed === 0 && completed > 0) {
                frProgressAutoHideTimer = setTimeout(() => {
                    if (frProgressPanel && !isSiteTranslating) {
                        frProgressPanel.classList.add('fr-hidden');
                    }
                }, 4200);
            }
        }

        function unwrapOrigWrapperIfPresent(item) {
            if (!item || !item.origWrapper || !item.element) return;
            const wrapper = item.origWrapper;
            if (wrapper.parentNode === item.element) {
                while (wrapper.firstChild) {
                    item.element.insertBefore(wrapper.firstChild, wrapper);
                }
                wrapper.remove();
            }
            item.origWrapper = null;
        }

        // 检测宿主网页目标节点所在区域的真实背景明暗（避免深色系统在白底网页插黑卡、浅色系统在黑底网页插白卡）
        function detectHostElementTheme(el) {
            try {
                if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return null;
                let cur = el;
                while (cur && cur.nodeType === 1) {
                    const cs = window.getComputedStyle(cur);
                    const bg = cs ? cs.backgroundColor : '';
                    if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
                        const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
                        if (m) {
                            const alpha = m[4] !== undefined ? parseFloat(m[4]) : 1;
                            if (alpha > 0.15) {
                                const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
                                const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
                                return lum < 0.45 ? 'dark' : 'light';
                            }
                        }
                    }
                    cur = cur.parentElement;
                }
                // 若全程透明，退回检测正文文字颜色明度（亮字说明在深色底图/画布上）
                if (el && el.nodeType === 1) {
                    const fg = window.getComputedStyle(el)?.color || '';
                    const fm = fg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
                    if (fm) {
                        const fgLum = (0.299 * Number(fm[1]) + 0.587 * Number(fm[2]) + 0.114 * Number(fm[3])) / 255;
                        return fgLum > 0.62 ? 'dark' : 'light';
                    }
                }
            } catch (e) {}
            return null;
        }

        // 核心渲染逻辑：应用 3 种翻译样式（保留原 DOM 树，应用 FluentRead 排版防挤压与内联公式代码还原）
        function applyItemStyle(item) {
            if (!item) return;
            hideLoadingIndicator(item);

            if (item.injectedNode && item.injectedNode.parentNode) {
                item.injectedNode.remove();
                item.injectedNode = null;
            }

            if (!item.translatedText) {
                restoreLayoutProtections(item);
                unwrapOrigWrapperIfPresent(item);
                if (item.syntheticSegment) unwrapSyntheticSegment(item);
                return;
            }

            const targetEl = ensureItemMaterialized(item);
            if (!targetEl) return;
            clearItemRetryControl(item);

            let transContainer = item.transContainer;
            if (!transContainer || !transContainer.isConnected) {
                transContainer = typeof targetEl.querySelector === 'function'
                    ? targetEl.querySelector(':scope > .lexipro-trans-container')
                    : null;
                item.transContainer = transContainer;
            }

            if (!isSiteShowingTranslation) {
                item.isShowingOriginal = false;
                if (item.origWrapper) item.origWrapper.style.display = '';
                if (transContainer) transContainer.style.display = 'none';
                restoreLayoutProtections(item);
                unwrapOrigWrapperIfPresent(item);
                if (item.syntheticSegment) unwrapSyntheticSegment(item);
                return;
            }

            if (item.isShowingOriginal) {
                restoreLayoutProtections(item);
            } else {
                if (typeof targetEl.setAttribute === 'function') {
                    targetEl.setAttribute('data-fr-has-translation', 'true');
                }
                applyLayoutProtections(item);
            }

            if (siteTranslationStyle === 'replace') {
                // 仅替换模式将原节点包裹在 .lexipro-orig-wrapper 中以便整体切换显隐
                let origWrapper = item.origWrapper;
                if (!origWrapper || !origWrapper.isConnected) {
                    origWrapper = typeof targetEl.querySelector === 'function'
                        ? targetEl.querySelector(':scope > .lexipro-orig-wrapper')
                        : null;
                    if (!origWrapper) {
                        origWrapper = document.createElement('span');
                        origWrapper.className = 'lexipro-orig-wrapper';
                        while (targetEl.firstChild && targetEl.firstChild !== transContainer) {
                            origWrapper.appendChild(targetEl.firstChild);
                        }
                        if (transContainer) {
                            targetEl.insertBefore(origWrapper, transContainer);
                        } else {
                            targetEl.appendChild(origWrapper);
                        }
                    }
                    item.origWrapper = origWrapper;
                }

                if (!transContainer) {
                    transContainer = document.createElement('font');
                    transContainer.className = 'immersive-translate-target-translation fluent-read-bilingual-content lexipro-trans-container';
                    transContainer.setAttribute('data-immersive-translate-translation-element-mark', '_');
                    transContainer.setAttribute('data-fr-translation-owned', 'true');
                    targetEl.appendChild(transContainer);
                    item.transContainer = transContainer;
                }

                transContainer.innerHTML = '';
                const isShowingOrig = item.isShowingOriginal === true;

                origWrapper.style.display = isShowingOrig ? '' : 'none';
                transContainer.style.display = isShowingOrig ? 'inline-flex' : 'inline';

                if (!isShowingOrig) {
                    const textSpan = document.createElement('span');
                    textSpan.className = 'lexipro-immersive-text';
                    textSpan.style.fontFamily = 'inherit';
                    textSpan.style.fontSize = 'inherit';
                    textSpan.style.lineHeight = 'inherit';
                    textSpan.style.color = 'inherit';
                    textSpan.style.fontWeight = 'inherit';

                    if (item.type === 'body' || item.translatedText.includes('\n')) {
                        const paras = item.translatedText.split(/\n\s*\n/).filter(p => p.trim());
                        if (paras.length > 1) {
                            paras.forEach(p => {
                                const pEl = document.createElement('p');
                                pEl.style.margin = '0 0 10px 0';
                                pEl.style.lineHeight = '1.7';
                                renderProtectedTextInto(pEl, p.trim(), item.protectedTokens);
                                textSpan.appendChild(pEl);
                            });
                        } else {
                            textSpan.style.whiteSpace = 'pre-line';
                            renderProtectedTextInto(textSpan, item.translatedText, item.protectedTokens);
                        }
                    } else {
                        renderProtectedTextInto(textSpan, item.translatedText, item.protectedTokens);
                    }
                    transContainer.appendChild(textSpan);
                }

                // 微型切换原文/中文胶囊按钮
                const toggleBtn = document.createElement('span');
                toggleBtn.className = 'lexipro-orig-toggle-btn' + (isShowingOrig ? ' showing-orig' : '');
                const detectedToggleTheme = detectHostElementTheme(targetEl);
                if (detectedToggleTheme && typeof toggleBtn.setAttribute === 'function') {
                    toggleBtn.setAttribute('data-host-theme', detectedToggleTheme);
                }
                toggleBtn.setAttribute('role', 'button');
                toggleBtn.setAttribute('tabindex', '0');
                toggleBtn.setAttribute('title', isShowingOrig ? '点击返回中文译文' : '点击查看英文原文');
                toggleBtn.innerHTML = isShowingOrig
                    ? '<span class="lexipro-orig-toggle-icon">⇄</span> 中文'
                    : '<span class="lexipro-orig-toggle-icon">⇄</span> 原文';

                toggleBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    item.isShowingOriginal = !item.isShowingOriginal;
                    applyItemStyle(item);
                });

                transContainer.appendChild(toggleBtn);
                applyBilingualFlowContainment(targetEl, transContainer);
            } else if (siteTranslationStyle === 'underline') {
                unwrapOrigWrapperIfPresent(item);
                if (transContainer) transContainer.style.display = 'none';

                const under = document.createElement('div');
                under.className = 'immersive-translate-target-translation fluent-read-bilingual-content lexipro-trans-underline';
                under.setAttribute('data-immersive-translate-translation-element-mark', '_');
                under.setAttribute('data-fr-translation-owned', 'true');
                under.style.color = 'inherit';
                under.style.fontWeight = 'inherit';
                under.style.fontSize = 'inherit';
                under.style.lineHeight = 'inherit';
                under.style.fontFamily = 'inherit';
                under.style.opacity = '1';
                renderProtectedTextInto(under, item.translatedText, item.protectedTokens);
                targetEl.appendChild(under);
                applyBilingualFlowContainment(targetEl, under);
                item.injectedNode = under;
            } else if (siteTranslationStyle === 'card') {
                unwrapOrigWrapperIfPresent(item);
                if (transContainer) transContainer.style.display = 'none';

                const card = document.createElement('div');
                card.className = 'immersive-translate-target-translation fluent-read-bilingual-content lexipro-trans-card';
                const detectedCardTheme = detectHostElementTheme(targetEl);
                if (detectedCardTheme && typeof card.setAttribute === 'function') {
                    card.setAttribute('data-host-theme', detectedCardTheme);
                }
                card.setAttribute('data-immersive-translate-translation-element-mark', '_');
                card.setAttribute('data-fr-translation-owned', 'true');
                card.innerHTML = `
                    <div class="lexipro-trans-card-header">
                        <span class="lexipro-trans-card-badge">中文译文</span>
                        <button class="lexipro-trans-card-btn" type="button">复制</button>
                    </div>
                    <div class="lexipro-trans-card-body"></div>
                `;
                const bodyEl = card.querySelector('.lexipro-trans-card-body');
                renderProtectedTextInto(bodyEl, item.translatedText, item.protectedTokens);
                const copyBtn = card.querySelector('.lexipro-trans-card-btn');
                copyBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const plainCopy = restorePlainProtectedText(item.translatedText, item.protectedTokens);
                    navigator.clipboard.writeText(plainCopy);
                    copyBtn.innerText = '已复制';
                    setTimeout(() => { copyBtn.innerText = '复制'; }, 2000);
                });
                targetEl.appendChild(card);
                applyBilingualFlowContainment(targetEl, card);
                item.injectedNode = card;
            }
        }

        function restorePlainProtectedText(translatedText, tokens = []) {
            let out = String(translatedText || '');
            if (Array.isArray(tokens)) {
                tokens.forEach(tok => {
                    if (tok && tok.key) out = out.split(tok.key).join(tok.text);
                });
            }
            return out;
        }

        // 核心翻译调度器（FluentRead 三级视口优先 + 防饥饿调度 + 180ms 延迟 Loading + 会话缓存）
        async function runSiteTranslation({ retryFailedOnly = false } = {}) {
            if (isSiteTranslating) {
                showSiteToast('正在翻译中，请稍候...');
                return;
            }

            collectSiteElements();
            frProgressDismissed = false;

            if (retryFailedOnly) {
                siteItemsMap.forEach(it => {
                    if (it.status === 'failed' || it.status === 'error') {
                        clearItemRetryControl(it);
                        it.lastError = '';
                        it.enqueuedAt = Date.now();
                        it.status = 'pending';
                    }
                });
            }

            const pendingItems = Array.from(siteItemsMap.values()).filter(it => it.status === 'pending');

            if (pendingItems.length === 0) {
                const failedCount = Array.from(siteItemsMap.values()).filter(it => it.status === 'failed' || it.status === 'error').length;
                if (siteItemsMap.size === 0) {
                    showSiteToast('未发现可翻译正文');
                } else if (failedCount > 0) {
                    showSiteToast(`当前有 ${failedCount} 条翻译未完成，可点击重试`);
                } else {
                    showSiteToast('本页全部内容均已翻译完成 ✨');
                }
                isSiteShowingTranslation = true;
                siteItemsMap.forEach(it => { if (it.status === 'done') applyItemStyle(it); });
                updateSiteFabState();
                updateProgressPanel();
                return;
            }

            isSiteTranslating = true;
            isSiteShowingTranslation = true;
            siteTotalCount = siteItemsMap.size;
            siteUntranslatedNewCount = 0;
            frForegroundDispatchedSinceBg = 0;
            updateSiteFabState();
            updateProgressPanel();

            const thisGen = siteGeneration;

            try {
                // 0. 命中本地页内缓存的条目直接瞬间上屏
                const uncachedPending = [];
                pendingItems.forEach(it => {
                    const cached = pageTranslationCache.get(it.cacheKey);
                    if (cached) {
                        it.translatedText = cached;
                        it.status = 'done';
                        applyItemStyle(it);
                    } else {
                        uncachedPending.push(it);
                    }
                });
                siteTranslatedCount = Array.from(siteItemsMap.values()).filter(x => x.status === 'done').length;

                // 1. 结合 FluentRead 视口评分排序待翻译队列
                const sortedItems = sortPendingItemsByVisualOrder(uncachedPending);

                // 2. 提取前 10 条高优可见区条目作为首波并发快车
                const priorityItems = sortedItems.slice(0, 10);
                const remainingPool = sortedItems.slice(10);

                const priorityBatches = createBatches(priorityItems, 5);
                if (priorityBatches.length > 0) {
                    await Promise.all(priorityBatches.map((b, idx) => processSiteBatch(b, idx, thisGen)));
                    if (thisGen !== siteGeneration) return;
                    updateSiteFabState();
                    updateProgressPanel();
                }

                // 3. 动态优先级调度池：每次按最新滚动方向、可视距离与防饥饿配额动态抽取下一批
                if (remainingPool.length > 0) {
                    const concurrency = Math.min(4, Math.max(2, Math.ceil(remainingPool.length / 6)));
                    let seq = 0;
                    const workers = Array.from({ length: concurrency }, async (_, workerId) => {
                        while (remainingPool.length > 0) {
                            if (thisGen !== siteGeneration) break;
                            const batch = takeNextPriorityBatch(remainingPool, 6);
                            if (!batch || batch.length === 0) break;
                            await processSiteBatch(batch, workerId + (++seq), thisGen);
                            if (thisGen !== siteGeneration) break;
                            updateSiteFabState();
                            updateProgressPanel();
                        }
                    });
                    await Promise.all(workers);
                }

                if (thisGen !== siteGeneration) return;

                const finalFailed = Array.from(siteItemsMap.values()).filter(it => it.status === 'failed' || it.status === 'error').length;
                siteTranslatedCount = Array.from(siteItemsMap.values()).filter(it => it.status === 'done').length;

                if (finalFailed > 0) {
                    showSiteToast(`已翻译 ${siteTranslatedCount} 条，${finalFailed} 条暂未完成（可点击重试）`);
                } else {
                    showSiteToast(`🎉 成功翻译 ${siteTranslatedCount} 条内容！`);
                }
            } catch (e) {
                console.error('[Popup Translation] 网页全文翻译出错:', e);
                showSiteToast('⚠️ 翻译中断: ' + (e.message || e));
            } finally {
                if (thisGen === siteGeneration) {
                    isSiteTranslating = false;
                    updateSiteFabState();
                    updateProgressPanel();
                }
            }
        }

        async function processSiteBatch(batch, seedIndex = 0, gen = siteGeneration) {
            if (!batch || batch.length === 0) return;

            const primaryModel = getModelForBatch(seedIndex);
            const fallbackModel = getModelForBatch(seedIndex + 1);
            const placeholderNote = 'Keep any {{FR_P0}}, {{FR_P1}}, ... tokens unchanged in their natural position.';

            if (batch.length === 1) {
                const it = batch[0];
                try {
                    it.status = 'translating';
                    showDeferredLoadingIndicator(it);
                    updateProgressPanel();
                    const prompt = `Translate the following ${siteConfig.name} text into natural Simplified Chinese. ${placeholderNote} Return ONLY the translation without quotes, notes, or markdown blocks.\n\n"${it.originalText}"`;
                    let res;
                    try {
                        res = await requestLLMChatCompletion({
                            messages: [
                                { role: "system", content: "You are a professional translator. Return ONLY the translated Chinese text." },
                                { role: "user", content: prompt }
                            ],
                            temperature: 0.2,
                            timeout: 20000,
                            modelOverride: primaryModel,
                            requestScope: 'page'
                        });
                    } catch (err1) {
                        res = await requestLLMChatCompletion({
                            messages: [
                                { role: "system", content: "You are a professional translator. Return ONLY the translated Chinese text." },
                                { role: "user", content: prompt }
                            ],
                            temperature: 0.2,
                            timeout: 20000,
                            modelOverride: fallbackModel,
                            requestScope: 'page'
                        });
                    }
                    if (gen !== siteGeneration) return;
                    const cleaned = cleanSiteTrans(res);
                    it.translatedText = cleaned;
                    it.status = 'done';
                    if (cleaned) pageTranslationCache.set(it.cacheKey, cleaned);
                    siteTranslatedCount = Array.from(siteItemsMap.values()).filter(x => x.status === 'done').length;
                    applyItemStyle(it);
                } catch (e) {
                    if (gen !== siteGeneration) return;
                    hideLoadingIndicator(it);
                    it.status = 'failed';
                    it.lastError = e?.message || String(e || '请求失败');
                    attachItemRetryControl(it);
                }
                return;
            }

            batch.forEach(it => {
                it.status = 'translating';
                showDeferredLoadingIndicator(it);
            });
            updateProgressPanel();

            try {
                const itemsPayload = batch.map(it => ({ id: it.id, text: it.originalText }));
                const sysPrompt = `Translate these ${siteConfig.name} contents into fluent Simplified Chinese. ${placeholderNote} Return RAW JSON ONLY matching this format:\n{\n  "translations": [\n    { "id": "item_id", "text": "Translated Chinese text" }\n  ]\n}`;
                const userPrompt = JSON.stringify(itemsPayload, null, 2);

                let res;
                try {
                    res = await requestLLMChatCompletion({
                        messages: [
                            { role: "system", content: sysPrompt },
                            { role: "user", content: userPrompt }
                        ],
                        temperature: 0.2,
                        timeout: 30000,
                        modelOverride: primaryModel,
                        requestScope: 'page'
                    });
                } catch (err1) {
                    res = await requestLLMChatCompletion({
                        messages: [
                            { role: "system", content: sysPrompt },
                            { role: "user", content: userPrompt }
                        ],
                        temperature: 0.2,
                        timeout: 30000,
                        modelOverride: fallbackModel,
                        requestScope: 'page'
                    });
                }

                if (gen !== siteGeneration) return;

                let parsed = null;
                try {
                    let cleaned = res.trim();
                    if (cleaned.includes('```json')) cleaned = cleaned.split('```json')[1].split('```')[0].trim();
                    else if (cleaned.includes('```')) cleaned = cleaned.split('```')[1].split('```')[0].trim();
                    parsed = JSON.parse(cleaned);
                } catch (pe) {}

                const map = new Map();
                if (Array.isArray(parsed?.translations)) {
                    parsed.translations.forEach(t => { if (t && t.id && t.text) map.set(t.id, cleanSiteTrans(t.text)); });
                }

                for (const it of batch) {
                    if (gen !== siteGeneration) return;
                    const trans = map.get(it.id);
                    if (trans) {
                        it.translatedText = trans;
                        it.status = 'done';
                        pageTranslationCache.set(it.cacheKey, trans);
                        siteTranslatedCount = Array.from(siteItemsMap.values()).filter(x => x.status === 'done').length;
                        applyItemStyle(it);
                    } else {
                        try {
                            const single = await requestLLMChatCompletion({
                                messages: [
                                    { role: "system", content: `Translate to Simplified Chinese. ${placeholderNote} Return ONLY translated text.` },
                                    { role: "user", content: it.originalText }
                                ],
                                temperature: 0.2,
                                timeout: 18000,
                                modelOverride: fallbackModel,
                                requestScope: 'page'
                            });
                            if (gen !== siteGeneration) return;
                            const cleanedSingle = cleanSiteTrans(single);
                            it.translatedText = cleanedSingle;
                            it.status = 'done';
                            if (cleanedSingle) pageTranslationCache.set(it.cacheKey, cleanedSingle);
                            siteTranslatedCount = Array.from(siteItemsMap.values()).filter(x => x.status === 'done').length;
                            applyItemStyle(it);
                        } catch (se) {
                            if (gen !== siteGeneration) return;
                            hideLoadingIndicator(it);
                            it.status = 'failed';
                            it.lastError = se?.message || String(se || '请求失败');
                            attachItemRetryControl(it);
                        }
                    }
                }
            } catch (err) {
                if (gen !== siteGeneration) return;
                for (const it of batch) {
                    try {
                        const single = await requestLLMChatCompletion({
                            messages: [
                                { role: "system", content: `Translate to Simplified Chinese. ${placeholderNote} Return ONLY translated text.` },
                                { role: "user", content: it.originalText }
                            ],
                            temperature: 0.2,
                            timeout: 18000,
                            modelOverride: fallbackModel,
                            requestScope: 'page'
                        });
                        if (gen !== siteGeneration) return;
                        const cleanedSingle = cleanSiteTrans(single);
                        it.translatedText = cleanedSingle;
                        it.status = 'done';
                        if (cleanedSingle) pageTranslationCache.set(it.cacheKey, cleanedSingle);
                        siteTranslatedCount = Array.from(siteItemsMap.values()).filter(x => x.status === 'done').length;
                        applyItemStyle(it);
                    } catch (se) {
                        if (gen !== siteGeneration) return;
                        hideLoadingIndicator(it);
                        it.status = 'failed';
                        it.lastError = se?.message || String(se || '请求失败');
                        attachItemRetryControl(it);
                    }
                }
            }
        }

        function cleanSiteTrans(str) {
            if (!str) return '';
            let s = str.trim();
            if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
                s = s.slice(1, -1).trim();
            }
            return s;
        }

        // 还原所有内容为原生状态
        function restoreSiteOriginal() {
            isSiteShowingTranslation = false;
            siteItemsMap.forEach(it => {
                hideLoadingIndicator(it);
                clearItemRetryControl(it);
                applyItemStyle(it);
            });
            removeProgressPanel();
            updateSiteFabState();
            showSiteToast('已切换为原生英文内容');
        }

        // 切换显示样式
        function setTranslationStyle(newStyle) {
            siteTranslationStyle = newStyle;
            GM_setValue('lexipro_site_translation_style', newStyle);
            if (isSiteShowingTranslation) {
                siteItemsMap.forEach(it => {
                    if (it.status === 'done') applyItemStyle(it);
                });
            }
            showSiteToast('呈现样式已切换为: ' + (newStyle === 'replace' ? '中文阅读' : newStyle === 'underline' ? '双语对照' : '译文卡片'));
        }

        // 悬浮 UI 构建（圆角沉浸式翻译单按钮设计，移除与扩展 Popup 重复的设置入口）
        let fabWrapper = null;
        function buildSiteFab() {
            if (isCurrentSiteExcluded() || !isCurrentSiteImmersionEnabled()) return;
            if (document.getElementById('lexipro-site-fab-root')) return;

            fabWrapper = document.createElement('div');
            fabWrapper.id = 'lexipro-site-fab-root';
            fabWrapper.className = 'lexipro-site-fab-container';

            const savedPos = GM_getValue('lexipro_site_fab_pos', null);
            let b = 40, r = 32;
            if (savedPos && typeof savedPos.bottom === 'number' && typeof savedPos.right === 'number') {
                b = Math.max(16, Math.min((window.innerHeight || 800) - 80, savedPos.bottom));
                r = Math.max(16, Math.min(Math.max(16, (window.innerWidth || 1280) - 200), savedPos.right));
            }
            fabWrapper.style.bottom = b + 'px';
            fabWrapper.style.right = r + 'px';

            fabWrapper.innerHTML = `
                <div class="lexipro-site-fab-toolbar">
                    <div class="lexipro-site-fab" id="lexipro-site-fab" role="button" tabindex="0" aria-label="沉浸式翻译" title="点击开始沉浸式翻译（可拖拽移动）">
                        <div class="lexipro-site-fab-icon">
                            <span class="lexipro-site-spinner" style="display:none;">⏳</span>
                            <span class="lexipro-site-logo-icon" aria-hidden="true"></span>
                        </div>
                        <div class="lexipro-site-fab-label" id="lexipro-site-fab-label">沉浸式翻译</div>
                    </div>
                    <div class="lexipro-site-badge" id="lexipro-site-badge" style="display:none;" title="点击翻译新增段落">0</div>
                </div>
            `;

            document.body.appendChild(fabWrapper);

            const fab = fabWrapper.querySelector('#lexipro-site-fab');
            const badge = fabWrapper.querySelector('#lexipro-site-badge');

            applyUISkin();

            function triggerFabClickEffect(clickEvent) {
                if (!fab) return;
                fab.classList.remove('lexipro-fab-clicked');
                void fab.offsetWidth;
                fab.classList.add('lexipro-fab-clicked');
                if (fab._clickAnimTimer) clearTimeout(fab._clickAnimTimer);
                fab._clickAnimTimer = setTimeout(() => {
                    fab.classList.remove('lexipro-fab-clicked');
                }, 380);

                const rect = fab.getBoundingClientRect ? fab.getBoundingClientRect() : { width: 180, height: 56, left: 0, top: 0 };
                const width = rect.width || fab.offsetWidth || 180;
                const height = rect.height || fab.offsetHeight || 56;
                const size = Math.max(width, height) * 2.2;
                const hasPointerCoords = clickEvent && typeof clickEvent.clientX === 'number' && typeof clickEvent.clientY === 'number' && (clickEvent.clientX !== 0 || clickEvent.clientY !== 0);
                const offsetX = hasPointerCoords ? (clickEvent.clientX - rect.left) : (width / 2);
                const offsetY = hasPointerCoords ? (clickEvent.clientY - rect.top) : (height / 2);

                const ripple = document.createElement('span');
                ripple.className = 'lexipro-fab-ripple';
                ripple.style.width = size + 'px';
                ripple.style.height = size + 'px';
                ripple.style.left = (offsetX - size / 2) + 'px';
                ripple.style.top = (offsetY - size / 2) + 'px';
                fab.appendChild(ripple);

                const removeRipple = () => {
                    if (ripple.parentNode) ripple.remove();
                };
                ripple.addEventListener('animationend', removeRipple, { once: true });
                setTimeout(removeRipple, 580);
            }

            fab.addEventListener('click', (e) => {
                e.stopPropagation();
                if (typeof fab._consumeSuppressClick === 'function' && fab._consumeSuppressClick()) {
                    return;
                }
                triggerFabClickEffect(e);
                if (!isSiteShowingTranslation && !isSiteTranslating) {
                    runSiteTranslation();
                } else if (isSiteShowingTranslation && !isSiteTranslating) {
                    const hasDone = Array.from(siteItemsMap.values()).some(it => it.status === 'done');
                    const hasFailed = Array.from(siteItemsMap.values()).some(it => it.status === 'failed' || it.status === 'error');
                    if (!hasDone && hasFailed) {
                        runSiteTranslation({ retryFailedOnly: true });
                    } else {
                        const isShowingOrig = Array.from(siteItemsMap.values()).some(it => it.isShowingOriginal);
                        siteItemsMap.forEach(it => {
                            it.isShowingOriginal = !isShowingOrig;
                            applyItemStyle(it);
                        });
                        updateSiteFabState();
                    }
                } else {
                    showSiteToast(`正在翻译中 (${siteTranslatedCount}/${siteTotalCount})，请稍候...`);
                }
            });

            fab.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fab.click();
                }
            });

            if (badge) {
                badge.addEventListener('click', (e) => {
                    e.stopPropagation();
                    triggerFabClickEffect();
                    runSiteTranslation();
                });
            }

            setupFabDrag(fabWrapper, fab);
        }

        function setupFabDrag(container, handle) {
            let dragging = false;
            let suppressNextClick = false;
            let startX = 0, startY = 0;
            let initRight = 0, initBottom = 0;

            handle._consumeSuppressClick = () => {
                if (!suppressNextClick) return false;
                suppressNextClick = false;
                return true;
            };

            handle.addEventListener('mousedown', (e) => {
                if (e.button !== 0) return;
                dragging = false;
                suppressNextClick = false;
                startX = e.clientX;
                startY = e.clientY;

                const rect = container.getBoundingClientRect();
                initRight = (window.innerWidth || 1280) - rect.right;
                initBottom = (window.innerHeight || 800) - rect.bottom;

                function onMove(ev) {
                    const dx = ev.clientX - startX;
                    const dy = ev.clientY - startY;
                    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
                        dragging = true;
                        handle.classList.add('dragging');
                        const fabWidth = handle.offsetWidth || 180;
                        const maxRight = Math.max(12, (window.innerWidth || 1280) - fabWidth - 12);
                        const newR = Math.max(12, Math.min(maxRight, initRight - dx));
                        const newB = Math.max(12, Math.min((window.innerHeight || 800) - 80, initBottom - dy));
                        container.style.right = newR + 'px';
                        container.style.bottom = newB + 'px';
                        if (frProgressPanel && frProgressPanel.style) {
                            frProgressPanel.style.right = newR + 'px';
                            frProgressPanel.style.bottom = (newB + 68) + 'px';
                        }
                    }
                }

                function onUp() {
                    document.removeEventListener('mousemove', onMove);
                    document.removeEventListener('mouseup', onUp);
                    handle.classList.remove('dragging');
                    if (dragging) {
                        suppressNextClick = true;
                        setTimeout(() => { suppressNextClick = false; }, 120);
                        const r = (window.innerWidth || 1280) - container.getBoundingClientRect().right;
                        const b = (window.innerHeight || 800) - container.getBoundingClientRect().bottom;
                        GM_setValue('lexipro_site_fab_pos', { right: Math.round(r), bottom: Math.round(b) });
                    }
                }

                document.addEventListener('mousemove', onMove);
                document.addEventListener('mouseup', onUp);
            });
        }

        function updateSiteFabState() {
            if (!fabWrapper) return;
            const fab = fabWrapper.querySelector('#lexipro-site-fab');
            const label = fabWrapper.querySelector('#lexipro-site-fab-label');
            const badge = fabWrapper.querySelector('#lexipro-site-badge');
            const spin = fabWrapper.querySelector('.lexipro-site-spinner');
            const logo = fabWrapper.querySelector('.lexipro-site-logo-icon');

            const isShowingOrig = Array.from(siteItemsMap.values()).some(it => it.isShowingOriginal);

            if (fab) {
                fab.classList.toggle('is-translating', Boolean(isSiteTranslating));
            }

            if (isSiteTranslating) {
                spin.style.display = 'inline-block';
                logo.style.display = 'none';
                label.innerText = `翻译中 ${siteTranslatedCount}/${siteTotalCount}`;
            } else if (isSiteShowingTranslation) {
                spin.style.display = 'none';
                logo.style.display = 'inline-flex';
                label.innerText = isShowingOrig ? `显示原文 (${siteTranslatedCount})` : `已翻译 (${siteTranslatedCount})`;
            } else {
                spin.style.display = 'none';
                logo.style.display = 'inline-flex';
                label.innerText = '沉浸式翻译';
            }

            if (siteUntranslatedNewCount > 0 && isSiteShowingTranslation) {
                badge.style.display = 'flex';
                badge.innerText = '+' + siteUntranslatedNewCount;
            } else {
                badge.style.display = 'none';
            }
        }

        function showSiteToast(msg) {
            let toast = document.getElementById('lexipro-site-toast');
            if (!toast) {
                toast = document.createElement('div');
                toast.id = 'lexipro-site-toast';
                toast.className = 'lexipro-site-toast';
                document.body.appendChild(toast);
            }
            toast.innerText = msg;
            toast.classList.add('show');
            setTimeout(() => { toast.classList.remove('show'); }, 3000);
        }

        // FluentRead SPA 增量扫描合并器（>= 32 脏根合并全量扫，防止 DOM 风暴阻塞主线程）
        let observerTimer = null;
        const frDirtyRoots = new Set();
        const siteObserver = new MutationObserver((mutations) => {
            if (Array.isArray(mutations)) {
                mutations.forEach(m => {
                    if (m.type === 'childList' && m.addedNodes) {
                        m.addedNodes.forEach(n => {
                            if (n && n.nodeType === 1 &&
                                !safeMatches(n, FR_FOREIGN_TRANSLATION_SELECTOR) &&
                                !safeMatches(n, '.fluent-read-source-line, .fluent-read-loading, .fluent-read-retry-wrapper')) {
                                frDirtyRoots.add(n);
                            }
                        });
                    }
                });
            }
            if (observerTimer) clearTimeout(observerTimer);
            observerTimer = setTimeout(() => {
                if (!isSiteShowingTranslation && !isSiteTranslating && !isCurrentSiteAutoTranslate()) {
                    frDirtyRoots.clear();
                    return;
                }
                const scanTargets = frDirtyRoots.size >= 32 || frDirtyRoots.size === 0 ? null : Array.from(frDirtyRoots);
                frDirtyRoots.clear();
                const found = collectSiteElements(scanTargets);
                if (found.length > 0 && isSiteShowingTranslation) {
                    siteUntranslatedNewCount += found.length;
                    updateSiteFabState();
                    updateProgressPanel();
                }
            }, 600);
        });

        const onScrollDirectionTrack = () => {
            if (typeof window.scrollY !== 'number') return;
            const cur = window.scrollY;
            if (cur > frLastScrollY + 4) frScrollDirection = 'forward';
            else if (cur < frLastScrollY - 4) frScrollDirection = 'backward';
            frLastScrollY = cur;
        };

        // SPA 换页检测与生命周期隔离处理
        function onSiteUrlChange() {
            siteGeneration++;
            activePageRequests.forEach(req => {
                try { req.abort(); } catch (e) {}
            });
            activePageRequests.clear();

            siteItemsMap.forEach(it => {
                hideLoadingIndicator(it);
                clearItemRetryControl(it);
            });
            siteItemsMap.clear();
            frVisibleIds.clear();
            frNearIds.clear();
            frDirtyRoots.clear();
            if (frIntersectionObserver) {
                try { frIntersectionObserver.disconnect(); } catch (e) {}
                frIntersectionObserver = null;
            }
            removeProgressPanel();

            siteItemCounter = 0;
            siteTranslatedCount = 0;
            siteTotalCount = 0;
            siteUntranslatedNewCount = 0;
            isSiteTranslating = false;
            isSiteShowingTranslation = false;

            setTimeout(() => {
                collectSiteElements();
                updateSiteFabState();
                if (siteAutoTranslate) {
                    runSiteTranslation();
                }
            }, 1000);
        }

        let lastSiteUrl = location.href;
        setInterval(() => {
            if (location.href !== lastSiteUrl) {
                lastSiteUrl = location.href;
                onSiteUrlChange();
            }
        }, 800);
        window.addEventListener('popstate', onSiteUrlChange);
        if (typeof window.addEventListener === 'function') {
            window.addEventListener('scroll', onScrollDirectionTrack, { passive: true });
        }

        function destroySiteSpecificTranslator() {
            restoreSiteOriginal();
            if (siteObserver) {
                try { siteObserver.disconnect(); } catch (e) {}
            }
            if (frIntersectionObserver) {
                try { frIntersectionObserver.disconnect(); } catch (e) {}
                frIntersectionObserver = null;
            }
            if (typeof window.removeEventListener === 'function') {
                try { window.removeEventListener('scroll', onScrollDirectionTrack); } catch (e) {}
            }
            removeProgressPanel();
            if (fabWrapper && fabWrapper.parentNode) {
                fabWrapper.remove();
                fabWrapper = null;
            }
            siteItemsMap.clear();
            frVisibleIds.clear();
            frNearIds.clear();
            siteGeneration++;
            isSiteTranslating = false;
            isSiteShowingTranslation = false;
            window.__lexipro_site_initialized = false;
            if (typeof clearActiveWordHighlight === 'function') {
                clearActiveWordHighlight();
            }
        }

        // 注册给外层消息和生命周期调用的钩子
        window.__lexipro_site_initialized = true;
        window.__lexipro_destroy_site_translator = destroySiteSpecificTranslator;
        window.__lexipro_get_page_state = () => ({
            supported: true,
            connected: true,
            immersionActive: true,
            siteName: siteConfig.name,
            jobState: isSiteTranslating ? 'running' : (isSiteShowingTranslation ? 'completed' : 'idle'),
            totalCount: siteItemsMap.size,
            translatedCount: Array.from(siteItemsMap.values()).filter(x => x.status === 'done').length,
            failedCount: Array.from(siteItemsMap.values()).filter(x => x.status === 'failed' || x.status === 'error').length,
            pendingCount: Array.from(siteItemsMap.values()).filter(x => x.status === 'pending').length,
            isShowingOriginal: Array.from(siteItemsMap.values()).some(it => it.isShowingOriginal),
            displayMode: siteTranslationStyle,
            autoTranslate: isCurrentSiteAutoTranslate(),
            theme: siteUITheme
        });
        window.__lexipro_run_site_translation = (opts) => runSiteTranslation(opts);
        window.__lexipro_retry_failed = () => runSiteTranslation({ retryFailedOnly: true });
        window.__lexipro_toggle_original = () => {
            const isShowingOrig = Array.from(siteItemsMap.values()).some(it => it.isShowingOriginal);
            siteItemsMap.forEach(it => {
                it.isShowingOriginal = !isShowingOrig;
                applyItemStyle(it);
            });
            updateSiteFabState();
            return !isShowingOrig;
        };
        window.__lexipro_set_display_mode = (mode) => setTranslationStyle(mode);
        window.__lexipro_sync_site_theme = (skin) => {
            siteUITheme = normalizeUiSkin(skin);
            updateProgressPanel();
        };
        window.__lexipro_set_theme = (theme) => {
            const nextSkin = normalizeUiSkin(theme);
            siteUITheme = nextSkin;
            GM_setValue('lexipro_ui_theme', nextSkin);
            applyUISkin(nextSkin);
            updateProgressPanel();
        };
        window.__lexipro_update_auto_status = () => {
            siteAutoTranslate = isCurrentSiteAutoTranslate();
        };

        window.__lexipro_site_disconnect_observer = () => {
            if (siteObserver) {
                try { siteObserver.disconnect(); } catch (e) {}
            }
        };

        window.__lexipro_site_storage_listener = (key, value) => {
            if (key === 'lexipro_site_translation_style' && value) {
                siteTranslationStyle = value;
                if (isSiteShowingTranslation) {
                    siteItemsMap.forEach(it => { if (it.status === 'done') applyItemStyle(it); });
                }
            } else if (key === 'lexipro_auto_translate_sites') {
                siteAutoTranslate = isCurrentSiteAutoTranslate();
            } else if (key === 'lexipro_ui_theme' && value) {
                siteUITheme = normalizeUiSkin(value);
                applyUISkin(siteUITheme);
                updateProgressPanel();
            } else if (key === 'lexipro_modern_color_mode') {
                updateProgressPanel();
            }
        };

        function startSiteEngine() {
            window.__lexipro_site_initialized = true;
            buildSiteFab();
            if (document.body) {
                siteObserver.observe(document.body, { childList: true, subtree: true });
            }

            if (isCurrentSiteAutoTranslate()) {
                collectSiteElements();
                setTimeout(() => {
                    runSiteTranslation();
                }, 1500);
            }
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', startSiteEngine);
        } else {
            startSiteEngine();
        }
    }

    // 扩展环境与 Popup 的全局消息交互支持
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
            if (msg.type === 'GET_PAGE_STATE') {
                if (window.__lexipro_site_initialized && typeof window.__lexipro_get_page_state === 'function') {
                    sendResponse(window.__lexipro_get_page_state());
                } else {
                    sendResponse({
                        supported: true,
                        connected: true,
                        immersionActive: false,
                        siteName: '通用网页',
                        jobState: 'idle',
                        totalCount: 0,
                        translatedCount: 0,
                        failedCount: 0,
                        pendingCount: 0,
                        isShowingOriginal: false,
                        displayMode: GM_getValue('lexipro_site_translation_style', 'replace'),
                        autoTranslate: isCurrentSiteAutoTranslate(),
                        theme: currentUiSkin
                    });
                }
                return true;
            }
            if (msg.type === 'ENABLE_IMMERSION_FOR_SITE') {
                if (isCurrentSiteExcluded()) {
                    sendResponse({ success: false, excluded: true });
                    return true;
                }
                CONFIG.isSessionImmersionEnabled = true;
                if (!window.__lexipro_site_initialized) {
                    initSiteSpecificTranslator();
                }
                if (msg.autoStart && typeof window.__lexipro_run_site_translation === 'function') {
                    window.__lexipro_run_site_translation();
                }
                sendResponse({ success: true, enabled: true });
                return true;
            }
            if (msg.type === 'DISABLE_IMMERSION_FOR_SITE') {
                CONFIG.isSessionImmersionEnabled = false;
                if (typeof window.__lexipro_destroy_site_translator === 'function') {
                    window.__lexipro_destroy_site_translator();
                }
                sendResponse({ success: true, disabled: true });
                return true;
            }
            if (msg.type === 'START_PAGE_TRANSLATION') {
                if (isCurrentSiteExcluded()) {
                    sendResponse({ success: false, excluded: true });
                    return true;
                }
                CONFIG.isSessionImmersionEnabled = true;
                if (!window.__lexipro_site_initialized) {
                    initSiteSpecificTranslator();
                }
                if (typeof window.__lexipro_run_site_translation === 'function') {
                    window.__lexipro_run_site_translation();
                }
                sendResponse({ success: true });
                return true;
            }
            if (msg.type === 'RETRY_FAILED') {
                if (typeof window.__lexipro_retry_failed === 'function') {
                    window.__lexipro_retry_failed();
                }
                sendResponse({ success: true });
                return true;
            }
            if (msg.type === 'TOGGLE_ORIGINAL') {
                if (typeof window.__lexipro_toggle_original === 'function') {
                    const isOrig = window.__lexipro_toggle_original();
                    sendResponse({ success: true, isShowingOriginal: isOrig });
                } else {
                    sendResponse({ success: false });
                }
                return true;
            }
            if (msg.type === 'SET_DISPLAY_MODE') {
                if (typeof window.__lexipro_set_display_mode === 'function') {
                    window.__lexipro_set_display_mode(msg.mode);
                } else {
                    GM_setValue('lexipro_site_translation_style', msg.mode);
                }
                sendResponse({ success: true });
                return true;
            }
            if (msg.type === 'SET_THEME') {
                const nextSkin = normalizeUiSkin(msg.theme);
                GM_setValue('lexipro_ui_theme', nextSkin);
                applyUISkin(nextSkin);
                if (typeof window.__lexipro_set_theme === 'function') {
                    window.__lexipro_set_theme(nextSkin);
                }
                sendResponse({ success: true });
                return true;
            }
        });
    }

    // 全局配置热更新监听（由 storage 监听回调派发）
    if (typeof window !== 'undefined') {
        window.__lexipro_onStorageChange = (key, value) => {
            if (key === 'lexipro_excluded_sites') {
                handleExcludedSitesChange(value);
            } else if (key === 'lexipro_auto_translate_sites') {
                CONFIG.autoTranslateSites = Array.isArray(value) ? value : [];
                if (typeof window.__lexipro_update_auto_status === 'function') {
                    window.__lexipro_update_auto_status();
                }
            } else if (key === 'lexipro_immersion_sites') {
                CONFIG.immersionSites = Array.isArray(value) ? value : [];
                const shouldEnable = isCurrentSiteImmersionEnabled();
                if (shouldEnable && !window.__lexipro_site_initialized) {
                    initSiteSpecificTranslator();
                } else if (!shouldEnable && window.__lexipro_site_initialized) {
                    if (typeof window.__lexipro_destroy_site_translator === 'function') {
                        window.__lexipro_destroy_site_translator();
                    }
                }
            } else if (key === 'lexipro_ui_theme') {
                applyUISkin(value, undefined);
            } else if (key === 'lexipro_modern_color_mode') {
                applyUISkin(undefined, value);
            } else if (key === 'lexipro_modern_background') {
                applyUISkin(undefined, undefined, undefined, value);
            } else if (key === 'lexipro_animal_color_mode') {
                applyUISkin(undefined, undefined, value);
            } else if (key === 'lexipro_vocab_highlight_color') {
                applyVocabHighlightColor(value);
            } else if (key === 'lexipro_site_translation_style' && value) {
                if (typeof window.__lexipro_set_display_mode === 'function') {
                    window.__lexipro_set_display_mode(value);
                } else {
                    GM_setValue('lexipro_site_translation_style', value);
                }
            } else if (key === 'lexipro_selection_trigger_mode') {
                triggerMode = typeof normalizeSelectionTriggerMode === 'function' ? normalizeSelectionTriggerMode(value) : (value || 'click');
                CONFIG.defaultTriggerMode = triggerMode;
            } else if (key === 'lexipro_chinese_selection_mode') {
                CONFIG.chineseSelectionMode = typeof normalizeChineseSelectionMode === 'function' ? normalizeChineseSelectionMode(value) : (value || 'word_only');
            } else if (key === 'lexipro_notion_data_v5') {
                if (!isCurrentSiteExcluded()) {
                    syncVocabData();
                }
            } else if (key === 'lexipro_auto_pronounce') {
                CONFIG.autoPronounce = Boolean(value);
            } else if (key === 'lexipro_tts_engine') {
                CONFIG.ttsEngine = value || 'edge';
            } else if (key === 'lexipro_kokoro_voice') {
                CONFIG.kokoroVoice = value || 'af_heart';
            } else if (key === 'lexipro_local_tts_url') {
                CONFIG.localTtsUrl = value || 'http://127.0.0.1:18080';
            } else if (key === 'lexipro_disable_thinking') {
                CONFIG.disableThinking = Boolean(value);
                if (CONFIG.llmProviders?.siliconflow) CONFIG.llmProviders.siliconflow.disableThinking = CONFIG.disableThinking;
                if (CONFIG.llmProviders?.kimi_free) CONFIG.llmProviders.kimi_free.enableThinking = !CONFIG.disableThinking;
            } else if (key === 'lexipro_llm_provider') {
                CONFIG.llmProvider = value === 'kimi_free' ? 'kimi_free' : 'siliconflow';
                const pSel = settingsBox.querySelector('#imt-provider-select');
                if (pSel && pSel.value !== CONFIG.llmProvider) {
                    pSel.value = CONFIG.llmProvider;
                }
                const sfGrp = settingsBox.querySelector('#sf-model-group');
                if (sfGrp) sfGrp.style.display = CONFIG.llmProvider === 'siliconflow' ? 'block' : 'none';
                const kmGrp = settingsBox.querySelector('#kimi-settings-group');
                if (kmGrp) kmGrp.style.display = CONFIG.llmProvider === 'kimi_free' ? 'block' : 'none';
            } else if (key === 'lexipro_sf_model') {
                const nextModel = VALID_SF_MODELS.includes(value) ? value : 'Qwen/Qwen2.5-7B-Instruct';
                if (CONFIG.llmProviders?.siliconflow) {
                    CONFIG.llmProviders.siliconflow.model = nextModel;
                }
                const mSel = settingsBox.querySelector('#sf-model-select');
                if (mSel && mSel.value !== nextModel) {
                    mSel.value = nextModel;
                }
            } else if (key === 'lexipro_sf_api_key') {
                if (CONFIG.llmProviders?.siliconflow) {
                    CONFIG.llmProviders.siliconflow.apiKey = (value === null || value === undefined) ? DEFAULT_SF_API_KEY : String(value);
                }
            } else if (key === 'lexipro_kimi_refresh_token') {
                if (CONFIG.llmProviders?.kimi_free) {
                    CONFIG.llmProviders.kimi_free.refreshToken = (value === null || value === undefined) ? '' : String(value);
                }
                const refreshInput = settingsBox.querySelector('#kimi-refresh-token');
                if (refreshInput && refreshInput.value !== CONFIG.llmProviders.kimi_free.refreshToken) {
                    refreshInput.value = CONFIG.llmProviders.kimi_free.refreshToken;
                }
            } else if (key === 'lexipro_kimi_access_token') {
                if (CONFIG.llmProviders?.kimi_free) {
                    CONFIG.llmProviders.kimi_free.accessToken = (value === null || value === undefined) ? '' : String(value);
                }
                const accessInput = settingsBox.querySelector('#kimi-access-token');
                if (accessInput && accessInput.value !== CONFIG.llmProviders.kimi_free.accessToken) {
                    accessInput.value = CONFIG.llmProviders.kimi_free.accessToken;
                }
            } else if (key === 'lexipro_notion_token') {
                CONFIG.notionToken = value || '';
                if (!isCurrentSiteExcluded() && CONFIG.notionToken && CONFIG.notionDatabaseId) {
                    syncVocabData();
                }
            } else if (key === 'lexipro_notion_database_id') {
                let cleanDb = value || '';
                const m = cleanDb.match(/([a-f0-9]{32})/i) || cleanDb.match(/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i);
                if (m) cleanDb = m[1].replace(/-/g, '');
                CONFIG.notionDatabaseId = cleanDb;
                if (!isCurrentSiteExcluded() && CONFIG.notionToken && CONFIG.notionDatabaseId) {
                    syncVocabData();
                }
            }
            if (typeof window.__lexipro_site_storage_listener === 'function') {
                window.__lexipro_site_storage_listener(key, value);
            }
        };
    }

    // 启动系统核心初始化入口
    init();


    }
})();
