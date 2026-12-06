# Popup Translator Extension

集 **Chrome Extension (Manifest V3)**、**内置独立 AI 翻译工作台 (`translator-workbench`)** 与 **单文件全功能油猴脚本 (`划词翻译+生词高亮.txt`)** 于一体的双语阅读、划词词典、全页沉浸式翻译与生词管理体系。

在扩展弹窗的「显示与外观 → 界面视觉皮肤」可选择「黑白极简」。这套外观使用黑白纯色、细分隔线和灰阶控件，可在「阅读与外观」中切换浅色、深色或跟随系统，与「现代极简」共用明暗偏好。[查看明暗外观对照](docs/mono-preview.png)

---

## 目录架构大纲

```text
Popup Translator Extension/            # Chrome 扩展完整可加载发布包（开发者模式直接加载此目录）
├── manifest.json                      # MV3 清单（权限、Service Worker、DNR 规则、图标与入口页）
├── background.js                      # 后台代理（LLM 跨域请求、Edge TTS / Offscreen 调度、设置页拉起）
├── content.js                         # 网页注入核心（划词查词、生词高亮、单字胶囊、全页沉浸式双语翻译）
├── popup.html / popup.css / popup.js  # 工具栏弹窗（工作台直达、当前站点沉浸式开关、快捷开关与皮肤同步）
├── options.html / options.css / options.js # 全局设置中心（划词/语音/站点规则/AI 引擎/本地生词本管理与 CSV）
├── offscreen.html / offscreen.js      # MV3 Offscreen 音频宿主（绕过网页 CSP 播放微软神经语音与本地 TTS）
├── lib/edge-tts-client.js             # 微软 Edge Neural TTS WebSocket 客户端（Sec-MS-GEC v2 鉴权）
├── rules.json                         # DNR 请求头改写规则（支持 Chrome 原生直连 Edge TTS 接口）
├── icons/ & assets/                   # 品牌多分辨率矢量导出图标与动森小岛壁纸资源
└── translator/                        # 内置 AI 翻译工作台静态编译产物（由 translator-workbench 构建输出）

translator-workbench/                  # 内置 AI 翻译工作台源码工程（React + Vite）
├── vite.config.js                     # Vite 构建配置（输出至 ../Popup Translator Extension/translator）
├── index.html                         # MV3 CSP 合规页面骨架
├── src/                               # 工作台源码（App、组件库、Edge TTS / Notion / LLM 直连服务与主题 Token）
└── api/                               # Serverless 代理示例（可选独立网页部署用）

userscript/                            # 油猴单文件版增强源码与合成器
├── control-center.js                  # 油猴专属 Shadow DOM 控制与设置中心 + GM_registerMenuCommand 菜单
└── build-userscript.cjs               # 自动将扩展核心引擎 + 控制中心合成为根目录下 划词翻译+生词高亮.txt

划词翻译+生词高亮.txt                  # 【成品入口】单文件油猴脚本（Windows 下可直接记事本/编辑器打开全选复制）

scripts/
├── sync-userscript.cjs                # 兼容别名脚本（调用 userscript/build-userscript.cjs）
└── local-tts-service/                 # 可选本地 Kokoro ONNX 高保真语音服务源码

tests/                                 # Node Test Runner 自动化回归测试套件（77 项全量用例）
docs/                                  # 架构蓝图文档与历史审计记录
```

---

## 扩展版 vs 油猴版功能还原矩阵

`划词翻译+生词高亮.txt` 以单文件形态最大程度还原了 Chrome 扩展版的全部核心能力：

