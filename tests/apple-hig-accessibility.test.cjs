const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.resolve(__dirname, '..');
const extDir = path.join(rootDir, 'Popup Translator Extension');
const wbSrcDir = path.join(rootDir, 'translator-workbench', 'src');

const variablesCss = fs.readFileSync(path.join(wbSrcDir, 'styles', 'variables.css'), 'utf8');
const componentsCss = fs.readFileSync(path.join(wbSrcDir, 'styles', 'components.css'), 'utf8');
const popupHtml = fs.readFileSync(path.join(extDir, 'popup.html'), 'utf8');
const popupCss = fs.readFileSync(path.join(extDir, 'popup.css'), 'utf8');
const optionsCss = fs.readFileSync(path.join(extDir, 'options.css'), 'utf8');
const monoCss = fs.readFileSync(path.join(extDir, 'assets', 'mono.css'), 'utf8');
const contentJs = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
const controlCenterJs = fs.readFileSync(path.join(rootDir, 'userscript', 'control-center.js'), 'utf8');
const settingsModalJsx = fs.readFileSync(path.join(wbSrcDir, 'components', 'SettingsModal.jsx'), 'utf8');
const imtSpeakerJsx = fs.readFileSync(path.join(wbSrcDir, 'components', 'ImtSpeaker.jsx'), 'utf8');
const headerJsx = fs.readFileSync(path.join(wbSrcDir, 'components', 'Header.jsx'), 'utf8');
const resultPanelJsx = fs.readFileSync(path.join(wbSrcDir, 'components', 'ResultPanel.jsx'), 'utf8');
const toastJsx = fs.readFileSync(path.join(wbSrcDir, 'components', 'Toast.jsx'), 'utf8');

