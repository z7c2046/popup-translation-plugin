# Popup Translator Extension (Chrome MV3 发布包)

本目录为可直接通过 Chrome `chrome://extensions/` **「加载已解压的扩展程序」** 导入使用的 Manifest V3 完整扩展包。

> 完整目录结构大纲、构建脚本、双端功能对照与详细更新说明请查看仓库根目录的 **[README.md](../README.md)**。

## 文件清单说明

- `manifest.json`：MV3 扩展清单与权限/规则集声明。
- `background.js`：后台 Service Worker（跨域 LLM 代理、Edge Neural TTS & Offscreen 调度）。
- `content.js`：注入目标网页的内容脚本（划词/点词胶囊、生词高亮与全页沉浸式双语翻译）。
- `popup.html` / `popup.css` / `popup.js`：工具栏弹窗控制面板（内含 AI 工作台入口与分体沉浸式按钮）。
- `options.html` / `options.css` / `options.js`：后台全局设置中心与本地生词本 CSV 管理页面。
- `offscreen.html` / `offscreen.js`：MV3 Offscreen 后台音频宿主。
- `lib/edge-tts-client.js` & `rules.json`：微软 Edge 在线神经语音 WebSocket 协议客户端与 DNR 请求头规则。
- `translator/`：内置 AI 翻译工作台静态打包产物（源码位于 [../translator-workbench/](../translator-workbench/)）。
- `icons/` & `assets/`：品牌图标与动森小岛场景壁纸资源。
