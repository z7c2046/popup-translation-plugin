# 🏝️ AI Translator (动森小岛物语智能双语翻译器)

<p align="center">
  <img src="https://img.shields.io/badge/React-18.x-61dafb?style=for-the-badge&logo=react" alt="React 18" />
  <img src="https://img.shields.io/badge/Vite-6.x-646cff?style=for-the-badge&logo=vite" alt="Vite 6" />
  <img src="https://img.shields.io/badge/UI_Library-animal--island--ui-19c8b9?style=for-the-badge&logo=nintendo-switch" alt="Animal Island UI" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="License" />
</p>

---

## 📖 项目简介

**AI Translator** 是一款专为深度语言学习、单词剖析与沉浸式翻译体验打造的现代化 AI 翻译与词典应用。

本应用创新性地融合了《集合啦！动物森友会》（Animal Crossing: New Horizons）的经典海岛物语视觉调性——温暖柔和的大地米白配色、圆角胶囊按键、微拟物物理下压按键手感与动态小树叶徽标，并提供一键切换的高级“现代极简”主题。底层采用纯净高效的 React + Vite 工程化架构，兼具高颜值、趣味性与强大的语言学解析性能。

---

## ✨ 核心特性

- 🏝️ **动森小岛物语设计系统**：
  - 深度集成并复刻动森经典设计规范（海岛青 `#0cc0b5`、金铃铛黄 `#ffcc00`、大地暖米白底色）；
  - 配备动森风实体 3D 物理下压按钮（按压位移、多层阴影、悬停轻弹）；
  - 自研**无缝居中滑动胶囊分段控制器（Segmented Control）**，手感平滑稳重，支持多主题与深浅色模式。

- 🔊 **微拟物原声发音体验（ImtSpeaker）**：
  - 译文卡片与词条内置原生 Emoji 🔊 拟物物理圆形喇叭；
  - **悬停自动朗读**：鼠标移入（Hover）即刻触发高保真原音朗读（内置 350ms 舒适防抖）；
  - **点击重复播放**：悬停后每次点击均可重新触发朗读，助力反复精听磨耳朵。

- 📖 **深度语言学词典卡片（Context-Aware Dictionary）**：
  - 智能感知输入类型：单词自动切入结构化词典模式，长句与篇章自适应进入纯净润色互译；
  - 精准解析音标（英/美音、日文假名）、词性分类、核心释义、真题及地道语境例句、语法拓展与词源故事。

- ⚡ **多引擎高可用推理**：
  - **SiliconFlow (硅基流动)**：精选官方免费高精度模型（如 `Qwen/Qwen3-8B` 等），默认关闭冗长深度思考链，追求毫秒级极速响应；
  - **Kimi (Moonshot AI)**：免费版免登录双 Token 会话机制，支持临期智能倒计时与自动轮换续期（延长 +90 天）。

- 🌓 **双皮肤与多外观自由切换**：
  - **UI 界面皮肤**：`🍃 动森小岛物语` / `✨ 现代极简` 自由切换；
  - **外观色彩主题**：`🖥️ 跟随系统` / `☀️ 浅色明亮` / `🌙 深色夜间`；
  - 支持快捷键触发（<kbd>Ctrl</kbd> + <kbd>Enter</kbd> / <kbd>Cmd</kbd> + <kbd>Enter</kbd> 极速翻译）。

---

## 📁 目录结构

```text
AI-Translator/
├── api/
│   └── translate.js           # Vercel Serverless API 代理中转
├── src/
│   ├── components/            # 高内聚 React 业务组件
│   │   ├── DesktopTips.jsx    # 桌面快捷操作贴士
│   │   ├── DictionaryCard.jsx # 结构化词典卡片渲染
│   │   ├── Header.jsx         # 顶部标题栏与全局工具箱
│   │   ├── ImtSpeaker.jsx     # 物理微拟物发音喇叭组件
│   │   ├── InputPanel.jsx     # 输入框与快捷操作面板
│   │   ├── LangTabs.jsx       # 中英/中日双语分段切换器
│   │   ├── MarkdownContent.jsx# 富文本解析与划词查词
│   │   ├── ResultPanel.jsx    # 翻译结果与状态展示
│   │   ├── SegmentedControl.jsx# 物理滑动分段控制器
│   │   ├── SettingsModal.jsx  # 系统配置与模型抽屉弹窗
│   │   └── Toast.jsx          # 浮动提示通知
│   ├── constants/             # 预设提示词与模型常量
│   ├── services/              # 翻译接口、有道音频、JWT 解析
│   ├── styles/                # 动森与极简双主题 CSS 变量与组件样式
│   ├── App.jsx                # 应用主程序入口
│   └── main.jsx               # React DOM 渲染根节点
├── package.json
└── vite.config.js
```

---

## 🚀 本地开发与构建

### 1. 安装依赖
```bash
npm install
```

### 2. 启动本地开发服务器
```bash
npm run dev
```
启动后在浏览器中访问控制台输出的本地服务地址（例如：`http://localhost:5050/`）。

### 3. 构建生产包
```bash
npm run build
```
构建产物将输出至 `dist/` 目录。

---

## 🙏 特别鸣谢与致敬 (Acknowledgements)

本项目在界面美学、交互体验与组件灵感上深度受益于以下优秀的开源项目与技术生态：

1. **[animal-island-ui](https://github.com/guokaigdg/animal-island-ui)**  
   - **作者**：[@guokaigdg](https://github.com/guokaigdg)  
   - **文档主页**：[https://guokaigdg.github.io/animal-island-ui/](https://guokaigdg.github.io/animal-island-ui/)  
   - **致谢词**：衷心感谢 `animal-island-ui` 团队与作者打造并开源了这款令人惊艳的动森风格 React UI 组件库！其温暖治愈的大地色调、精巧的药丸胶囊轮廓与惟妙惟肖的游戏按键手感，为本项目赋予了鲜活的灵魂与舒适的人机交互体验。

2. **[SiliconFlow (硅基流动)](https://siliconflow.cn/)**  
   - 感谢硅基流动平台为开发者提供的高并发、低延迟的大语言模型托管与免费开源模型推理能力。

3. **[Moonshot AI (月之暗面 / Kimi)](https://kimi.moonshot.cn/)**  
   - 感谢 Kimi 大模型在长文本理解、复杂双语语境剖析以及语言学解释上的卓越表现。

4. **[网易有道 (Youdao Dict)](https://dict.youdao.com/)**  
   - 感谢有道词典开放的真人原声发音服务，为本项目的单词原声朗读提供了清脆纯正的听觉支持。

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 协议开源。
