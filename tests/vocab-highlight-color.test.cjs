const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rootDir = path.resolve(__dirname, '..');
const extDir = path.join(rootDir, 'Popup Translator Extension');

const optionsHtml = fs.readFileSync(path.join(extDir, 'options.html'), 'utf8');
const optionsCss = fs.readFileSync(path.join(extDir, 'options.css'), 'utf8');
const popupHtml = fs.readFileSync(path.join(extDir, 'popup.html'), 'utf8');
const popupJs = fs.readFileSync(path.join(extDir, 'popup.js'), 'utf8');
const monoCss = fs.readFileSync(path.join(extDir, 'assets', 'mono.css'), 'utf8');
const optionsJs = fs.readFileSync(path.join(extDir, 'options.js'), 'utf8');
const contentJs = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
const inputPanelJsx = fs.readFileSync(path.join(rootDir, 'translator-workbench', 'src', 'components', 'InputPanel.jsx'), 'utf8');
const controlCenterJs = fs.readFileSync(path.join(rootDir, 'userscript', 'control-center.js'), 'utf8');
const userscript = fs.readFileSync(path.join(rootDir, '划词翻译+生词高亮.txt'), 'utf8');

function section(source, start, end) {
    const a = source.indexOf(start);
    const b = source.indexOf(end, a + start.length);
    assert.ok(a >= 0 && b > a, `Boundary not found: ${start} .. ${end}`);
    return source.slice(a, b);
}

function parseHexRgb(hex) {
    const clean = hex.replace('#', '');
    return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16)
    ];
}

