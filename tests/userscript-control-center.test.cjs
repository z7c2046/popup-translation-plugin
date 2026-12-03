const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const userscriptPath = path.join(rootDir, '划词翻译+生词高亮.txt');
const controlCenterPath = path.join(rootDir, 'userscript', 'control-center.js');
const builderPath = path.join(rootDir, 'userscript', 'build-userscript.cjs');

const userscript = fs.readFileSync(userscriptPath, 'utf8');
const controlCenter = fs.readFileSync(controlCenterPath, 'utf8');
const builder = fs.readFileSync(builderPath, 'utf8');

test('Userscript Parity: standalone 划词翻译+生词高亮.txt includes GM_registerMenuCommand & full Shadow DOM Control Center', () => {
    // Metadata & builder wiring
    assert.match(userscript, /\/\/\s*@grant\s+GM_registerMenuCommand/, 'Userscript header must grant GM_registerMenuCommand');
    assert.match(userscript, /\/\/\s*@connect\s+speech\.platform\.bing\.com/, 'Userscript header must connect speech.platform.bing.com');
    assert.match(builder, /Popup Translator Extension/, 'userscript builder must read source from Popup Translator Extension');
    assert.match(builder, /control-center\.js/, 'userscript builder must inject userscript/control-center.js');

    // Menu commands & full 5-tab panel parity
    assert.match(controlCenter, /GM_registerMenuCommand\('🎛️ 打开控制与设置中心'/, 'control-center must register main control center menu command');
    assert.match(controlCenter, /GM_registerMenuCommand\('🌐 开启 \/ 退出当前网站沉浸式翻译'/, 'control-center must register immersion toggle menu command');
    assert.match(controlCenter, /GM_registerMenuCommand\('🚫 排除 \/ 恢复当前网站生词高亮'/, 'control-center must register exclusion toggle menu command');
    assert.match(controlCenter, /GM_registerMenuCommand\('📖 生词本管理与导出 CSV'/, 'control-center must register vocab CSV menu command');

    for (const featureId of [
        'us-cc-enable-immersion',
        'us-cc-translate-all',
        'us-cc-exit-immersion',
        'us-cc-quick-exclude',
        'us-cc-quick-auto',
        'us-cc-display-style',
        'us-cc-skin',
        'us-cc-color-mode',
        'us-cc-trigger-mode',
        'us-cc-cn-mode',
        'us-cc-tts-engine',
        'us-cc-save-sites',
        'us-cc-test-sf',
        'us-cc-export-csv',
        'us-cc-vocab-search'
    ]) {
        assert.ok(controlCenter.includes(featureId), `control-center must include control #${featureId}`);
        assert.ok(userscript.includes(featureId), `built userscript must include control #${featureId}`);
    }

    assert.match(userscript, /window\.__lexipro_open_control_center\s*=\s*openUserscriptControlCenter/, 'userscript must expose __lexipro_open_control_center');
    assert.match(userscript, /\\uFEFF/, 'userscript CSV exporter must include UTF-8 BOM');
    assert.doesNotMatch(controlCenter, /Lexi\s*Pro/, 'control-center must contain zero legacy branding');
});
