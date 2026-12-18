# Zero4-UI

> **「Apple 官网 × Claude × Linear」气质的 iOS 风极简设计系统。**
> 一个文件夹装走：工程化 Token 层、26 件组件配方、三套整页方案、四张页面模板、82 个图标、12 个可交互 demo —— 明暗双主题开箱即用，不含任何第三方站点资产。

白底、近黑文字、iOS 系统蓝点缀、玻璃拟态导航、负字距大标题、超浅阴影、弹簧曲线微交互。克制，但每个像素都有细节。

---

## 为什么你会想用它

- **它不是截图集，是能构建的系统。** 所有视觉决策沉淀为单一事实源 `design-tokens.json`（71 个浅色变量 + 71 个暗色变量 + 16 个 keyframes），一键生成 `tokens.css` 与 `tailwind.preset.js`。暗色模式是内建的（跟随系统 + 手动切换双通道），不是事后补丁。
- **框架无关。** 原生 HTML/CSS、Tailwind、Next.js / React / Vue 都能直接接：纯 CSS 项目 `<link>` 一个文件就够；Tailwind 项目引 preset 后直接写 `bg-primary`、`rounded-card`、`shadow-glass`、`ease-spring` 这类语义类名。
- **每个组件都有可交互 demo。** Switch、Modal、Table、AI 对话流式输出……本地起个服务全部能点一圈，所见即所得，不用脑补。
- **对 AI 编码助手友好。** 附带 `SKILL.md`，装进 ZCode / Claude Code 等支持 Skills 的工具后，一句「用 Zero4-UI 风格做个落地页」，Agent 就会按本系统的规范出页面。
- **第三方成分一目了然。** 图标来自 Lucide（ISC，随附其许可文件），控件尺寸遵循 Apple HIG 公开规格，其余全为自制内容，不含任何第三方站点资产（自制内容未附加开源协议）。

## 30 秒预览

```bash
cd zero4-ui
python -m http.server 8000    # 或 npx serve .
```

然后按顺序打开（体验路线由浅入深）：

| 页面 | 地址 | 看什么 |
|---|---|---|
| **宣传页（项目门面）** | `http://localhost:8000/` | 一页看全部能力：风格 / Token 管线 / 可玩组件 / 82 图标墙 / 页面卡 / 安装方法，右上角可切换明暗 |
| 风格总览画廊 | `http://localhost:8000/assets/gallery.html` | 颜色 / 玻璃 / 排印 / 圆角阴影 / 动效全维度抽样，右上角切主题 |
| 落地页示例 | `http://localhost:8000/assets/example-page.html` | 导航 / Hero / 卡片 / 页脚整套观感 |
| 图标库 | `http://localhost:8000/assets/icons.html` | 82 个线性图标，搜索 + 点击复制 |
| AI 对话界面 | `http://localhost:8000/assets/chat-demo.html` | 历史侧栏、流式输出、工具调用组、人机交互卡 |
| 组件全状态 | `http://localhost:8000/assets/form-feedback-demo.html` 等 | 表单 / 弹层 / 状态 / 数据展示四族组件逐个玩 |
| 页面模板 | `http://localhost:8000/assets/login.html` 等 | 登录（iOS 26 液态玻璃）/ 技能详情 / 设置 / 404 |

> demo 页从 CDN 加载 web 字体与 Tailwind，离线时自动降级为系统字体，版式不散。`icons.html` 依赖 HTTP 服务（需动态读取 SVG），其余页面也可直接双击打开。

## 里面有什么

| 类别 | 内容 | 位置 |
|---|---|---|
| **Token 层** | design-tokens.json → tokens.css + tailwind.preset.js，内置 Apple HIG 暗色 | `assets/` + 生成器 `build-tokens.mjs` |
| **基础组件配方** | 导航栏、按钮、卡片、玻璃层、Tab、页脚 | `references/components.md` |
| **表单输入族** | Switch、Checkbox（半选/父子联动）、Radio、Select | `references/forms-feedback.md` |
| **弹层反馈族** | Toast、Modal（居中/确认/危险）、Sheet、Tooltip | `references/forms-feedback.md` |
| **状态反馈族** | Skeleton、Empty 空态、Progress（线性/圆环/不确定态） | `references/forms-feedback.md` |
| **数据展示族** | Table（排序三态/行勾选批量/状态徽章/sticky 表头/骨架/空态）、Pagination（省略号跳页） | `references/data-table.md` |
| **整页方案** | 落地页、Skill 广场（卡片⇄列表双视图）、大模型对话界面 | `references/plaza-page.md`、`references/chat-page.md` |
| **页面模板** | 登录 / 技能详情 / 个人设置 / 404 | `references/page-templates.md` |
| **图标库** | 82 个 SF Symbols 风线性 SVG（Lucide ISC，24 网格 / currentColor），含映射表与扩充方法 | `references/icons.md` + `assets/icons/` |
| **动效系统** | 缓动曲线、16 个 keyframes、逐字入场 | `references/animations.md` |
| **参考文档** | 10 篇，每篇都带可直接复制的代码 | `references/` |