| 功能模块 | Chrome 扩展 (`Popup Translator Extension/`) | 油猴版 (`划词翻译+生词高亮.txt`) |
| :--- | :--- | :--- |
| 划词查词 / 单字点击胶囊 / AI 深度英日词典 | 原生支持（Shadow DOM） | **100% 同步一致** |
| 全页沉浸式双语翻译（替译 / 对照 / 卡片） | 原生支持 + 右下角紧凑悬浮入口 | **100% 同步一致** |
| 站点管理与当前网页快速控制 | 工具栏 `popup.html` | **Tampermonkey 菜单 + Shadow DOM 控制中心「当前网站」标签** |
| 划词模式 / 中文过滤 / 语音 / 三大网站名单 / AI 凭证 | 全局 `options.html` | **Shadow DOM 控制中心「划词与语音 / 站点规则 / AI 引擎」标签** |
| 本地生词本管理 / 搜索 / 删除 / UTF-8 CSV 导出 | `options.html` 生词本面板 | **Shadow DOM 控制中心「生词本」标签（含朗读与 CSV 导出）** |
| Notion 云端双向同步与本地优先降级 | 支持 | **100% 同步一致** |
| AI 输入翻译工作台（独立整段输入框） | 内置 `translator/index.html` 一键跳转 | —（单页面输入翻译建议使用 Chrome 扩展内置工作台） |
| 语音朗读（微软神经语音 / 有道 / 本地 Kokoro） | Background + Offscreen + DNR 直连 | Edge 浏览器优先自然语音，Chrome 自动经 `GM_xmlhttpRequest` 回退有道/本地服务 |

---

## 快速安装与日常使用

### 1. 安装 Chrome 扩展版
1. 打开 Chrome 浏览器，访问 `chrome://extensions/` 并开启右上角 **「开发者模式」**；
2. 点击 **「加载已解压的扩展程序」**，选择本仓库下的 **`Popup Translator Extension/`** 目录；
3. 点击扩展图标或进入设置中心，配置 SiliconFlow API Key 或 Kimi Token（可选填 Notion 数据库）即可使用。

### 2. 安装单文件油猴版
1. 在浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)（或 Violentmonkey）；
2. 直接双击或使用任意编辑器打开根目录下的 **[划词翻译+生词高亮.txt](./划词翻译+生词高亮.txt)**，全选复制后在 Tampermonkey 中新建脚本并粘贴保存；
3. 点击浏览器右上角 Tampermonkey 图标，即可看到快捷菜单：
   - `🎛️ 打开控制与设置中心`
   - `🌐 开启 / 退出当前网站沉浸式翻译`
   - `🚫 排除 / 恢复当前网站生词高亮`
   - `📖 生词本管理与导出 CSV`

---

## 开发构建与测试命令

```bash
# 重新构建内置 AI 翻译工作台并输出到 Popup Translator Extension/translator/
npm run build:workbench

# 根据最新扩展核心引擎 + userscript/control-center.js 重新生成 划词翻译+生词高亮.txt
npm run build:userscript

# 一键全量构建工作台与油猴脚本
npm run build:all

# 运行全部 77 项自动化回归测试
npm test
```

---

## 近期核心版本更新（v4.13.0）