function parseColor(color) {
  const c = color.trim();
  if (c.startsWith('#')) {
    let h = c.slice(1);
    if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = c.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  throw new Error(`Unsupported color format: ${color}`);
}

function relativeLuminance([r, g, b]) {
  const chan = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(parseColor(fg));
  const l2 = relativeLuminance(parseColor(bg));
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function extractCssBlock(source, selector) {
  const idx = source.indexOf(selector);
  assert.ok(idx !== -1, `CSS selector not found: ${selector}`);
  const open = source.indexOf('{', idx);
  const close = source.indexOf('}', open);
  return source.slice(open + 1, close);
}

function getVar(block, name) {
  const m = block.match(new RegExp(`${name}\\s*:\\s*([^;]+);`));
  assert.ok(m, `CSS variable ${name} not found in block`);
  return m[1].trim();
}

test('WCAG AA Contrast: translator-workbench variables pass >= 4.5:1 across all 4 skin x theme matrices', () => {
  const blocks = [
    ['Modern Light', ':root[data-skin="modern"][data-theme="light"]'],
    ['Modern Dark', ':root[data-skin="modern"][data-theme="dark"]'],
    ['Animal Light', ':root[data-skin="animal-island"]'],
    ['Animal Dark', ':root[data-skin="animal-island"][data-theme="dark"]']
  ];

  for (const [label, selector] of blocks) {
    const blk = extractCssBlock(variablesCss, selector);
    const cardBg = getVar(blk, '--card-bg');
    const inputBg = getVar(blk, '--input-bg');
    const textPrimary = getVar(blk, '--text-primary');
    const textMuted = getVar(blk, '--text-muted');
    const badgeBg = getVar(blk, '--dict-badge-bg');
    const badgeColor = getVar(blk, '--dict-badge-color');

    assert.ok(contrastRatio(textPrimary, cardBg) >= 4.5, `${label} primary text on cardBg must be >= 4.5:1`);
    assert.ok(contrastRatio(textMuted, cardBg) >= 4.5, `${label} muted text on cardBg must be >= 4.5:1`);
    assert.ok(contrastRatio(textMuted, inputBg) >= 4.5, `${label} muted text on inputBg must be >= 4.5:1`);
    assert.ok(contrastRatio(badgeColor, badgeBg) >= 4.5, `${label} dict badge text must be >= 4.5:1`);
  }

  // Modern Light semantic status pairs
  const modLight = extractCssBlock(variablesCss, ':root[data-skin="modern"][data-theme="light"]');
  assert.ok(contrastRatio(getVar(modLight, '--success-text'), getVar(modLight, '--success-bg')) >= 4.5);
  assert.ok(contrastRatio(getVar(modLight, '--error-text'), getVar(modLight, '--error-bg')) >= 4.5);

  // Animal Island Light semantic & active tab contrast
  const aniLight = extractCssBlock(variablesCss, ':root[data-skin="animal-island"]');
  assert.ok(contrastRatio(getVar(aniLight, '--success-text'), getVar(aniLight, '--card-bg')) >= 4.5);
  assert.ok(contrastRatio(getVar(aniLight, '--error-text'), getVar(aniLight, '--card-bg')) >= 4.5);
  assert.ok(contrastRatio('#FFFFFF', getVar(aniLight, '--tab-active-bg')) >= 4.5);
});

test('WCAG AA Contrast: popup.css and userscript/control-center.js status & muted tokens pass >= 4.5:1', () => {
  const popupRoot = extractCssBlock(popupCss, ':root');
  assert.ok(contrastRatio(getVar(popupRoot, '--lp-text-muted'), getVar(popupRoot, '--lp-bg')) >= 4.5);
  assert.ok(contrastRatio(getVar(popupRoot, '--lp-success'), getVar(popupRoot, '--lp-success-bg')) >= 4.5);
  assert.ok(contrastRatio(getVar(popupRoot, '--lp-danger'), getVar(popupRoot, '--lp-danger-bg')) >= 4.5);

  const usHost = extractCssBlock(controlCenterJs, ':host {');
  assert.ok(contrastRatio(getVar(usHost, '--us-muted'), getVar(usHost, '--us-card')) >= 4.5);
  assert.ok(contrastRatio('#FFFFFF', getVar(usHost, '--us-primary')) >= 4.5);

  const usAnimal = extractCssBlock(controlCenterJs, ':host([data-skin="animal_island"])');
  assert.ok(contrastRatio(getVar(usAnimal, '--us-muted'), getVar(usAnimal, '--us-card')) >= 4.5);
  assert.ok(contrastRatio('#FFFFFF', getVar(usAnimal, '--us-primary')) >= 4.5);
});

test('Accessibility Media Queries & Keyboard Focus: focus-visible, reduced-motion, and reduced-transparency exist across all UI files', () => {
  for (const [name, src] of [
    ['components.css', componentsCss],
    ['popup.css', popupCss],
    ['options.css', optionsCss],
    ['content.js', contentJs],
    ['control-center.js', controlCenterJs]
  ]) {
    assert.match(src, /:focus-visible/, `${name} must style :focus-visible`);
    assert.match(src, /prefers-reduced-motion:\s*reduce/, `${name} must honor prefers-reduced-motion: reduce`);
  }

  for (const [name, src] of [
    ['components.css', componentsCss],
    ['content.js', contentJs],
    ['control-center.js', controlCenterJs]
  ]) {
    assert.match(src, /prefers-reduced-transparency:\s*reduce/, `${name} must honor prefers-reduced-transparency: reduce`);
  }

  // Content container .app-container must not apply content-layer backdrop-filter
  assert.doesNotMatch(componentsCss, /\.app-container\s*\{[^}]*backdrop-filter/, '.app-container must not use backdrop-filter on the content layer');
  // Infinite leafWiggle distraction animation must be removed
  assert.doesNotMatch(componentsCss, /@keyframes\s+leafWiggle/, 'leafWiggle infinite animation should be removed');
});

test('Semantic ARIA & Interaction Control: SettingsModal, ImtSpeaker, Header, ResultPanel, Toast, and popup.html', () => {
  // SettingsModal dialog semantics, Escape key, and explicit <label htmlFor>
  assert.match(settingsModalJsx, /role="dialog"/);
  assert.match(settingsModalJsx, /aria-modal="true"/);
  assert.match(settingsModalJsx, /e\.key === 'Escape'/);
  const labelTags = settingsModalJsx.match(/<label\b[^>]*>/g) || [];
  assert.ok(labelTags.length >= 8, 'SettingsModal should have form labels');
  for (const tag of labelTags) {
    assert.match(tag, /htmlFor="/, `Every label in SettingsModal must bind htmlFor: ${tag}`);
  }

  // ImtSpeaker must NOT autoplay on mouse hover, must be a <button>, and support stopping
  assert.doesNotMatch(imtSpeakerJsx, /onMouseEnter/, 'ImtSpeaker must not autoplay audio on hover');
  assert.match(imtSpeakerJsx, /<button[\s\S]*aria-pressed=\{isPlaying\}/);
  assert.match(imtSpeakerJsx, /stopWordAudio/);

  // Header provider banner must be a real button and not clutter top bar with emoji toggles
  assert.match(headerJsx, /<button[\s\S]*className="provider-banner"/);
  assert.doesNotMatch(headerJsx, /Toggle Skin/);
  assert.doesNotMatch(headerJsx, /Toggle Theme/);

  // ResultPanel respects reduced-motion, exposes retry & skip button & AI disclaimer
  assert.match(resultPanelJsx, /prefers-reduced-motion: reduce/);
  assert.match(resultPanelJsx, /className="typing-skip-btn"/);
  assert.match(resultPanelJsx, /className="ai-disclaimer-footer"/);
  assert.match(resultPanelJsx, /aria-label="重新生成译文"/);

  // Toast distinguishes status vs alert
  assert.match(toastJsx, /role=\{isError \? 'alert' : 'status'\}/);

  // popup.html checkboxes linked to visible titles
  assert.match(popupHtml, /id="quick-exclude-check"[^>]*aria-labelledby="label-quick-exclude"/);
  assert.match(popupHtml, /id="quick-auto-check"[^>]*aria-labelledby="label-quick-auto"/);
});

test('Apple HIG Audit Fixes: options.css, content.js & popup.css meet >= 4.5:1 contrast, >= 12px type floor, >= 28px swatch targets & consistent labels', () => {
  // options.css Modern Light contrast pairs
  assert.ok(contrastRatio('#166534', '#DCFCE7') >= 4.5, 'options.css local-service-title #166534 on #DCFCE7 must pass >= 4.5:1');
  assert.match(optionsCss, /body\[data-skin="modern"\]\s*\.local-service-title,\s*body\[data-skin="modern"\]\s*\.local-sub-label\s*\{\s*color:\s*#166534;/);
  assert.ok(contrastRatio('#1D4ED8', '#EEF5FF') >= 4.5);
  assert.match(optionsCss, /body\[data-skin="modern"\]\[data-theme="light"\]\s*\.nav-item\.is-active\s*\{[\s\S]*?color:\s*#1D4ED8;/);

  // options.css Animal Island Light contrast pairs
  assert.ok(contrastRatio('#6B5B47', '#fffdf7') >= 4.5);
  assert.ok(contrastRatio('#096D67', '#e8faf5') >= 4.5);
  assert.match(optionsCss, /body\[data-skin="animal_island"\]\s*\.nav-item\.is-active\s*\{[\s\S]*?color:\s*#096D67;/);
  assert.doesNotMatch(optionsCss, /color:\s*#9b8567;/, 'options.css must not use low-contrast #9b8567 text');

  // Responsive wrap & minimum type size
  assert.match(optionsCss, /\.card-title-row\s*\{[\s\S]*?flex-wrap:\s*wrap;/);
  assert.doesNotMatch(popupCss, /font-size:\s*(10(\.5)?|11)px/, 'popup.css must avoid sub-12px font sizes');
  assert.match(optionsCss, /\.version-pill\s*\{[\s\S]*?font-size:\s*12px;/);

  // content.js Animal Island & Modern Shadow DOM accessible tokens + 28px swatches
  const aiHost = extractCssBlock(contentJs, ':host {');
  assert.ok(contrastRatio(getVar(aiHost, '--aiu-text-soft'), getVar(aiHost, '--aiu-card')) >= 4.5);
  assert.ok(contrastRatio('#FFFFFF', getVar(aiHost, '--aiu-primary')) >= 4.5);
  assert.match(contentJs, /\.imt-hl-swatch\s*\{[\s\S]*?width:\s*28px;[\s\S]*?height:\s*28px;[\s\S]*?font-size:\s*12px;/);
  assert.match(contentJs, /:host\(\[data-skin="mono"\]\)\s*\.imt-pinned\s*\{\s*color:\s*var\(--pt-on-strong\)\s*!important;\s*\}/);
  assert.doesNotMatch(contentJs, /:host\(\[data-skin="mono"\]\)\s*#imt-tooltip::after\s*\{\s*display:\s*none;/, 'mono skin must preserve the header green leaf accent (#imt-tooltip::after)');
  assert.match(contentJs, /:host\(\[data-skin="mono"\]\)\s*#imt-tooltip::after,\s*:host\(\[data-skin="mono"\]\)\s*\.imt-word-title::before\s*\{[^}]*#31B869/, 'mono skin must keep green leaf accents on header and word title');
  assert.doesNotMatch(contentJs, /\.lexipro-site-spinner\s*\{\s*filter:\s*grayscale\(1\)/, 'mono skin must not apply grayscale(1) filter to the FAB hourglass spinner');
  assert.match(monoCss, /body\[data-skin="mono"\]\s*:is\(\.primary-btn,\s*\.btn-primary\)[^}]*border-bottom-width:\s*3px;[^}]*box-shadow:\s*0 3px 0 var\(--pt-strong-lip\)/, 'mono buttons must preserve tactile 3D bottom lip');
  assert.match(contentJs, /:host\(\[data-skin="mono"\]\)\s*\.imt-phonetic\s*\{[^}]*background:\s*#EEF5FF;[^}]*color:\s*#1D4ED8;/, 'mono AI dictionary phonetic pill must follow modern blue palette');
  assert.match(contentJs, /:host\(\[data-skin="mono"\]\)\s*\.imt-pos\s*\{[^}]*#2563EB/, 'mono AI dictionary POS pill must follow modern blue palette');
  assert.match(contentJs, /:host\(\[data-skin="mono"\]\)\s*\.imt-speaker[^}]*#95B6F9/, 'mono AI dictionary speaker button must follow modern blue tactile styling');
  assert.match(contentJs, /:host\(\[data-skin="mono"\]\[data-theme="light"\]\)\s*#imt-star-btn:hover[\s\S]*?#fef3c7/, 'mono star favorited highlight must follow modern yellow palette');

  // Unified terminology across SettingsModal, DesktopTips, control-center, and content.js
  assert.doesNotMatch(settingsModalJsx, /动森小岛物语/);
  assert.match(settingsModalJsx, /label:\s*'动森经典'/);
  assert.match(settingsModalJsx, /label:\s*'现代极简'/);
  assert.match(settingsModalJsx, /label:\s*'黑白极简'/);
  assert.match(controlCenterJs, /value="replace"[^>]*>中文阅读</);
  assert.match(controlCenterJs, /value="card"[^>]*>译文卡片</);
  assert.match(controlCenterJs, /value="animal_island"[^>]*>动森经典</);
});

test('Cross-Platform Typography (Windows + macOS): unified font stacks & consistent Windows font-weight hierarchy', () => {
  for (const [name, src] of [
    ['popup.css', popupCss],
    ['options.css', optionsCss],
    ['variables.css', variablesCss],
    ['content.js', contentJs],
    ['control-center.js', controlCenterJs]
  ]) {
    assert.match(src, /"Microsoft YaHei UI"|'Microsoft YaHei UI'/, `${name} must include Windows Microsoft YaHei UI fallback`);
    assert.match(src, /"Microsoft YaHei"|'Microsoft YaHei'/, `${name} must include Windows Microsoft YaHei fallback`);
    assert.match(src, /"PingFang SC"|'PingFang SC'/, `${name} must include macOS PingFang SC fallback`);
    assert.match(src, /"Segoe UI"|'Segoe UI'/, `${name} must include Windows Segoe UI fallback`);
  }

  // Mono skin must not drop Windows fallbacks in content.js or variables.css
  const wbMono = extractCssBlock(variablesCss, ':root[data-skin="mono"]');
  assert.match(wbMono, /"Microsoft YaHei UI"/, 'workbench mono skin must include Windows font fallback');
  assert.match(contentJs, /:host\(\[data-skin="mono"\]\)\s*\{[^}]*--aiu-font:[^;]*(?:"Microsoft YaHei UI"|'Microsoft YaHei UI')/, 'content.js mono skin must include Windows font fallback');

  // Popup secondary badges/headings & mono sidebar nav must not snap to 700 bold on Windows
  assert.match(popupCss, /\.badge\s*\{[^}]*font-weight:\s*500;/);
  assert.match(popupCss, /\.section-heading\s*\{[^}]*font-weight:\s*500;/);
  assert.match(monoCss, /body\[data-skin="mono"\]\s*\.nav-item\s*\{\s*font-weight:\s*500;/);
  assert.match(monoCss, /body\[data-skin="mono"\]\s*\.nav-item\.is-active\s*\{[^}]*font-weight:\s*600;/);
  assert.doesNotMatch(monoCss, /font-weight:\s*650;/, 'mono.css must avoid non-standard 650 font-weight');

  // Local bundled Noto Sans SC (400/500/700) & Nunito (500/700/900) for Windows true Medium 500 weight
  const fontsCss = fs.readFileSync(path.join(extDir, 'assets', 'fonts.css'), 'utf8');
  assert.match(popupCss, /@import\s+"\.\/assets\/fonts\.css";/);
  assert.match(optionsCss, /@import\s+"\.\/assets\/fonts\.css";/);
  for (const w of ['400', '500', '700']) {
    assert.ok(fs.existsSync(path.join(extDir, 'assets', 'fonts', `noto-sans-sc-sc-${w}.woff2`)), `noto-sans-sc-sc-${w}.woff2 must exist`);
    assert.ok(fs.existsSync(path.join(extDir, 'assets', 'fonts', `noto-sans-sc-latin-${w}.woff2`)), `noto-sans-sc-latin-${w}.woff2 must exist`);
    assert.match(fontsCss, new RegExp(`font-weight:\\s*${w};`));
  }
});