function linearize(c) {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(rgb) {
    return 0.2126 * linearize(rgb[0]) + 0.7152 * linearize(rgb[1]) + 0.0722 * linearize(rgb[2]);
}

function contrastRatio(hexA, hexB) {
    const l1 = luminance(parseHexRgb(hexA));
    const l2 = luminance(parseHexRgb(hexB));
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test('Vocab Highlight Color Helpers: normalization & WCAG >= 4.5 contrast across options.js, content.js, and userscript', () => {
    const optionsHelpers = section(optionsJs, 'const DEFAULT_CONFIG =', "document.addEventListener('DOMContentLoaded'");
    const contentHelpers = section(contentJs, '// ================= 皮肤状态与归一化 =================', '// ================= 注入主页面高亮 CSS =================');
    const userHelpers = section(userscript, '// ================= 皮肤状态与归一化 =================', '// ================= 注入主页面高亮 CSS =================');

    const sources = [
        ['options.js', optionsHelpers, {}],
        ['content.js', contentHelpers, { GM_getValue: (_k, d) => d, window: { matchMedia: () => ({ matches: false, addEventListener() {} }) } }],
        ['userscript', userHelpers, { GM_getValue: (_k, d) => d, window: { matchMedia: () => ({ matches: false, addEventListener() {} }) } }]
    ];

    const sampleColors = ['#FEF3C7', '#F59E0B', '#3B82F6', '#10B981', '#EC4899', '#8B5CF6', '#111827', '#FFFFFF'];

    for (const [label, snippet, globals] of sources) {
        const ctx = vm.createContext(globals);
        vm.runInContext(
            `${snippet}\nthis.__exports = { VOCAB_HIGHLIGHT_PRESETS, normalizeVocabHighlightColor, buildVocabHighlightPalette };`,
            ctx
        );
        const { VOCAB_HIGHLIGHT_PRESETS, normalizeVocabHighlightColor, buildVocabHighlightPalette } = ctx.__exports;

        assert.ok(Array.isArray(VOCAB_HIGHLIGHT_PRESETS) && VOCAB_HIGHLIGHT_PRESETS.length >= 6, `${label}: presets must be defined`);
        assert.equal(VOCAB_HIGHLIGHT_PRESETS[0].id, 'theme', `${label}: first preset must be theme`);

        assert.equal(normalizeVocabHighlightColor(undefined), 'theme');
        assert.equal(normalizeVocabHighlightColor(''), 'theme');
        assert.equal(normalizeVocabHighlightColor('theme'), 'theme');
        assert.equal(normalizeVocabHighlightColor('default'), 'theme');
        assert.equal(normalizeVocabHighlightColor('invalid'), 'theme');
        assert.equal(normalizeVocabHighlightColor('#abc'), '#AABBCC');
        assert.equal(normalizeVocabHighlightColor('3b82f6'), '#3B82F6');
        assert.equal(normalizeVocabHighlightColor('  #ec4899  '), '#EC4899');

        assert.equal(buildVocabHighlightPalette('theme', false), null);
        assert.equal(buildVocabHighlightPalette('invalid', true), null);

        for (const color of sampleColors) {
            for (const isDark of [false, true]) {
                const pal = buildVocabHighlightPalette(color, isDark);
                assert.ok(pal, `${label}: palette must build for ${color}`);
                assert.match(pal.shadow, /^inset 0 0 0 1px /, `${label}: must use inset box-shadow`);
                const hexStops = pal.bg.match(/#[0-9a-fA-F]{6}/g) || [];
                assert.equal(hexStops.length, 2, `${label}: gradient must include 2 hex stops`);
                for (const bgHex of hexStops) {
                    const ratio = contrastRatio(pal.text, bgHex);
                    assert.ok(ratio >= 4.5, `${label} (${color}, dark=${isDark}): text ${pal.text} vs bg ${bgHex} ratio=${ratio.toFixed(2)} must be >= 4.5`);
                }
            }
        }
    }
});

test('Vocab Highlight Color Options UI: presets, native color picker, hex input, reset & live preview', () => {
    assert.match(optionsHtml, /id="vocab-highlight-color-group"/);
    assert.match(optionsHtml, /id="vocab-highlight-swatches"[^>]*role="radiogroup"/);
    assert.match(optionsHtml, /type="color"[^>]*id="vocab-highlight-color-picker"/);
    assert.match(optionsHtml, /id="vocab-highlight-hex-input"/);
    assert.match(optionsHtml, /id="btn-reset-highlight-color"/);
    assert.match(optionsCss, /\.hl-color-picker/);
    assert.match(optionsCss, /\.preview-vocab-hl/);
    assert.match(monoCss, /#vocab-highlight-color-group/);
    assert.match(optionsJs, /lexipro_vocab_highlight_color:\s*'theme'/);
    assert.match(optionsJs, /class="preview-vocab-hl"/);
    assert.match(optionsJs, /changes\.lexipro_vocab_highlight_color/);
});

test('Vocab Highlight Color Runtime, Toolbar Popup & Userscript: CSS override, popup controls, control center & hot reload', () => {
    for (const [label, source] of [['content.js', contentJs], ['划词翻译+生词高亮.txt', userscript]]) {
        assert.match(
            source,
            /html\[data-lexipro-skin\]\[data-lexipro-theme\]\[data-lexipro-highlight-custom="true"\]\s*\.\$\{CONFIG\.highlightClass\}\s*\{[\s\S]*?var\(--pt-vocab-hl-bg\)[\s\S]*?border:\s*none\s*!important;[\s\S]*?box-shadow:\s*var\(--pt-vocab-hl-shadow\)\s*!important;/,
            `${label}: must apply custom highlight CSS variables with inset shadow and zero border`
        );
        assert.match(source, /function applyVocabHighlightColor\(/, `${label}: must define applyVocabHighlightColor`);
        assert.doesNotMatch(source, /id="imt-highlight-color-picker"/, `${label}: inline tooltip settings must omit highlight color picker`);
        assert.doesNotMatch(source, /id="imt-highlight-color-swatches"/, `${label}: inline tooltip settings must omit highlight color swatches`);
        assert.match(source, /key === 'lexipro_vocab_highlight_color'/, `${label}: must hot-reload lexipro_vocab_highlight_color`);
    }

    assert.match(popupHtml, /id="quick-highlight-color-swatches"[^>]*role="radiogroup"/);
    assert.match(popupHtml, /id="quick-highlight-color-picker"/);
    assert.match(popupJs, /lexipro_vocab_highlight_color/);

    assert.match(controlCenterJs, /id="us-cc-highlight-picker"/);
    assert.match(controlCenterJs, /id="us-cc-highlight-hex"/);
    assert.match(controlCenterJs, /id="us-cc-highlight-preview"/);
    assert.match(controlCenterJs, /setStorageAndSync\('lexipro_vocab_highlight_color'/);
    assert.match(userscript, /id="us-cc-highlight-picker"/);
});

test('Workbench InputPanel: paste button updates query and immediately triggers translation', () => {
    assert.match(inputPanelJsx, /const handlePaste = async \(\) => \{[\s\S]*?onChangeQuery\(nextText\);[\s\S]*?onTranslate\?\.\(nextText\);/);
});

test('Branding Guard: Highlight color files contain zero unauthorized legacy two-word branding', () => {
    for (const [label, text] of [
        ['options.html', optionsHtml],
        ['options.css', optionsCss],
        ['assets/mono.css', monoCss],
        ['options.js', optionsJs],
        ['content.js', contentJs],
        ['userscript/control-center.js', controlCenterJs],
        ['划词翻译+生词高亮.txt', userscript]
    ]) {
        assert.doesNotMatch(text, new RegExp(['Lexi', 'Pro'].join('\\s*')), `${label} must not contain legacy branding`);
    }
});