- **全仓规范化重组**：统一划分 `Popup Translator Extension/`、`translator-workbench/`、`userscript/`、`scripts/`、`tests/` 与 `docs/`，补全根目录构建与测试命令。
- **油猴完整能力对齐**：为单文件 `划词翻译+生词高亮.txt` 新增 `GM_registerMenuCommand` 菜单与 Shadow DOM 5 标签页控制设置中心（涵盖当前站点快捷切换、划词策略、三大站点名单、SiliconFlow/Kimi 连通性测试、本地生词本检索/朗读/删除与 UTF-8 CSV 导出）。
- **AI 翻译工作台集成与视觉升级**：内置 `translator-workbench` 脱离外网后端独立运行，支持主题/皮肤所见即所得即时切换；重构品牌矢量 Logo 与 `Color System Visual Guide` 亮暗配色；修复暗黑模式控件边框/层级对比度不足及设置页长列表水平晃动问题。
- **微软 Edge Neural TTS & 日语词典强化**：新增日语词汇解析（`ja_word`）与英/日双语发音；去除句子翻译结果框多余喇叭与宽幅跳变动画，保持查词框宽度稳定。
- **MV3 设置页跳转拦截修复**：网页划词弹窗引导配置 AI 引擎时，改为通过 Background Service Worker 的 `chrome.tabs.create` 拉起 `options.html#ai`，彻底修复 Chrome `ERR_BLOCKED_BY_CLIENT` 屏蔽报错，并为设置页补充 `hashchange` 动态切换支持。
- **Apple HIG 无障碍与双皮肤精修**：依据 Apple Design Skill 完成全端 WCAG AA 对比度达标（≥ 4.5:1）、键盘焦点与动态减弱支持，明确区分「现代极简」（1px 微边框 + 系统无衬线 + 柔和暗色层级）与「动森小岛」（3D 触感按压 + 高对比 `#0F766E`），取消悬停自动发声并补全 AI 生成取消/重试与免责提示。
- **微软 Edge Neural TTS 低延迟全链路优化**：实现备用 WebSocket 长连接预热、并发去重、120 条 LRU 音频缓存、`kokoro.web.js`（2MB）按需懒加载、Offscreen 5 分钟保活、MediaSource（`audio/mpeg`）边下边播以及查词/悬停静默预取。
- **现代主题生词高亮悬停气泡皮肤修复**：为 `#imt-quick-tooltip .imt-island-shape path` 补充基础动森亮色、动森暗色与现代皮肤（深/浅自适应）的 CSS `fill` / `stroke` 规则，并在 Shadow DOM 挂载完成后立即执行 `applyUISkin()`，彻底消除未启用沉浸式悬浮球页面中现代主题下悬停生词偶尔显示动森黄色气泡的问题。
- **黑白极简 (`mono`) 皮肤与全新品牌图标**：新增黑白极简纯色灰阶视觉皮肤（支持浅色/深色/跟随系统），全端同步品牌矢量与单色图标（扩展弹窗、设置页、网页悬浮球、工作台与油猴控制中心），并附带明暗视觉核对文档（`design-qa.md` 与 `docs/mono-preview.png`）。
- **生词高亮颜色独立设置与自定义调色板**：新增独立的 `lexipro_vocab_highlight_color` 设置（默认跟随皮肤），支持 7 组精选预设、系统取色器与十六进制色值自定义，并在明暗模式下自动生成满足 WCAG ≥ 4.5:1 对比度的柔和渐变高亮（零排版偏移），实现扩展设置页（含实时排版预览）、网页划词弹窗内置设置与油猴控制中心全端热同步。
- **全端 Apple HIG 二次复查与细节精修**：依据 `dickwu/apple-design-skill` 全面修复扩展设置页、工具栏弹窗、网页 Shadow DOM 弹窗与油猴控制中心的 WCAG 对比度短板（如现代浅色 `#38AB70`/`#2976FF` 文本、动森浅色 `#9b8567`/`#0b8079` 及 `#19c8b9` 按钮底色），抬升全端次要/胶囊/色板文字至 ≥ 12px，补齐 `.card-title-row` 窄屏换行与 `28px+` 色板触控尺寸，并全端统一皮肤/呈现样式/预设按钮术语。
- **Windows + macOS 双端字体体系适配**：为扩展弹窗与设置页内置本地 `Noto Sans SC`（400/500/700）与 `Nunito`（500/700/900）字体并统一跨平台字体栈与等宽中文回退，彻底解决 Windows 微软雅黑缺少 500 Medium 字重导致的整体发细或 `>=600` 骤粗问题。
- **黑白极简 (`mono`) 轻拟物触感与 AI 词典现代配色恢复**：保留黑白外框与主按钮色阶，全端补齐按钮/卡片 3D 底部唇影与悬浮/按压动效；取消对标题/词条绿色小叶子的隐藏与去色，移除悬浮球沙漏 `grayscale(1)` 滤镜，并将 AI 词典音标、喇叭、词性胶囊、代码词块、例句重点与星标统一恢复为现代极简语义配色。

### 本次更新分文件 / 代码区块说明

