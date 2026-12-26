const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');

const rootDir = path.resolve(__dirname, '..');
const extDir = path.join(rootDir, 'Popup Translator Extension');

const manifestJson = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
const rulesJson = JSON.parse(fs.readFileSync(path.join(extDir, 'rules.json'), 'utf8'));
const popupHtml = fs.readFileSync(path.join(extDir, 'popup.html'), 'utf8');
const popupCss = fs.readFileSync(path.join(extDir, 'popup.css'), 'utf8');
const popupJs = fs.readFileSync(path.join(extDir, 'popup.js'), 'utf8');
const optionsHtml = fs.readFileSync(path.join(extDir, 'options.html'), 'utf8');
const optionsCss = fs.readFileSync(path.join(extDir, 'options.css'), 'utf8');
const optionsJs = fs.readFileSync(path.join(extDir, 'options.js'), 'utf8');
const backgroundJs = fs.readFileSync(path.join(extDir, 'background.js'), 'utf8');
const offscreenJs = fs.readFileSync(path.join(extDir, 'offscreen.js'), 'utf8');
const contentJs = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
const userscript = fs.readFileSync(path.join(rootDir, '划词翻译+生词高亮.txt'), 'utf8');

function section(source, startMarker, endMarker) {
    const start = source.indexOf(startMarker);
    assert.ok(start !== -1, `Start marker not found: ${startMarker}`);
    const end = source.indexOf(endMarker, start);
    assert.ok(end !== -1, `End marker not found: ${endMarker}`);
    return source.slice(start, end);
}

