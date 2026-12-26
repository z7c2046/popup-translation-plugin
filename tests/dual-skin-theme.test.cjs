const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rootDir = path.resolve(__dirname, '..');
const extDir = path.join(rootDir, 'Popup Translator Extension');

const optionsHtml = fs.readFileSync(path.join(extDir, 'options.html'), 'utf8');
const optionsCss = fs.readFileSync(path.join(extDir, 'options.css'), 'utf8');
const optionsJs = fs.readFileSync(path.join(extDir, 'options.js'), 'utf8');
const popupHtml = fs.readFileSync(path.join(extDir, 'popup.html'), 'utf8');
const popupCss = fs.readFileSync(path.join(extDir, 'popup.css'), 'utf8');
const popupJs = fs.readFileSync(path.join(extDir, 'popup.js'), 'utf8');
const contentJs = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
const userscript = fs.readFileSync(path.join(rootDir, '划词翻译+生词高亮.txt'), 'utf8');

const OFFICIAL_ANIMAL_BG_IDS = [
    'default',
    'grid',
    'dots-dark-green',
    'sprinkles',
    'sweet-corner',
    'coffee-break',
    'starry-camp',
    'dots-pink',
    'dots-purple',
    'dots-blue',
    'dots-yellow',
    'dots-orange',
    'dots-teal',
    'dots-green',
    'dots-red',
    'dots-lime-green',
    'dots-yellow-green',
    'dots-brown',
    'dots-warm-peach-pink',
    'dots-gray'
];

function section(source, start, end) {
    const a = source.indexOf(start);
    const b = source.indexOf(end, a + start.length);
    assert.ok(a >= 0 && b > a, `Boundary not found: ${start} .. ${end}`);
    return source.slice(a, b);
}

test('Dual Skin Assets: Animal Island scene SVG wallpapers exist and are valid', () => {
    for (const fileName of ['sweet-corner.svg', 'coffee-break.svg', 'starry-camp.svg']) {
        const filePath = path.join(extDir, 'assets', fileName);
        assert.ok(fs.existsSync(filePath), `assets/${fileName} must exist`);
        const svg = fs.readFileSync(filePath, 'utf8');
        assert.match(svg, /^<svg[^>]*viewBox="0 0 2560 1440"/, `${fileName} must declare 2560x1440 viewBox`);
        assert.match(svg, /<\/svg>\s*$/, `${fileName} must end cleanly with </svg>`);
        assert.doesNotMatch(svg, /LexiPro|Lexi Pro/, `${fileName} must not contain unauthorized branding`);
    }
});

test('Dual Skin Logic: options.js normalizers, defaults, and 20 Animal Island wallpapers work accurately', () => {
    const snippet = section(optionsJs, 'const DEFAULT_CONFIG =', "document.addEventListener('DOMContentLoaded'");
    const ctx = vm.createContext({});
    vm.runInContext(
        `${snippet}\nthis.__exports = { DEFAULT_CONFIG, ANIMAL_BACKGROUNDS, normalizeUiSkin, normalizeColorMode, normalizeAnimalBg };`,
        ctx
    );

    const { DEFAULT_CONFIG, ANIMAL_BACKGROUNDS, normalizeUiSkin, normalizeColorMode, normalizeAnimalBg } = ctx.__exports;

    assert.equal(DEFAULT_CONFIG.lexipro_ui_theme, 'modern');
    assert.equal(DEFAULT_CONFIG.lexipro_modern_color_mode, 'auto');
    assert.equal(DEFAULT_CONFIG.lexipro_animal_background, 'default');

    assert.equal(ANIMAL_BACKGROUNDS.length, 20, 'Must include all 20 official animal-island-ui backgrounds (including starry-camp)');
    assert.deepEqual(Array.from(ANIMAL_BACKGROUNDS, b => b.id), OFFICIAL_ANIMAL_BG_IDS);
    for (const bg of ANIMAL_BACKGROUNDS) {
        const expectedWide = ['sprinkles', 'sweet-corner', 'coffee-break'].includes(bg.id);
        assert.equal(bg.wide, expectedWide, `${bg.id} wide flag mismatch`);
    }

    // Skin normalizer + legacy market_desk migration
    assert.equal(normalizeUiSkin('modern'), 'modern');
    assert.equal(normalizeUiSkin('mono'), 'mono');
    assert.equal(normalizeUiSkin('amber'), 'mono');
    assert.equal(normalizeUiSkin('market_desk'), 'modern');
    assert.equal(normalizeUiSkin('animal_island'), 'animal_island');
    assert.equal(normalizeUiSkin(''), 'modern');
    assert.equal(normalizeUiSkin(null), 'modern');
    assert.equal(normalizeUiSkin('unknown_skin'), 'modern');

    // Color mode normalizer
    assert.equal(normalizeColorMode('light'), 'light');
    assert.equal(normalizeColorMode('dark'), 'dark');
    assert.equal(normalizeColorMode('auto'), 'auto');
    assert.equal(normalizeColorMode('invalid'), 'auto');

    // Animal background normalizer
    for (const id of OFFICIAL_ANIMAL_BG_IDS) {
        assert.equal(normalizeAnimalBg(id), id);
    }
    assert.equal(normalizeAnimalBg('non_existent'), 'default');
    assert.equal(normalizeAnimalBg(undefined), 'default');
});

