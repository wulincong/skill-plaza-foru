---
name: zero4-ui
description: "Zero4-UI——iOS/Apple 风极简设计系统：工程化 Token 层（design-tokens.json → tokens.css + tailwind.preset.js，内置 Apple HIG 暗色模式）、首页 / Skill 广场页（卡片列表双视图）/ 大模型对话界面三套页面级方案、表单反馈状态组件族 11 件（Switch、Checkbox、Radio、Select、Toast、Modal、Sheet、Tooltip、Skeleton、Empty、Progress）、数据展示（Table、Pagination）、图标库 82 件（Lucide ISC）与四张页面模板（登录、技能详情、设置、404），全部配可交互 demo。Use whenever the user wants to build pages/components in the Zero4-UI / Apple-style minimal aesthetic: 极简黑白灰配色、iOS 系统色点缀、玻璃拟态（glassmorphism）、胶囊按钮、大标题负字距、白底浅阴影卡片、卡片/列表双视图切换的广场或市场页、带历史会话的 AI 聊天界面。"
---

# Zero4-UI 设计系统

「Apple 官网 × Claude × Linear」气质的 iOS 风极简设计系统，覆盖 **工程化 Token 层 → 组件配方 → 页面模板 → 全部可交互 demo**，明暗双主题开箱即用。自制内容未附加开源协议（版权归作者所有），图标为 Lucide（ISC），不含任何第三方站点资产（见文末「版权与第三方说明」）。

**使用前先读 `references/design-tokens.md`（颜色/字体/圆角/阴影的唯一权威来源），需要具体组件代码时再按需读：**

| 需要什么 | 读哪个文件 |
|---|---|
| **★ Token 层工程化：design-tokens.json（含 dark 段）→ tokens.css（浅+暗双通道变量+keyframes）/ tailwind.preset.js（var() 语义类名，暗色自动生效），改值先改 JSON** | `assets/` 三件套 + 生成器 `build-tokens.mjs`，人读对照 `references/design-tokens.md` |
| 颜色、字体、间距、圆角、阴影 token（人读文档） | `references/design-tokens.md` |
| 导航栏、按钮、卡片、玻璃层、Tab、页脚等组件配方 | `references/components.md` |
| **Skill 广场页：卡片/列表双视图切换、排序 tab、筛选、搜索、徽章体系** | `references/plaza-page.md` |
| **大模型对话界面：历史会话侧栏、Markdown 消息排版、流式输出、输入区、工具调用组、HITL 人机交互卡（选项/确认/输入）** | `references/chat-page.md` |
| **表单族与反馈族（11 组件，按三族组织）：表单输入 Switch / Checkbox（半选/父子联动）/ Radio / Select；弹层反馈 Toast / Modal（居中/确认/危险）/ Sheet / Tooltip；状态反馈 Skeleton / Empty 空态 / Progress（线性/圆环/不确定态）** | `references/forms-feedback.md` |
| **数据展示族：Table（排序三态/行勾选批量/状态徽章/sticky 表头/骨架/空态）+ Pagination（省略号跳页/每页条数）** | `references/data-table.md` |
| **页面模板：登录/注册、技能详情、个人设置、404（全部构建在 token 层上，自带暗色模式）** | `references/page-templates.md` |
| **图标库：SF Symbols 风格线性图标 82 个（Lucide ISC，24 网格/2px 描边/currentColor），含 SF Symbols 映射表与扩充方法** | `references/icons.md`，SVG 文件 `assets/icons/*.svg` |
| 动画缓动、keyframes、逐字入场效果 | `references/animations.md` |
| 页面骨架 HTML 片段（导航/Hero/榜单卡片，Tailwind 布局参考） | `references/html-snippets.md` |
| 完整单文件示例页（已视觉验证可直接跑） | `assets/example-page.html` |
| 广场双视图切换 demo（列表⇄卡片，已验证） | `assets/plaza-demo.html` |
| AI 对话界面 demo（历史侧栏+流式输出+Markdown+工具调用+HITL 交互卡，已验证） | `assets/chat-demo.html` |
| 表单/反馈组件 demo（Switch/Select/Toast/Sheet/Tooltip 全状态+交互，已验证；规范见 forms-feedback.md） | `assets/form-feedback-demo.html` |
| Modal / Checkbox / Radio / Skeleton / Empty / Progress demo（全状态+交互，明暗双主题，已验证；规范见 forms-feedback.md 对应族） | `assets/components-extra.html` |
| 数据展示 demo（Table 排序/勾选批量/徽章/骨架/空态 + Pagination，明暗，已验证） | `assets/data-table.html` |
| Modal / Checkbox / Radio / Skeleton / Empty / Progress demo 参考截图（浅色/深色整页） | `assets/components-extra.png`、`assets/components-extra-dark.png` |
| Token 层可视化验证场（颜色/玻璃/排印/圆角阴影/动效/组件抽样 + 主题切换，已验证） | `assets/gallery.html` |
| 页面模板：登录 / 技能详情 / 设置 / 404（token 层构建，含暗色，已验证；登录卡为 iOS 26 拟态液态玻璃：SVG 位移贴图折射 + 铬环 + 流光） | `assets/login.html`、`assets/skill-detail.html`、`assets/settings.html`、`assets/404.html` |
| 404 模板暗色参考截图 | `assets/tpl-404-dark.png` |
| 图标库总览页（搜索/点击复制/尺寸粗细颜色规范，明暗，已验证） | `assets/icons.html`、`assets/icons/`（82 个 SVG + LICENSE-lucide.txt） |
| 图标库参考截图（浅色 / 暗色整页） | `assets/icons-grid*.png` |
| **人类向宣传页 / 包门面**：一页总览全部能力（风格三卡、Token 管线、可玩组件陈列、82 图标墙、页面卡、三种安装方式、明暗切换），双击 `index.html` 即可打开 | `index.html` |