test('Dimension 1 (Interaction): Popup launches integrated AI Translator page without inline input box & preserves auto-translate immersion linkage', () => {
    // Popup HTML replaces inline input with direct workbench launcher button
    assert.doesNotMatch(popupHtml, /id="popup-lookup-input"/, 'popup.html must not embed an inline lookup textbox');
    assert.match(popupHtml, /id="btn-open-translator"/, 'popup.html must provide AI Translator launch button');
    assert.doesNotMatch(popupHtml, /class="shortcut-hint"/, 'popup.html must not display inline shortcut hint text under the action capsule');
    assert.match(popupHtml, /class="split-action-row"[\s\S]*?id="btn-site-translate"[\s\S]*?>翻译全部<[\s\S]*?class="warning-btn split-btn"[\s\S]*?id="btn-disable-immersion"[\s\S]*?>退出沉浸式翻译</, 'popup.html must split active immersion button into blue translate-all + yellow exit-immersion pills');
    assert.match(popupCss, /body\[data-skin="modern"\]\s*\.warning-btn/, 'popup.css must style yellow warning-btn for Modern skin');
    assert.match(popupCss, /body\[data-skin="animal_island"\]\s*\.warning-btn/, 'popup.css must style yellow warning-btn for Animal Island skin');
    assert.match(popupJs, /translator\/index\.html/, 'popup.js must open integrated translator/index.html');

    // Integrated AI Translator built bundle exists & is MV3 CSP compliant (no inline <script>)
    const translatorIndexPath = path.join(extDir, 'translator', 'index.html');
    assert.ok(fs.existsSync(translatorIndexPath), 'Popup Translator Extension/translator/index.html must be built');
    const translatorHtml = fs.readFileSync(translatorIndexPath, 'utf8');
    assert.doesNotMatch(translatorHtml, /<script>(?![\s\S]*src=)/, 'translator/index.html must not contain inline scripts breaking MV3 CSP');
    assert.match(translatorHtml, /src="\.\/assets\//, 'translator/index.html must reference relative ./assets/');

    // Popup JS auto-translate linkage fix (enabling auto-translate also enables immersion & sends autoStart)
    assert.match(
        popupJs,
        /quickAutoCheck\.addEventListener\('change'[\s\S]*?currentImmersionSites\.push\(hostname\)[\s\S]*?type:\s*'ENABLE_IMMERSION_FOR_SITE',\s*autoStart:\s*true/,
        'popup.js quickAutoCheck must link immersion whitelist and send autoStart: true'
    );

    // Content script handles autoStart on ENABLE_IMMERSION_FOR_SITE
    for (const [name, src] of [['content.js', contentJs], ['userscript', userscript]]) {
        assert.match(
            src,
            /msg\.type === 'ENABLE_IMMERSION_FOR_SITE'[\s\S]*?msg\.autoStart && typeof window\.__lexipro_run_site_translation === 'function'/,
            `${name} must auto-start page translation when ENABLE_IMMERSION_FOR_SITE includes autoStart`
        );
    }
});

test('Dimension 1 (Interaction): Local-first vocabulary works without Notion & Options manager supports search/delete/CSV export', () => {
    // Options HTML local vocabulary manager
    assert.match(optionsHtml, /id="local-vocab-count-badge"/, 'options.html must display local vocab count badge');
    assert.match(optionsHtml, /id="vocab-search-input"/, 'options.html must include vocab search input');
    assert.match(optionsHtml, /id="btn-export-vocab-csv"/, 'options.html must include CSV export button');
    assert.match(optionsHtml, /id="local-vocab-list"/, 'options.html must include local vocab list container');
    assert.match(optionsHtml, /id="onboarding-ai-banner"/, 'options.html must include missing-key onboarding banner');
    assert.match(optionsHtml, /id="immersion-sites-input"/, 'options.html must include immersion sites textarea');

    // Options JS unified auto-save & CSV export
    assert.match(optionsJs, /btnExportVocabCsv\?\.addEventListener\('click'/, 'options.js must wire CSV export button');
    assert.match(optionsJs, /\\uFEFF/, 'options.js CSV export must include UTF-8 BOM');
    assert.match(optionsJs, /function showSaveFeedback\(/, 'options.js must provide auto-save & dirty status feedback');
    assert.match(optionsJs, /beforeunload/, 'options.js must guard unsaved text changes on beforeunload');

    // Content script local-first vocab without blocking alert()
    for (const [name, src] of [['content.js', contentJs], ['userscript', userscript]]) {
        const vocabBlock = section(src, 'async function syncVocabData(', 'function highlightTextNode(');
        assert.doesNotMatch(vocabBlock, /\balert\s*\(/, `${name} must not block starring with native browser alert()`);
        assert.match(
            src,
            /async function setVocabStarState\([\s\S]*?parent\.replaceChild\(document\.createTextNode\(node\.textContent \|\| ''\),\s*node\)/,
            `${name} must unwrap highlight spans immediately on unstar`
        );
        assert.match(src, /key === 'lexipro_notion_data_v5'/, `${name} must hot-reload local vocabulary updates across tabs`);
    }
});

test('Dimension 1 (Interaction): Selection trigger modes, Chinese/Japanese selection filter, shortcuts & fast brief pre-render', () => {
    assert.match(optionsHtml, /id="selection-trigger-select"/, 'options.html must expose selection trigger mode select');
    assert.match(optionsHtml, /id="chinese-selection-select"/, 'options.html must expose Chinese selection filter select');

    const normCode = section(contentJs, 'function normalizeSelectionTriggerMode(', 'let initialExcludedSites =');
    const cjkDetectCode = section(contentJs, 'function isLikelyChineseText(', 'function getSelectedTextBlock(');
    const helperCode = section(contentJs, 'function shouldAllowChineseSelection(', 'function openTooltipDirectlyAt(');

    const sandbox = {
        GM_getValue: (_k, d) => d,
        CONFIG: { chineseSelectionMode: 'word_only' }
    };
    vm.createContext(sandbox);
    vm.runInContext(`${normCode}\n${cjkDetectCode}\n${helperCode}`, sandbox);

    assert.equal(sandbox.normalizeSelectionTriggerMode('hover'), 'hover');
    assert.equal(sandbox.normalizeSelectionTriggerMode('direct'), 'direct');
    assert.equal(sandbox.normalizeSelectionTriggerMode('alt_select'), 'alt_select');
    assert.equal(sandbox.normalizeSelectionTriggerMode('unknown'), 'click');

    // word_only: allows <= 6 CJK chars, blocks pure Chinese paragraphs, NEVER blocks Japanese kana text
    sandbox.CONFIG.chineseSelectionMode = 'word_only';
    assert.equal(sandbox.shouldAllowChineseSelection('内卷'), true);
    assert.equal(sandbox.shouldAllowChineseSelection('赋能抓手闭环'), true);
    assert.equal(sandbox.shouldAllowChineseSelection('这是一整段完全由中文组成的网页正文句子测试'), false);
    assert.equal(sandbox.shouldAllowChineseSelection('resilient architecture'), true);
    assert.equal(sandbox.isLikelyChineseText('日本語を勉強しています'), false);
    assert.equal(sandbox.shouldAllowChineseSelection('日本語を勉強しています'), true);
    assert.equal(sandbox.shouldAllowChineseSelection('木漏れ日'), true);
    assert.equal(sandbox.shouldAllowChineseSelection('食べる'), true);

    // off: blocks pure Chinese words & sentences, keeps English and Japanese
    sandbox.CONFIG.chineseSelectionMode = 'off';
    assert.equal(sandbox.shouldAllowChineseSelection('内卷'), false);
    assert.equal(sandbox.shouldAllowChineseSelection('serendipity'), true);
    assert.equal(sandbox.shouldAllowChineseSelection('おはようございます'), true);

    // always: allows long Chinese sentences too
    sandbox.CONFIG.chineseSelectionMode = 'always';
    assert.equal(sandbox.shouldAllowChineseSelection('这是一整段完全由中文组成的网页正文句子测试'), true);

    for (const [name, src] of [['content.js', contentJs], ['userscript', userscript]]) {
        assert.match(src, /e\.key === 'Escape'/, `${name} must support Escape key to dismiss popups`);
        assert.match(src, /e\.altKey && !e\.ctrlKey && !e\.metaKey && e\.code === 'KeyT'/, `${name} must support Alt+T full-page translation shortcut`);
        assert.match(src, /function fetchFastWordBrief\(/, `${name} must implement 0.15s fast word brief pre-render`);
        assert.match(src, /currentUiSkin === 'modern'/, `${name} must skip artificial character typewriter delay in Modern skin`);
    }
});

test('Dimension 2 (UI Hierarchy): Linear SVG icons, stable tooltip width (no sudden widening), and clean sentence translation without speaker', () => {
    for (const [name, src] of [['content.js', contentJs], ['userscript', userscript]]) {
        const iconSection = section(src, 'const IMT_ICONS = {', 'tooltip.innerHTML = `');
        for (const key of ['grip', 'copy', 'settings', 'pin', 'close', 'sparkle', 'speaker', 'speakerMini', 'starEmpty', 'starFilled', 'refresh']) {
            assert.match(iconSection, new RegExp(`\\b${key}:\\s*'<svg`), `${name} IMT_ICONS must define linear SVG for ${key}`);
        }
        assert.doesNotMatch(src, /\.imt-wide-mode/, `${name} must NOT suddenly widen tooltip via .imt-wide-mode`);
        assert.doesNotMatch(src, /function updateTooltipWidthForText\(/, `${name} must not dynamically mutate tooltip width on long sentences`);

        const sentBlock = section(src, 'function renderSentenceTranslation(', 'function renderTranslation(');
        assert.doesNotMatch(sentBlock, /imt-speaker/, `${name} renderSentenceTranslation must not attach a redundant speaker icon to translated sentence outputs`);
    }
});

test('Unified Microsoft Edge Neural TTS & Japanese Dictionary Support (Chrome MV3 + Userscript)', async () => {
    // Manifest & DNR rules for Chrome connecting natively to Microsoft Edge Neural TTS
    assert.ok(manifestJson.permissions.includes('declarativeNetRequest'), 'manifest.json must declare declarativeNetRequest permission');
    assert.ok(manifestJson.declarative_net_request?.rule_resources?.some(r => r.path === 'rules.json'), 'manifest.json must register rules.json');
    assert.ok(Array.isArray(rulesJson) && rulesJson[0]?.condition?.urlFilter?.includes('speech.platform.bing.com'), 'rules.json must modify headers for speech.platform.bing.com');
    assert.match(backgroundJs, /EDGE_TTS_PLAY/, 'background.js must route EDGE_TTS_PLAY');
    assert.match(offscreenJs, /EDGE_AUDIO_PLAY/, 'offscreen.js must handle EDGE_AUDIO_PLAY');

    // ES module unit check on lib/edge-tts-client.js
    const edgeMod = await import(pathToFileURL(path.join(extDir, 'lib', 'edge-tts-client.js')).href);
    const token = edgeMod.generateSecMsGecV2();
    assert.match(token, /^[0-9A-F]{16}-[0-9A-F]{64}$/, 'Sec-MS-GEC v2 token must match <16-hex>-<64-hex>');

    assert.equal(edgeMod.detectSpeechLang('serendipity', 'en'), 'en');
    assert.equal(edgeMod.detectSpeechLang('木漏れ日', 'ja'), 'ja');
    assert.equal(edgeMod.detectSpeechLang('おはようございます', ''), 'ja');
    assert.equal(edgeMod.detectSpeechLang('新幹線'), 'zh'); // ambiguous kanji resolved to ja when langHint='ja'
    assert.equal(edgeMod.detectSpeechLang('新幹線', 'ja'), 'ja');

    const enVoice = edgeMod.resolveEdgeTtsVoice('ephemeral', 'en');
    assert.equal(enVoice.voiceName, 'en-US-AriaNeural');
    const jaVoice = edgeMod.resolveEdgeTtsVoice('食べる', 'ja');
    assert.equal(jaVoice.voiceName, 'ja-JP-NanamiNeural');

    // content.js & userscript support unified Edge TTS routing & Japanese dictionary (ja_word) with word+example speakers
    for (const [name, src] of [['content.js', contentJs], ['userscript', userscript]]) {
        assert.match(src, /function playEdgeNeuralTTS\(/, `${name} must implement unified playEdgeNeuralTTS`);
        assert.match(src, /dict\.youdao\.com\/dictvoice\?le=jap/, `${name} Youdao fallback must support Japanese (?le=jap)`);
        assert.match(src, /data\.mode === "ja_word"/, `${name} renderTranslation must render ja_word mode`);
        assert.match(src, /title="点击朗读日语单词"/, `${name} ja_word must render Japanese word speaker`);
        assert.match(src, /title="朗读日语例句"/, `${name} ja_word must render Japanese example sentence speaker`);
    }
});

test('Dimension 3 (Color & Dual Skin): Host webpage luminance adaptation & Animal Island Starry Night dark mode', () => {
    assert.doesNotMatch(optionsHtml, /id="animal-color-mode-control"/, 'options.html must not include separate Animal Island dark UI toggle');
    assert.match(optionsCss, /\[data-animal-bg="starry-camp"\]/, 'options.css must style starry-camp night wallpaper');
    assert.match(popupCss, /\[data-animal-bg="starry-camp"\]/, 'popup.css must style starry-camp night wallpaper');
    assert.match(optionsCss, /body\[data-skin="animal_island"\]\[data-theme="dark"\]/, 'options.css must implement Animal Island dark mode');
    assert.match(popupCss, /body\[data-skin="animal_island"\]\[data-theme="dark"\]/, 'popup.css must implement Animal Island dark mode');
    assert.match(popupCss, /:root\s*\{[\s\S]*?--lp-primary:\s*#2976FF;/i, 'popup.css Modern light primary must use Color Guide Blue #2976FF');

    const themeDetectCode = section(contentJs, 'function detectHostElementTheme(', 'function applyItemStyle(');
    const makeNode = (bg, parent = null) => ({
        nodeType: 1,
        parentElement: parent,
        bg
    });
    const darkArticle = makeNode('rgb(15, 23, 42)');
    const transparentParagraphInDark = makeNode('rgba(0, 0, 0, 0)', darkArticle);
    const whiteArticle = makeNode('rgb(255, 255, 255)');
    const transparentParagraphInLight = makeNode('transparent', whiteArticle);

    const sandbox = {
        currentUiSkin: 'modern',
        resolveEffectiveColorTheme: () => 'light',
        document: {
            body: makeNode('rgb(255, 255, 255)'),
            documentElement: makeNode('rgb(255, 255, 255)')
        },
        window: {
            getComputedStyle: (el) => ({ backgroundColor: el.bg || 'transparent' })
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(themeDetectCode, sandbox);

    assert.equal(sandbox.detectHostElementTheme(transparentParagraphInDark), 'dark', 'dark host container must resolve data-host-theme="dark" even if global UI is light');
    assert.equal(sandbox.detectHostElementTheme(transparentParagraphInLight), 'light', 'light host container must resolve data-host-theme="light"');

    for (const [name, src] of [['content.js', contentJs], ['userscript', userscript]]) {
        assert.match(src, /\.lexipro-trans-card\[data-host-theme="dark"\]/, `${name} must adapt .lexipro-trans-card to dark host pages`);
        assert.match(src, /\.lexipro-trans-card\[data-host-theme="light"\]/, `${name} must adapt .lexipro-trans-card to light host pages`);
        assert.match(src, /\.lexipro-trans-underline\s*\{[\s\S]*?border-left:\s*2\.5px solid/, `${name} .lexipro-trans-underline must add subtle left accent bar`);
    }

    // AI Translator SettingsModal must apply skin/theme immediately on click (WYSIWYG live preview)
    const appJsx = fs.readFileSync(path.join(rootDir, 'translator-workbench', 'src', 'App.jsx'), 'utf8');
    const settingsModalJsx = fs.readFileSync(path.join(rootDir, 'translator-workbench', 'src', 'components', 'SettingsModal.jsx'), 'utf8');
    assert.match(appJsx, /handlePreviewAppearance/, 'AI Translator App.jsx must implement handlePreviewAppearance for immediate WYSIWYG theme/skin switching');
    assert.match(settingsModalJsx, /onPreviewAppearance\?\.\(/, 'SettingsModal.jsx must invoke onPreviewAppearance immediately on skin/theme toggle');
    assert.match(settingsModalJsx, /const isAnimal = \(draft\?\.skin \|\| 'animal-island'\) === 'animal-island'/, 'SettingsModal.jsx must resolve isAnimal live from draft.skin');
});

test('Branding Guard: Zero legacy branding occurrences across all modified & built files', () => {
    const legacyPattern = new RegExp('Lexi' + '\\s*' + 'Pro');
    const checkFiles = [
        path.join(extDir, 'manifest.json'),
        path.join(extDir, 'popup.html'),
        path.join(extDir, 'popup.css'),
        path.join(extDir, 'popup.js'),
        path.join(extDir, 'options.html'),
        path.join(extDir, 'options.css'),
        path.join(extDir, 'options.js'),
        path.join(extDir, 'content.js'),
        path.join(extDir, 'background.js'),
        path.join(extDir, 'offscreen.js'),
        path.join(extDir, 'lib', 'edge-tts-client.js'),
        path.join(rootDir, '划词翻译+生词高亮.txt'),
        __filename
    ];
    for (const file of checkFiles) {
        const text = fs.readFileSync(file, 'utf8');
        assert.doesNotMatch(text, legacyPattern, `${path.basename(file)} must not contain legacy branding`);
    }
    const translatorAssetsDir = path.join(extDir, 'translator', 'assets');
    for (const entry of fs.readdirSync(translatorAssetsDir)) {
        if (entry.endsWith('.js') || entry.endsWith('.css')) {
            const text = fs.readFileSync(path.join(translatorAssetsDir, entry), 'utf8');
            assert.doesNotMatch(text, legacyPattern, `translator asset ${entry} must not contain legacy branding`);
        }
    }
});