---

## 使用方法

### 方式一：作为 AI Agent 的设计技能（推荐）

适用于 ZCode、Claude Code 等支持 Agent Skills 的工具：

1. 把整个 `zero4-ui` 文件夹复制到技能目录：
   - ZCode：`~/.zcode/skills/`（Windows 为 `C:\Users\<你>\.zcode\skills\`）
   - Claude Code：`~/.claude/skills/`
2. 重启会话（或重载技能列表），技能以 `zero4-ui` 注册。
3. 在对话里直接点名或用触发词，Agent 会自动按本系统的 token 与规范产出代码：

   > 用 Zero4-UI 风格给我做一个产品落地页，要有玻璃拟态导航和卡片列表双视图。
   >
   > 帮我写一个 AI 对话页面，带历史会话侧栏和流式输出，用 zero4-ui 这个 skill。

触发词包括：Zero4-UI、Apple 风格、iOS 风、玻璃拟态、液态玻璃、设计 token、暗色模式、表格、分页、聊天页面、落地页模板……（完整列表见 `SKILL.md`）。

### 方式二：作为设计系统接入你的项目

**纯 CSS 项目（或任意框架）—— 3 行接入：**

```html
<link rel="stylesheet" href="tokens.css">
```

```css
.my-card {
  background: var(--color-surface-card);
  color: var(--text-body);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
}
.my-btn {
  background: var(--color-ink);            /* #202020 胶囊主按钮 */
  border-radius: var(--radius-pill);
  transition: transform .3s var(--ease-spring);
}
```

暗色模式零成本：默认跟随系统 `prefers-color-scheme`；要手动切换，给 `<html>` 设 `data-theme="dark"`（demo 页的主题开关记忆在 `localStorage.zero4-theme`，可直接抄）。

**Tailwind 项目 —— 引 preset 写语义类名：**

```js
// tailwind.config.js
module.exports = {
  presets: [require('./tailwind.preset.js')],
  content: ['./src/**/*.{html,js,ts,jsx,tsx}'],
};
```

```html
<button class="rounded-pill bg-primary px-4 text-sm text-primary-foreground shadow-primary-glow transition ease-spring active:scale-[0.97]">
  发布 Skill
</button>
```

preset 内颜色全部指向 `var(--*)`，所以必须与 `tokens.css` 一起引入 —— 这样暗色模式对所有类名自动生效。Tailwind v4 项目可不用 preset，直接在 CSS 里 `@theme` 引 design-tokens.json 的值。

### 方式三：直接取用 demo 与配方

- 每个 demo 都是**单文件 HTML**（图标页除外），查看源码即文档：想要的区块直接拷贝、改造。
- `references/` 下 10 篇文档按「需要什么查什么」组织：改主题先读 `design-tokens.md`（唯一权威来源），要具体组件代码再读对应篇。
- 图标：`assets/icons/*.svg` 全部 `currentColor` + 24 网格，内联进 HTML 或按需引用均可，`references/icons.md` 附 SF Symbols 映射表。

## 改一套自己的主题

所有视觉决策只改一处 —— `assets/design-tokens.json`，然后重新生成：

```bash
cd assets
node build-tokens.mjs
# ✔ tokens.css 14244 bytes，浅色 71 变量 + 暗色覆盖 71 变量（双通道）
# ✔ tailwind.preset.js 6235 bytes
```

换主色、调圆角、改字体栈，浅色暗色一起动，不要手改生成物。

## 目录结构

```
zero4-ui/
├── SKILL.md               # Agent 技能入口（触发词 + 导航表 + 设计原则）
├── README.md              # 本文件
├── index.html             # 宣传页 / 包门面（双击即开）
├── references/            # 10 篇参考文档（token / 组件 / 整页 / 图标 / 动效）
└── assets/
    ├── design-tokens.json # ← 唯一事实源
    ├── build-tokens.mjs   # 生成器（node 运行）
    ├── tokens.css         # 生成物：浅+暗双通道变量 + 16 keyframes
    ├── tailwind.preset.js # 生成物：语义类名 preset
    ├── key-rules.css      # 核心样式速查
    ├── icons/             # 82 个 SVG + LICENSE-lucide.txt
    └── *.html             # 12 个可交互 demo / 模板页
```

## 版权与第三方说明

- **自制内容**（文档、demo、token 体系、生成器）：未附加开源许可协议，版权归作者所有（保留所有权利）；对外分发或授权使用请与作者自行约定。
- **图标**：82 个 SVG 来自 [Lucide](https://lucide.dev) v0.544.0（**ISC License**），再分发时保留 `assets/icons/LICENSE-lucide.txt`（本包已随附）。
- **设计依据**：控件尺寸与暗色色板遵循 Apple Human Interface Guidelines 公开规格，色值取 iOS 系统色（事实性数值）。本库与 Apple Inc. 无任何关联，也不含任何第三方站点的代码、图片或文案。