## 一句话风格总结

**白底、#1c1c1e 近黑文字、iOS 系统蓝 #007aff 点缀、黑色 #202020 胶囊主按钮、玻璃拟态导航与页脚、40-56px 大标题带负字距、超浅阴影、弹簧曲线微交互。** 整体是「Apple 官网 × Claude × Linear」的混合体：极简但有细节（内嵌高光、饱和度增强的毛玻璃、逐字入场动画）。

## 核心设计原则（做页面时按此执行）

1. **配色纪律**：大面积只用白 + 近黑 + 灰阶透明度分层（black/60、black/40、black/25）；彩色只做点缀（iOS 蓝 #007aff、渐变文字），绝不大面积铺色。深色卡片用 #111111 单点出现（如榜单冠军卡）。
2. **字距收紧**：所有中文大标题 `letter-spacing: -0.02em ~ -0.04em`（56px 标题用 -1.96px），导航 14px 也用 -0.01em。这是本设计系统「精致感」的最大来源之一。
3. **双层圆角体系**：小件全用胶囊（rounded-full：按钮、徽章、输入容器）；容器卡片用 12–24px 圆角 + 1px 浅边框。
4. **玻璃拟态三件套**：`backdrop-filter: blur(18–32px) saturate(150–200%)` + 半透明白底（0.72–0.85）+ inset 顶部高光 `inset 0 1px rgba(255,255,255,0.9)`。导航、页脚、浮层全用。
5. **阴影极浅**：阴影透明度从不超过 0x14（8%），多层叠加（一层扩散 + 一层贴边）。宁浅勿深。
6. **微交互克制**：hover 多为颜色过渡 + `translateY(-3px)` 弹簧上浮；active 按压缩放 `scale(0.97)`。缓动见 animations.md，标准曲线 `cubic-bezier(.25,1,.5,1)`，弹簧 `cubic-bezier(.34,1.56,.64,1)`。
7. **布局骨架**：内容 max-width 1280px（页面左右留白 `max(48px, 50% - 640px)`），Hero 居中排版 pt-200px，区块标题 40px 居中或左对齐 + 15px/50% 灰色副标题。

## 快速开始（最小可用骨架）

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600&family=Outfit:wght@500;600&display=swap" rel="stylesheet">
<script src="https://cdn.tailwindcss.com"></script>
<style>
  /* 完整 token 见 references/design-tokens.md */
  :root { --primary:#007aff; --foreground:#1c1c1e; }
  body { font-family:"Plus Jakarta Sans",-apple-system,"PingFang SC",sans-serif; color:var(--foreground); }
  .glass-nav { backdrop-filter:saturate(180%) blur(24px); background:rgba(255,255,255,.72);
    border-bottom:.5px solid rgba(60,60,67,.1); box-shadow:inset 0 .5px rgba(255,255,255,.6); }
</style>
</head>
<body class="bg-white">
  <header class="glass-nav fixed left-0 right-0 top-0 z-50">
    <div class="mx-auto flex min-h-[60px] max-w-[1280px] items-center justify-between px-4">
      <a class="font-semibold tracking-tight">Logo</a>
      <nav class="hidden gap-1 text-sm text-black/60 md:flex">
        <a class="rounded px-2.5 py-2 hover:text-black">技能</a>
        <a class="rounded px-2.5 py-2 hover:text-black">插件</a>
      </nav>
      <button class="inline-flex h-9 items-center gap-1 rounded-full bg-[#202020] px-4 text-sm font-medium text-white transition-all hover:bg-[#383838] active:scale-[0.97]">发布 Skill</button>
    </div>
  </header>
  <main class="pt-[200px] text-center">
    <h1 class="text-[56px] font-medium leading-[64px] tracking-[-0.035em]">大标题，负字距收紧</h1>
    <p class="mt-4 text-[15px] leading-[22px] text-black/50">副标题用 50% 黑</p>
  </main>
</body>
</html>
```

## 版权与第三方说明

- **自制内容**（`references/` 全部文档、`assets/` 全部 demo 页与截图、`assets/design-tokens.json` 及生成物 `tokens.css` / `tailwind.preset.js`、`key-rules.css`、`build-tokens.mjs`）：原创作品，未附加任何开源许可协议，版权归作者所有（保留所有权利）；对外分发或授权使用请作者自行约定。
- **图标**：`assets/icons/` 内 82 个 SVG 来自 Lucide v0.544.0（**ISC License**），再分发时保留 `assets/icons/LICENSE-lucide.txt`（本包已随附，此为 Lucide 许可证的强制要求）。
- **设计依据**：控件尺寸与暗色色板遵循 Apple Human Interface Guidelines 公开规格，色值取 iOS 系统色，均为事实性数值；本库与 Apple Inc. 无任何关联。
- 本包不含任何第三方站点的代码、图片或文案。demo 页运行时从 CDN 加载 web 字体（Google Fonts）与 Tailwind，离线时自动降级为系统字体与原生 CSS，不涉及对第三方源代码的分发。
