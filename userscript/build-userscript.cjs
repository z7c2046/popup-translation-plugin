const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const extDir = path.join(rootDir, 'Popup Translator Extension');
const contentJsPath = path.join(extDir, 'content.js');
const manifestPath = path.join(extDir, 'manifest.json');
const controlCenterPath = path.join(__dirname, 'control-center.js');
const userScriptPath = path.join(rootDir, '划词翻译+生词高亮.txt');

function buildUserscript() {
  const contentJs = fs.readFileSync(contentJsPath, 'utf8').replace(/\r\n/g, '\n');
  const controlCenterJs = fs.readFileSync(controlCenterPath, 'utf8').replace(/\r\n/g, '\n').trim();
  const brand = fs.readFileSync(path.join(extDir, 'icons/icon128.png')).toString('base64');
  const palette = fs.readFileSync(path.join(extDir, 'assets/mono-palette.css'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const version = manifest.version || '4.13.0';

  const marker = '迁移旧版服务商配置（若之前选了已被移除的智谱，自动重置为硅基流动）';
  const markerIndex = contentJs.indexOf(marker);
  if (markerIndex === -1) {
    console.error('Marker not found in content.js!');
    process.exit(1);
  }

  let cFromMarker = contentJs.slice(markerIndex);
  const tailMatch = cFromMarker.lastIndexOf('init();');
  if (tailMatch !== -1) {
    cFromMarker = cFromMarker.slice(0, tailMatch + 'init();'.length);
  }

  const header = `// ==UserScript==
// @name         Popup Translation - AI 划词翻译与生词高亮
// @namespace    http://tampermonkey.net/
// @version      ${version}
// @description  完整未压缩单文件油猴版，最大限度还原 Chrome 扩展全部能力。支持划词双语词典（英/日/中）、全页沉浸式翻译、本地生词本管理与 CSV 导出、Notion 增量同步、全功能控制设置中心及 Tampermonkey 菜单栏快捷入口。
// @author       Popup Translation Contributors
// @match        *://*/*
// @noframes
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_registerMenuCommand
// @connect      api.siliconflow.cn
// @connect      kimi.moonshot.cn
// @connect      dict.youdao.com
// @connect      speech.platform.bing.com
// @connect      api.notion.com
// @connect      127.0.0.1
// @connect      localhost
// ==/UserScript==

(function() {
    'use strict';

// 阻止脚本在 iframe 内部（如 Arkose Labs 验证码、reCAPTCHA、支付框等）加载
    if (window.top !== window.self) {
        return;
    }

    const brandUrl = 'data:image/png;base64,${brand}';
    GM_addStyle(${JSON.stringify(palette)});

    // `;

  const splitPoint = cFromMarker.lastIndexOf('init();');
  const beforeInit = cFromMarker.slice(0, splitPoint);
  const afterInit = cFromMarker.slice(splitPoint);

  const newUserScript = `${header}${beforeInit}\n${controlCenterJs}\n\n    ${afterInit}\n\n})();\n`;
  fs.writeFileSync(userScriptPath, newUserScript, 'utf8');

  try {
    new Function(newUserScript);
    console.log(`✅ Successfully built 划词翻译+生词高亮.txt (v${version}, syntax valid)!`);
  } catch (e) {
    console.error('❌ Syntax check failed on built userscript:', e);
    process.exit(1);
  }
}

buildUserscript();