| 模块 | 文件路径 | 代码区块与更新说明 |
| :--- | :--- | :--- |
| **工作台样式与 Token** | `translator-workbench/src/styles/variables.css` | **现代亮/暗 & 动森昼/夜 Token 区块**：修复静音文字、状态色、徽章及动森主色（`#0F766E`）至 WCAG AA ≥ 4.5:1；现代暗色改为柔和深炭灰层级（`#0D1015`/`#151921`）并分离圆角与字体栈。 |
| **工作台组件样式** | `translator-workbench/src/styles/components.css` | **容器/按钮/无障碍区块**：移除 `.app-container` 误用的 `backdrop-filter` 与无限摇摆 `leafWiggle`；现代皮肤剥离 3D 厚底阴影回归扁平微边框；补齐全局 `:focus-visible`、`prefers-reduced-motion`、`prefers-reduced-transparency` 与 `prefers-contrast`。 |
| **工作台音频与请求服务** | `translator-workbench/src/services/youdaoAudio.js`<br>`translator-workbench/src/services/translator.js` | **播放控制/预取 & AbortSignal 区块**：新增 `stopWordAudio()`（再点停止）与 `prefetchWordAudio()`（静默预取）；`executeTranslation()` 支持 `AbortController.signal` 中止正在进行的翻译生成。 |
| **工作台交互组件** | `translator-workbench/src/App.jsx`<br>`translator-workbench/src/components/*.jsx` | **Header / LangTabs / SegmentedControl / InputPanel / ResultPanel / DictionaryCard / ImtSpeaker / SettingsModal / Toast / DesktopTips**：统一 `Popup Translation` 品牌，移出顶栏冗余切换按钮；`ImtSpeaker` 取消悬停自动发声改为 `<button>` 点击播/停 + `onPointerEnter` 静默预取；`InputPanel` 支持停止生成；`ResultPanel` 增加防抢滚动、动态跳过动画按钮、重新生成按钮、AI 免责声明与可点击空状态示例；`SettingsModal` 补全 `role="dialog"`、`Esc` 关闭、全部 `<label htmlFor>` 绑定与 `<details>` 高级配置折叠。 |
| **扩展弹窗与设置页** | `Popup Translator Extension/popup.html`<br>`Popup Translator Extension/popup.css`<br>`Popup Translator Extension/options.css` | **快速控制开关 & 主题令牌区块**：开关复选框绑定 `aria-labelledby`；修正状态徽章与告警对比度，小字号抬升至 `12px` 起步，补齐 `:focus-visible`、`prefers-reduced-motion` 与高对比媒体查询。 |
| **油猴控制中心** | `userscript/control-center.js` | **Shadow DOM 样式令牌区块**：修复亮/暗/动森状态色与静音文字对比度，清理未加载字体声明，补齐 `:focus-visible` 与动态/透明度减弱回退。 |
| **Edge TTS 合成客户端** | `Popup Translator Extension/lib/edge-tts-client.js` | **连接预热 / 并发去重 / 流式接口区块**：新增 `prewarmEdgeSocket()`（22s TTL 备用长连接 + 播后自动续热）、`inFlightSyntheses` 并发去重、`MAX_AUDIO_CACHE` 扩至 120 条，以及逐帧回调的 `streamEdgeSpeech()` / `prefetchEdgeSpeech()`。 |
| **Offscreen 与后台调度** | `Popup Translator Extension/offscreen.js`<br>`Popup Translator Extension/background.js` | **懒加载 / MSE 流式播放 & 5 分钟保活区块**：将 2MB `kokoro.web.js` 改为 `loadKokoroModule()` 按需动态导入；`playEdgeTtsAudio()` 接入 `MediaSource`（`audio/mpeg`）首帧即播；`background.js` 将 Offscreen 闲置回收由 30 秒延至 5 分钟并新增 `EDGE_TTS_PREFETCH` / `EDGE_TTS_PREWARM` 静默通道。 |
| **网页注入引擎** | `Popup Translator Extension/content.js` | **静默预取 & 无障碍媒体查询区块**：新增 `prefetchEdgeNeuralTTS()`，在单词胶囊、查词触发及悬停喇叭 80ms 时静默暖缓存；补齐 `:focus-visible`、`prefers-reduced-motion`（含 `typewriterReveal`）与 `prefers-reduced-transparency`。 |
| **构建产物与测试套件** | `Popup Translator Extension/translator/`<br>`划词翻译+生词高亮.txt`<br>`tests/apple-hig-accessibility.test.cjs`<br>`tests/edge-tts-latency.test.cjs`<br>`tests/kokoro-tts.test.cjs`<br>`tests/dual-skin-theme.test.cjs`<br>`tests/vocab-highlight-color.test.cjs` | **生产构建 & 76 项回归测试区块**：重新打包扩展工作台与油猴单文件成品；累计通过全部 76 项自动化回归测试（涵盖 Apple HIG 无障碍、Edge TTS 低延迟、生词气泡皮肤同步、生词高亮自定义配色及 HIG 对比度/字号/文案一致性校验）。 |
| **网页注入引擎（生词气泡皮肤修复）** | `Popup Translator Extension/content.js` | **Shadow DOM 生词气泡 SVG 皮肤 CSS 区块**：补充 `#imt-quick-tooltip .imt-island-shape path` 的基础动森亮色（`rgb(247, 243, 223)` / `#c4b89e`）、动森暗色（`#2b251e` / `#4a3f32`）与现代皮肤（`var(--aiu-card)` / `var(--aiu-border)`）CSS `fill` / `stroke` 覆盖规则。<br>**Shadow DOM 节点挂载初始化区块**：在 `shadow.appendChild(wordActionCapsule)` 之后立即调用 `applyUISkin()`，修复此前早于 `#imt-quick-tooltip` 挂载导致未启用沉浸式悬浮球页面残留动森黄色气泡 SVG 属性的问题。 |
| **油猴单文件成品（气泡同步）** | `划词翻译+生词高亮.txt` | **油猴单文件成品构建区块**：通过 `npm run build:userscript` 重新构建，与扩展版完全同步现代主题生词气泡 CSS 规则与挂载后皮肤同步逻辑。 |
| **双皮肤回归测试（气泡同步）** | `tests/dual-skin-theme.test.cjs` | **双皮肤回归测试区块（`Quick Tooltip Skin Sync`）**：新增第 71 项回归测试，校验扩展版与油猴版均包含现代/动森暗色气泡 SVG `fill` / `stroke` 样式规则，以及 `quickTooltip` 挂载后即时调用 `applyUISkin()`。 |
| **黑白极简皮肤资产与品牌图标** | `Popup Translator Extension/assets/mono-palette.css`<br>`Popup Translator Extension/assets/mono.css`<br>`Popup Translator Extension/assets/brand.svg`<br>`Popup Translator Extension/assets/brand-ink.png`<br>`Popup Translator Extension/icons/icon*.png`<br>`Popup Translator Extension/manifest.json`<br>`design-qa.md`<br>`docs/mono-preview.png` | **调色板 Token & 品牌图标资产区块**：建立 `--pt-bg` / `--pt-window` / `--pt-card` / `--pt-edge` 等黑白灰阶明暗双态 Token 与设置页列表布局样式；更新矢量与多尺寸图标并在 `manifest.json` 放行 `assets/mono-palette.css` 等 Web 可访问资源；补充黑白极简明暗视觉核对报告 `design-qa.md` 与预览对比图 `docs/mono-preview.png`。 |
| **工作台与弹窗（黑白极简适配）** | `translator-workbench/index.html`<br>`translator-workbench/src/*`<br>`Popup Translator Extension/translator/*`<br>`Popup Translator Extension/popup.html`<br>`Popup Translator Extension/popup.css`<br>`Popup Translator Extension/popup.js` | **工作台与弹窗皮肤联动区块**：在 `themeInit.js`、`variables.css`、`components.css`、`App.jsx`、`Header.jsx`、`SettingsModal.jsx` 与编译产物 `translator/` 中接入 `mono`（黑白极简）皮肤及无闪烁启动初始化；在 `popup.html/.css/.js` 增加黑白极简皮肤选项与浅色主题同步，移除旧内联矢量并统一品牌标识。 |
| **网页注入引擎（生词高亮独立配色 & 黑白极简）** | `Popup Translator Extension/content.js` | **纯色值规范化与 WCAG 调色板区块**：在皮肤归一化区块新增 `VOCAB_HIGHLIGHT_PRESETS`、`normalizeVocabHighlightColor()` 与 `buildVocabHighlightPalette()`，支持 `#RGB`/`#RRGGBB` 规范化及明暗自适应 ≥ 4.5:1 高对比配色计算。<br>**页面高亮覆盖 & 热同步区块**：在主页面注入 CSS 末尾新增 `[data-lexipro-highlight-custom="true"]` 与 `--pt-vocab-hl-*` 覆盖规则（保持 `border: none` 与 `box-shadow: inset` 零偏移），补充 `applyVocabHighlightColor()`、划词弹窗设置面板色板/取色器 `#imt-highlight-color-group` 与 `chrome.storage` 热重载，并完整接入 `mono` 黑白极简 Shadow DOM 样式。 |
| **扩展选项页（生词高亮色板 & 实时预览）** | `Popup Translator Extension/options.html`<br>`Popup Translator Extension/options.css`<br>`Popup Translator Extension/options.js`<br>`Popup Translator Extension/assets/mono.css` | **高自由度配色控件区块**：在「阅读与外观」新增 `#vocab-highlight-color-group`，集成「跟随皮肤 + 7 组预设」圆形单选色板、原生取色器 `#vocab-highlight-color-picker`、十六进制输入框 `#vocab-highlight-hex-input` 与「恢复默认」按钮。<br>**实时预览与表单同步区块**：在 `options.js` 的 `updatePreview()` 底部新增实时 `.preview-hl-bar` 生词样例预览并接通自动保存/全量保存/重置与跨端监听；在 `mono.css` 补充 `#vocab-highlight-color-group` 分隔行样式。 |
| **油猴构建器、控制中心与单文件成品** | `userscript/build-userscript.cjs`<br>`userscript/control-center.js`<br>`划词翻译+生词高亮.txt` | **打包内联 & 控制中心色板区块**：`build-userscript.cjs` 自动内联 `mono-palette.css` 并对齐黑白极简资源；`control-center.js` 在「当前网站 -> 呈现样式与视觉皮肤」新增预设色板、`#us-cc-highlight-picker`、`#us-cc-highlight-hex` 与 `#us-cc-highlight-preview`；重新合成 `划词翻译+生词高亮.txt`。 |
| **自动化回归测试（生词高亮配色）** | `tests/vocab-highlight-color.test.cjs`<br>`tests/dual-skin-theme.test.cjs` | **高亮配色与对比度测试区块**：新增 4 项专项回归测试（色值规范化与明暗模式 WCAG ≥ 4.5:1 对比度、设置页 UI/实时预览接线、内容脚本/油猴控制中心 CSS 覆盖与热同步、零违规品牌守卫），并同步调整 `dual-skin-theme.test.cjs` 中的 `mono` 皮肤兼容校验。 |
| **Apple HIG 二次复查 · 选项页与弹窗** | `Popup Translator Extension/options.css`<br>`Popup Translator Extension/options.html`<br>`Popup Translator Extension/assets/mono.css`<br>`Popup Translator Extension/popup.css` | **对比度 / 字号 / 响应式布局区块**：修正现代浅色 `.local-service-title`（`#166534` on `#DCFCE7`，6.82:1）、`.nav-item.is-active`/外链（`#1D4ED8`）及动森浅色次要文案/青色高亮（`#6B5B47`/`#096D67`）；`card-title-row` 增加 `flex-wrap: wrap` 并补全 `<= 640px` 窄屏操作栏自适应；`popup.css` 图标按钮扩至 `34×34px`、提示与版本号抬升至 `12px`、控件补全 `font-family: inherit`；`mono.css` 隔离 `.hl-swatch-theme` 并适配窄屏配色栅格；精简 `options.html` 中文划词策略标签。 |
| **Apple HIG 二次复查 · 工作台与编译产物** | `translator-workbench/src/components/SettingsModal.jsx`<br>`translator-workbench/src/components/DesktopTips.jsx`<br>`Popup Translator Extension/translator/` | **皮肤术语统一与自适应区块**：将 `SettingsModal.jsx` 皮肤选项固定为「动森经典 / 现代极简 / 黑白极简」（移除动态 Emoji 防止切换跳宽）并改用 `flex: 1; minWidth: 0`；更新 `DesktopTips.jsx` 三皮肤指引并重新打包 `translator/`。 |
| **Apple HIG 二次复查 · 内容脚本与油猴** | `Popup Translator Extension/content.js`<br>`userscript/control-center.js`<br>`划词翻译+生词高亮.txt` | **Shadow DOM & 卡片对比度 / 触控 / 文案区块**：升级动森 `#0F766E` / `#096D67` / `#6B5B47` 与现代 `#1D4ED8` / `#93C5FD` / `#595959` 文本与按钮对比度，清理未加载字体声明，为 `:host([data-skin="mono"]) .imt-pinned` 接入 `--pt-on-strong`；抬升色板、状态徽章、卡片头/切换胶囊等字号至 `12px`、色板点击区域至 `28px`；全端统一「跟随皮肤 / 中文阅读 / 双语对照 / 译文卡片 / 动森经典」文案并重编单文件油猴产物。 |
| **Apple HIG 二次复查 · 回归校验** | `tests/apple-hig-accessibility.test.cjs` | **HIG 审核回归区块（`Apple HIG Audit Fixes`）**：新增第 76 项回归测试，自动校验 `options.css` / `popup.css` / `content.js` / `control-center.js` / `SettingsModal.jsx` 的对比度、≥12px 字号、28px 色板尺寸、响应式换行及跨端文案一致性。 |
| **Windows + macOS 双端字体适配** | `Popup Translator Extension/assets/fonts.css`<br>`Popup Translator Extension/assets/fonts/*.woff2`<br>`Popup Translator Extension/popup.css`<br>`Popup Translator Extension/options.css`<br>`Popup Translator Extension/assets/mono.css` | **本地字体引入 & 跨平台字重层级区块**：内置 `Noto Sans SC`（400/500/700）与 `Nunito`（500/700/900）离线字体资产；统一 macOS（`PingFang SC`）与 Windows（`Noto Sans SC` / `Microsoft YaHei UI`）回退链及等宽中文回退；调整弹窗 `.badge`/`.section-heading` 与侧栏 `.nav-item` 字重层级，消除 Windows 微软雅黑发细与骤粗割裂感。 |
| **黑白极简轻拟物 & 词典语义配色恢复** | `Popup Translator Extension/assets/mono-palette.css`<br>`Popup Translator Extension/assets/mono.css`<br>`Popup Translator Extension/content.js`<br>`translator-workbench/src/styles/*`<br>`Popup Translator Extension/translator/*`<br>`userscript/control-center.js`<br>`划词翻译+生词高亮.txt` | **轻拟物 3D 触感与现代基准语义区块**：为黑白极简外框与按键补充 `--pt-lip` / `--pt-strong-lip` 底部唇影及 `translateY(-1px/+2px)` 悬停按压反馈；恢复网页弹窗标题与词条旁绿色小叶子（`#imt-tooltip::after` / `.imt-word-title::before`）及彩色加载沙漏（移除 `grayscale(1)`）；将 AI 词典音标、喇叭、词性徽章、行内代码、例句强调及收藏星标统一恢复为现代极简语义配色，并重新打包工作台与单文件油猴脚本。 |
| **双端字体与黑白极简回归测试** | `tests/apple-hig-accessibility.test.cjs`<br>`README.md` | **跨平台字体与黑白皮肤校验区块**：新增第 77 项回归测试校验双端字体栈、`fonts.css` / `.woff2` 资产、轻拟物 3D 阴影、绿色小叶子及 AI 词典现代配色，并同步更新主文档测试用例计数（77 项）。 |