test('Dual Skin Options UI: options.html and options.css implement Modern Light/Dark + Animal Island + 20 wallpapers', () => {
    // HTML controls
    assert.match(optionsHtml, /id="ui-theme-select"[\s\S]*value="animal_island">动森经典<[\s\S]*value="modern">现代极简<[\s\S]*value="mono">黑白极简</);
    assert.doesNotMatch(optionsHtml, /value="market_desk"/, 'options.html should expose modern and animal_island instead of market_desk');
    assert.match(optionsHtml, /id="modern-color-mode-control"[\s\S]*data-mode="auto"[\s\S]*data-mode="light"[\s\S]*data-mode="dark"/);
    assert.match(optionsHtml, /id="animal-bg-group"/);
    assert.match(optionsHtml, /id="animal-bg-grid"/);

    // Modern Light/Dark Color_System_Visual_Guide design tokens
    assert.match(optionsCss, /body\[data-skin="modern"\]\[data-theme="light"\]/);
    assert.match(optionsCss, /body\[data-skin="modern"\]\[data-theme="dark"\]/);
    for (const token of ['#F9F9F9', '#FFFFFF', '#101010', '#000000', '#2D2D2D', '#2976FF', '#4384EC', '#174789', '#38AB70', '#DF4F46']) {
        assert.ok(optionsCss.includes(token), `options.css must include modern Color Guide token ${token}`);
    }

    // Animal Island design tokens & all 19 wallpaper CSS rules
    assert.match(optionsCss, /body\[data-skin="animal_island"\]/);
    assert.ok(optionsCss.includes('sweet-corner.svg'), 'options.css must reference assets/sweet-corner.svg');
    assert.ok(optionsCss.includes('coffee-break.svg'), 'options.css must reference assets/coffee-break.svg');
    assert.ok(!optionsCss.includes('starry-camp.svg'), 'options.css must use pure-CSS dark polka dots instead of starry-camp.svg');
    assert.match(optionsCss, /\.aiu-bg-starry-camp,[\s\S]*?radial-gradient\(/, 'options.css must define pure-CSS dark polka-dot background for starry-camp');
    assert.doesNotMatch(optionsHtml, /id="animal-color-mode-control"/, 'options.html should not expose separate Animal Island dark UI toggle');
    for (const bgId of OFFICIAL_ANIMAL_BG_IDS) {
        assert.ok(optionsCss.includes(`.aiu-bg-${bgId}`), `options.css must style wallpaper class .aiu-bg-${bgId}`);
    }
});

test('Dual Skin Popup UI: popup.html, popup.css, and popup.js implement Modern Light/Dark + Animal Island + live sync', () => {
    assert.match(popupHtml, /id="quick-theme-select"[\s\S]*value="animal_island">动森经典<[\s\S]*value="modern">现代极简<[\s\S]*value="mono">黑白极简</);
    assert.match(popupHtml, /id="quick-color-mode-select"[\s\S]*value="auto"[\s\S]*value="light"[\s\S]*value="dark"/);
    assert.doesNotMatch(popupHtml, /id="quick-animal-color-select"/, 'popup.html should not expose separate Animal Island dark UI toggle');
    assert.doesNotMatch(popupHtml, /value="market_desk"/);

    assert.match(popupCss, /body\[data-skin="modern"\]\[data-theme="light"\]/);
    assert.match(popupCss, /body\[data-skin="modern"\]\[data-theme="dark"\]/);
    assert.match(popupCss, /body\[data-skin="animal_island"\]/);
    assert.ok(popupJs.includes("removeAttribute('data-animal-bg')"), 'popup.js must keep toolbar popup clean without scene/wallpaper overrides');

    assert.ok(popupJs.includes('normalizeUiSkin'), 'popup.js must normalize ui skin');
    assert.ok(popupJs.includes('normalizeColorMode'), 'popup.js must normalize color mode');
    assert.ok(popupJs.includes('applyPopupSkin'), 'popup.js must apply skin and resolved light/dark theme');
    assert.ok(popupJs.includes('chrome.storage.onChanged'), 'popup.js must react to live storage theme changes');
});

test('Dual Skin Content & Userscript: runtime theme resolution, Shadow DOM skins, tooltip settings, and page translator sync', () => {
    for (const [name, source] of [['content.js', contentJs], ['userscript', userscript]]) {
        // Test pure helper execution in VM
        const helperCode = section(source, '// ================= 皮肤状态与归一化 =================', '// ================= 注入主页面高亮 CSS =================');
        for (const isDarkMatch of [false, true]) {
            const ctx = vm.createContext({
                GM_getValue: (k, d) => (k === 'lexipro_ui_theme' ? 'market_desk' : d),
                window: {
                    matchMedia: () => ({ matches: isDarkMatch, addEventListener() {} })
                }
            });
            vm.runInContext(
                `${helperCode}\nthis.__res = { currentUiSkin, normalizedMarket: normalizeUiSkin('market_desk'), mono: normalizeUiSkin('mono'), auto: resolveUiColorTheme('auto'), light: resolveUiColorTheme('light'), dark: resolveUiColorTheme('dark') };`,
                ctx
            );
            assert.equal(ctx.__res.currentUiSkin, 'modern', `${name} must migrate legacy market_desk -> modern`);
            assert.equal(ctx.__res.normalizedMarket, 'modern', `${name} normalizeUiSkin('market_desk') -> modern`);
            assert.equal(ctx.__res.mono, 'mono');
            assert.equal(ctx.__res.light, 'light');
            assert.equal(ctx.__res.dark, 'dark');
            assert.equal(ctx.__res.auto, isDarkMatch ? 'dark' : 'light');
        }

        // Shadow DOM skin CSS
        assert.ok(source.includes(':host([data-skin="modern"])'), `${name} must define :host modern styles`);
        assert.ok(source.includes(':host([data-skin="modern"][data-theme="dark"])'), `${name} must define :host modern dark styles`);
        assert.ok(source.includes(':host([data-skin="animal_island"])'), `${name} must define :host animal_island styles`);
        assert.ok(source.includes('html[data-lexipro-skin="modern"]'), `${name} must style page highlight/elements for modern skin`);
        assert.ok(source.includes('html[data-lexipro-skin="modern"][data-lexipro-theme="dark"]'), `${name} must style page elements for modern dark`);
        assert.ok(source.includes('html[data-lexipro-skin="animal_island"]'), `${name} must style page elements for animal_island`);

        // Tooltip in-page settings kept minimal (appearance controls live in toolbar popup & options page)
        assert.ok(!source.includes('id="imt-skin-select"'), `${name} tooltip settings must omit skin selector`);
        assert.ok(!source.includes('id="imt-color-mode-select"'), `${name} tooltip settings must omit color mode selector`);
        assert.match(source, /#imt-header\s*\{[\s\S]*?border-radius:\s*0;/, `${name} #imt-header must use border-radius: 0 so top corners align with #imt-tooltip`);

        // Synchronized storage & runtime hooks
        assert.ok(source.includes('applyUISkin'), `${name} must implement applyUISkin`);
        assert.ok(source.includes("key === 'lexipro_modern_color_mode'"), `${name} must hot-reload lexipro_modern_color_mode`);
        assert.ok(source.includes('__lexipro_sync_site_theme'), `${name} must sync theme with site translator FAB/menu`);
    }
});

test('Dual Skin Icon & Tactile Parity + Animal Island Dark Mode: Modern shares Animal Island icons and 3D tactile press physics with distinct Color Guide palette', () => {
    for (const [name, source] of [['content.js', contentJs], ['userscript', userscript]]) {
        assert.match(source, /#lexipro-site-fab \.lexipro-site-logo-icon\s*\{\s*background: var\(--pt-site-logo\)/,
            `${name}: the floating button must use the shared brand mark`);

        assert.match(
            source,
            /:host\(\[data-skin="modern"\]\)\s*\.imt-action-btn\s*\{[\s\S]*?border-bottom-width:\s*3px;[\s\S]*?border-radius:\s*999px;/,
            `${name}: modern .imt-action-btn must share 3px tactile bottom lip and 999px pill radius`
        );
        assert.match(
            source,
            /:host\(\[data-skin="modern"\]\)\s*\.imt-speaker,\s*:host\(\[data-skin="modern"\]\)\s*\.imt-speaker\.imt-ex-speaker\s*\{[\s\S]*?border-bottom-width:\s*3px;[\s\S]*?border-radius:\s*999px;/,
            `${name}: modern speakers must share 3px tactile bottom lip and circular pill shape`
        );
        assert.match(
            source,
            /\.imt-action-btn\s*\{[\s\S]*?border-bottom-width:\s*3px;[\s\S]*?border-radius:\s*999px;/,
            `${name}: base animal_island .imt-action-btn must preserve 3px 3D tactile bottom lip`
        );
        assert.match(
            source,
            /:host\(\[data-skin="animal_island"\]\[data-theme="dark"\]\)/,
            `${name}: animal_island tooltip must implement Starry Night dark theme`
        );
        assert.match(
            source,
            /html\[data-lexipro-skin="animal_island"\]\[data-lexipro-theme="dark"\]\s*\.lexipro-site-fab/,
            `${name}: animal_island page FAB must implement Starry Night dark theme`
        );
        assert.match(
            source,
            /\.lexipro-site-fab\s*\{[\s\S]*?border:\s*2px solid[\s\S]*?border-bottom:\s*5px solid[\s\S]*?border-radius:\s*999px;/,
            `${name}: modern page FAB must share 3D tactile bottom lip and pill radius`
        );
        assert.match(
            source,
            /html\[data-lexipro-skin="animal_island"\]\s*\.lexipro-site-fab\s*\{[\s\S]*?border-bottom:\s*4px solid/,
            `${name}: animal_island page FAB must preserve 3D tactile bottom lip`
        );
    }
});

test('Unified Yellow Vocab Highlight: page highlight pills and star buttons use yellow theme across Modern and Animal Island skins', () => {
    for (const [name, source] of [['content.js', contentJs], ['userscript', userscript]]) {
        const highlightCss = section(source, '// ================= 注入主页面高亮 CSS =================', '.imt-word-click-active');
        assert.match(highlightCss, /#fef3c7/, `${name}: base/modern highlight pill must use warm yellow background`);
        assert.match(highlightCss, /border-radius:\s*999px;/, `${name}: modern highlight pill must use pill shape`);
        assert.match(highlightCss, /#fff8d7/, `${name}: animal_island highlight pill must keep yellow background`);
        assert.doesNotMatch(highlightCss, /rgba\(79,\s*70,\s*229/, `${name}: vocab highlight pill must not revert to purple`);
        assert.match(
            source,
            /:host\(\[data-skin="animal_island"\]\)\s*\.imt-action-btn\.imt-favorited[\s\S]*?#imt-star-btn:hover/,
            `${name}: animal_island star button hover/favorited must stay unified yellow`
        );
        assert.match(
            source,
            /:host\(\[data-skin="modern"\]\[data-theme="light"\]\)\s*#imt-star-btn:hover[\s\S]*?#fef3c7/,
            `${name}: modern light star button hover/favorited must stay unified yellow`
        );
    }
});

test('Animal Island Wallpaper Picker: background only updates on tile click, never on mouse hover', async () => {
    const helperDefs = section(optionsJs, 'const DEFAULT_CONFIG =', "document.addEventListener('DOMContentLoaded'");
    const pickerDefs = section(optionsJs, '  function getEffectiveAnimalBg() {', '  // 侧边栏分栏导航切换');

    // Source-level guard against reintroducing hover-preview listeners on wallpaper tiles
    assert.doesNotMatch(
        pickerDefs,
        /addEventListener\(\s*['"]mouse(?:enter|over|leave|out)['"]/,
        'renderAnimalBgPicker must not bind mouse hover listeners that switch backdrop on hover'
    );

    const makeEl = (tag = 'div') => {
        const classes = new Set();
        const attrs = new Map();
        const listeners = new Map();
        const el = {
            tagName: tag.toUpperCase(),
            children: [],
            style: {},
            dataset: {},
            textContent: '',
            _innerHTML: '',
            get innerHTML() { return this._innerHTML; },
            set innerHTML(val) {
                this._innerHTML = val;
                if (val === '') this.children = [];
            },
            setAttribute(k, v) { attrs.set(k, String(v)); },
            getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
            removeAttribute(k) { attrs.delete(k); },
            classList: {
                add: (...names) => names.forEach(n => classes.add(n)),
                remove: (...names) => names.forEach(n => classes.delete(n)),
                toggle: (n, force) => {
                    const next = force === undefined ? !classes.has(n) : Boolean(force);
                    if (next) classes.add(n);
                    else classes.delete(n);
                    return next;
                },
                contains: (n) => classes.has(n)
            },
            addEventListener(type, fn) {
                if (!listeners.has(type)) listeners.set(type, []);
                listeners.get(type).push(fn);
            },
            async dispatchEvent(type) {
                for (const fn of (listeners.get(type) || [])) {
                    await fn({ target: el, currentTarget: el });
                }
            },
            appendChild(child) {
                this.children.push(child);
                return child;
            },
            querySelectorAll(sel) {
                if (sel === '.aiu-bg-tile') return this.children;
                return [];
            }
        };
        return el;
    };

    const pageBackdrop = makeEl('div');
    const bodyEl = makeEl('body');
    const animalBgGrid = makeEl('div');
    const animalBgCurrentBadge = makeEl('span');
    const modernColorModeGroup = makeEl('div');
    const animalBgGroup = makeEl('div');
    const themeSelect = { value: 'animal_island' };
    const savedPatches = [];

    const colorMediaQuery = { matches: false };
    const ctx = vm.createContext({
        document: {
            body: bodyEl,
            createElement: (tag) => makeEl(tag)
        },
        pageBackdrop,
        animalBgGrid,
        animalBgCurrentBadge,
        modernColorModeGroup,
        animalBgGroup,
        themeSelect,
        modernColorIndicator: null,
        modernColorButtons: [],
        colorMediaQuery,
        currentColorMode: 'auto',
        currentAnimalBg: 'default',
        currentAnimalBgDarkOverride: false,
        resolveModernTheme: (mode) => (mode === 'dark' ? 'dark' : mode === 'light' ? 'light' : (colorMediaQuery.matches ? 'dark' : 'light')),
        saveStoragePatch: async (patch) => { savedPatches.push(patch); }
    });

    vm.runInContext(
        `${helperDefs}\n${pickerDefs}\nrenderAnimalBgPicker();\napplySkinToDocument();\nthis.__api = { pageBackdrop, animalBgGrid, animalBgCurrentBadge, getBg: () => currentAnimalBg };`,
        ctx
    );

    const tiles = ctx.__api.animalBgGrid.children;
    assert.equal(tiles.length, 20);
    assert.equal(ctx.__api.pageBackdrop.getAttribute('data-animal-bg'), 'dots-gray');

    const sweetTile = tiles.find(t => t.dataset.bg === 'sweet-corner');
    assert.ok(sweetTile);

    // Hovering sweet-corner must NOT alter backdrop, selected state, or storage
    await sweetTile.dispatchEvent('mouseenter');
    await sweetTile.dispatchEvent('mouseover');
    await sweetTile.dispatchEvent('mouseleave');
    assert.equal(ctx.__api.pageBackdrop.getAttribute('data-animal-bg'), 'dots-gray');
    assert.equal(ctx.__api.getBg(), 'default');
    assert.equal(ctx.__api.animalBgCurrentBadge.textContent, '白色波点');
    assert.equal(savedPatches.length, 0);

    // Clicking sweet-corner must update backdrop, selection, badge, and storage
    await sweetTile.dispatchEvent('click');
    assert.equal(ctx.__api.pageBackdrop.getAttribute('data-animal-bg'), 'sweet-corner');
    assert.equal(ctx.__api.getBg(), 'sweet-corner');
    assert.equal(sweetTile.classList.contains('is-selected'), true);
    assert.equal(sweetTile.getAttribute('aria-checked'), 'true');
    assert.equal(ctx.__api.animalBgCurrentBadge.textContent, '甜点街角');
    assert.deepEqual(JSON.parse(JSON.stringify(savedPatches)), [{ lexipro_animal_background: 'sweet-corner', lexipro_animal_bg_dark_override: true }]);

    // OS Dark Mode auto-switches outer backdrop to starry-camp while keeping data-theme="light", and manual click overrides it
    colorMediaQuery.matches = true;
    vm.runInContext('currentAnimalBgDarkOverride = false; applySkinToDocument();', ctx);
    assert.equal(bodyEl.getAttribute('data-theme'), 'light', 'Animal Island cards/UI must stay light in OS dark mode');
    assert.equal(ctx.__api.pageBackdrop.getAttribute('data-animal-bg'), 'starry-camp', 'OS dark mode must auto-apply starry-camp wallpaper');

    await sweetTile.dispatchEvent('click');
    assert.equal(ctx.__api.pageBackdrop.getAttribute('data-animal-bg'), 'sweet-corner', 'Manual click in OS dark mode must override starry-camp');
    assert.deepEqual(
        JSON.parse(JSON.stringify(savedPatches[savedPatches.length - 1])),
        { lexipro_animal_background: 'sweet-corner', lexipro_animal_bg_dark_override: true }
    );

    // OS Light Mode auto-switches outer backdrop back to dots-gray (white polka dots)
    colorMediaQuery.matches = false;
    vm.runInContext('currentAnimalBgDarkOverride = false; applySkinToDocument();', ctx);
    assert.equal(ctx.__api.pageBackdrop.getAttribute('data-animal-bg'), 'dots-gray', 'OS light mode must auto-apply dots-gray white polka-dot wallpaper');
});

test('Quick Tooltip Skin Sync: Modern and Animal Island dark SVG bubble paths override yellow default and sync after mount', () => {
    for (const [name, source] of [['content.js', contentJs], ['划词翻译+生词高亮.txt', userscript]]) {
        assert.match(
            source,
            /:host\(\[data-skin="modern"\]\)\s*#imt-quick-tooltip\s+\.imt-island-shape\s+path\s*\{[\s\S]*?fill:\s*var\(--aiu-card\);[\s\S]*?stroke:\s*var\(--aiu-border\);/,
            `${name}: modern skin must override #imt-quick-tooltip .imt-island-shape path fill and stroke via CSS`
        );
        assert.match(
            source,
            /:host\(\[data-skin="animal_island"\]\[data-theme="dark"\]\)\s*#imt-quick-tooltip\s+\.imt-island-shape\s+path\s*\{[\s\S]*?fill:\s*#2b251e;[\s\S]*?stroke:\s*#4a3f32;/,
            `${name}: animal_island dark theme must override #imt-quick-tooltip .imt-island-shape path fill and stroke via CSS`
        );
        const mountSection = section(source, 'shadow.appendChild(quickTooltip);', "const header = tooltip.querySelector('#imt-header');");
        assert.match(
            mountSection,
            /\bapplyUISkin\(\s*\);/,
            `${name}: applyUISkin() must run right after mounting quickTooltip so SVG attributes match active skin immediately`
        );
    }
});

test('Minimalist Background Patterns: 10 shared pure-CSS textures work across modern & mono (Light/Dark) in Options & Tooltip without cluttering Toolbar Popup', () => {
    const MODERN_BG_IDS = ['dots', 'grid', 'blueprint', 'dot-grid', 'diagonal', 'diamond', 'lined', 'checkers', 'staggered', 'solid'];
    const modernPatternsCss = fs.readFileSync(path.join(extDir, 'assets', 'modern-patterns.css'), 'utf8');
    const workbenchApp = fs.readFileSync(path.join(rootDir, 'translator-workbench', 'src', 'App.jsx'), 'utf8');
    const workbenchCss = fs.readFileSync(path.join(rootDir, 'translator-workbench', 'src', 'styles', 'components.css'), 'utf8');

    assert.ok(optionsHtml.includes('assets/modern-patterns.css'), 'options.html must link assets/modern-patterns.css');
    assert.ok(optionsHtml.includes('id="modern-bg-group"'), 'options.html must include #modern-bg-group picker');
    assert.ok(!popupHtml.includes('assets/modern-patterns.css'), 'popup.html must NOT apply minimalist background textures');
    assert.ok(!popupHtml.includes('id="quick-modern-bg-select"'), 'popup.html must NOT expose background texture dropdown');
    assert.ok(workbenchApp.includes('lexipro_modern_background'), 'translator workbench App.jsx must sync lexipro_modern_background');
    assert.ok(workbenchApp.includes("setAttribute('data-modern-bg'"), 'translator workbench App.jsx must apply data-modern-bg');

    for (const id of MODERN_BG_IDS) {
        assert.ok(modernPatternsCss.includes(`[data-modern-bg="${id}"]`), `modern-patterns.css must define pattern ${id}`);
        assert.ok(workbenchCss.includes(`[data-modern-bg="${id}"]`), `workbench components.css must define pattern ${id}`);
        for (const [name, source] of [['content.js', contentJs], ['划词翻译+生词高亮.txt', userscript]]) {
            assert.ok(source.includes(`[data-modern-bg="${id}"]`), `${name} must style tooltip pattern ${id}`);
            assert.ok(source.includes('id="imt-modern-bg-select"'), `${name} must expose #imt-modern-bg-select inside tooltip settings`);
        }
    }
    for (const [name, source] of [['content.js', contentJs], ['划词翻译+生词高亮.txt', userscript]]) {
        assert.match(
            source,
            /:host\(\[data-skin="modern"\]\[data-theme="dark"\]\)\s*#imt-tooltip\s*\{[\s\S]*?background-color:\s*#101010;/,
            `${name}: modern dark #imt-tooltip must declare opaque background-color so [data-modern-bg] never makes it transparent`
        );
        assert.match(
            source,
            /:host\(\[data-skin="modern"\]\[data-theme="light"\]\)\s*#imt-tooltip\s*\{[\s\S]*?background-color:\s*var\(--aiu-card/,
            `${name}: modern light #imt-tooltip must declare opaque background-color so [data-modern-bg] never makes it transparent`
        );
    }
    assert.ok(userscript.includes('id="us-cc-modern-bg"'), 'userscript control center must expose minimalist background selector');
    assert.doesNotMatch(modernPatternsCss, /LexiPro|Lexi Pro/, 'modern-patterns.css must not contain LexiPro branding');
});

test('Branding Check: Dual-skin files contain zero LexiPro / Lexi Pro strings', () => {
    for (const [label, text] of [
        ['options.html', optionsHtml],
        ['options.css', optionsCss],
        ['options.js', optionsJs],
        ['popup.html', popupHtml],
        ['popup.css', popupCss],
        ['popup.js', popupJs],
        ['content.js', contentJs],
        ['划词翻译+生词高亮.txt', userscript]
    ]) {
        assert.doesNotMatch(text, /LexiPro|Lexi Pro/, `${label} must not contain LexiPro branding`);
    }
});
