# Zero4-UI 设计 Token（:root 变量与计算值）

> **工程化产物（推荐入口）**：本文件是人读文档；机器可用的单一来源是 `assets/design-tokens.json`，由 `assets/build-tokens.mjs` 生成 `assets/tokens.css`（浅色 71 变量 + 暗色覆盖 71 变量 + 全部 keyframes，`<link>` 即用）与 `assets/tailwind.preset.js`（语义类名 `bg-primary` / `rounded-card` / `ease-spring` / `animate-caret-blink`…，颜色/阴影指向 var() 随主题翻转）。改 token 改 JSON 再跑 `node build-tokens.mjs`。可视化验证场：`assets/gallery.html`。本文件与 JSON 如有出入，以 JSON 为准并回改本文档。

## 暗色模式（组合，遵循 Apple HIG）

JSON 的 `dark` 段对 color / glass / shadow / gradient 四族做**深合并覆盖**，生成器输出双通道：

```css
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { …暗色变量… } }  /* 跟随系统 */
:root[data-theme="dark"] { …暗色变量… }                                                  /* 手动强制 */
```

要点：

- **强调色用 Apple 官方暗色变体**：蓝 `#0a84ff`（hover `#409cff`）、绿 `#30d158`、红 `#ff453a`、橙 `#ff9f0a`、紫 `#bf5af2`、粉 `#ff375f`；渐变同步换亮端点（`#0a84ff→#64d2ff`）
- **底与面**：纯黑 `#000000` 背景，抬升面 `#1c1c1e` / `#2c2c2e`（sidebar/card/popover 分层）
- **墨色按钮黑白反转**：`--color-ink` 翻为 `#f5f5f7`，按钮文字用 `var(--color-background)`（黑），自动得到白底黑字胶囊
- **文字层级**：`--text-*` 六档（strong→placeholder）浅色为 rgba(0,0,0,·)，暗色为 rgba(235,235,245,·)
- **玻璃**：底 `#1c1c1ea6/#2c2c2ed9`、边与高光变微白光（12%/7% 白）；**阴影加深**至 40–60% 黑
- 分隔线 `#54545866`、开关关轨 `#39393d`（Apple 官方值）
- 两通道都带 `color-scheme`，原生控件/滚动条自动配套；Tailwind preset 侧 `darkMode: ['selector','[data-theme="dark"]']`，且颜色类名本身即 var()，无需 `dark:` 前缀即翻转

## 技术栈约定

- 示例为原生 HTML + CSS，可直接平移进 Next.js / React / Vue 等任何框架
- 大量使用 Tailwind 任意值语法（`bg-[#202020]`、`md:text-[40px]`），纯 CSS 项目直译即可
- 图标用 lucide（stroke-width 1.6–2，React 项目可用 lucide-react）
- CSS 变量命名沿用 shadcn/ui 惯例（--background/--foreground/--primary...），Tailwind 接入用 `assets/tailwind.preset.js`

## 颜色

### 基础色（:root 变量）

```css
:root {
  --radius: 1rem;                 /* 16px 基准圆角 */
  --background: #fff;
  --foreground: #1c1c1e;          /* 近黑，iOS 系统黑 */
  --card: #ffffffb8;              /* 卡片底 72% 白 */
  --card-foreground: #1c1c1e;
  --popover: #ffffffeb;           /* 弹层 92% 白 */
  --popover-foreground: #1c1c1e;
  --primary: #007aff;             /* iOS 系统蓝 */
  --primary-foreground: #fff;
  --secondary: #fff9;             /* 62.5% 白 */
  --secondary-foreground: #1c1c1e;
  --muted: #7474801f;
  --muted-foreground: #8e8e93;    /* iOS 系统灰 */
  --accent: #007aff14;            /* 8% 蓝 */
  --accent-foreground: #007aff;
  --destructive: #ff3b30;         /* iOS 红 */
  --destructive-foreground: #fff;
  --border: #3c3c4321;            /* 13% 深灰，iOS 分隔线 */
  --input: #fffc;
  --ring: #007aff;
  --chart-1: #007aff; --chart-2: #34c759; --chart-3: #ff9500;
  --chart-4: #af52de; --chart-5: #ff2d55;   /* 图表色板 = iOS 五色 */
  --sidebar: #f2f2f7e6;           /* iOS 浅灰底 90% */
}
```

### 玻璃拟态 token

```css
:root {
  --glass-bg: #ffffffa6;            /* 65% 白 */
  --glass-bg-strong: #ffffffd9;     /* 85% 白 */
  --glass-border: #ffffffe6;        /* 90% 白边 */
  --glass-border-outer: #3c3c431a;  /* 10% 深灰外边 */
  --glass-shadow: 0 8px 32px #00000014, 0 1px 2px #0000000a;
  --glass-shadow-hover: 0 16px 48px #0000001f, 0 2px 4px #0000000f;
  --glass-blur: blur(24px) saturate(180%);
}
```

### 组件级颜色（Tailwind 任意值，可直接复用）

| 用途 | 值 |
|---|---|
| 主按钮底 | `bg-[#202020]`，hover `#383838`，disabled `#B2B2B2` |
| 主按钮阴影 | `shadow-[0_2px_0_0_rgba(187,187,187,0.05)]` |
| 深色卡（榜首卡） | `bg-[#111111]` |
| 深色卡内次级文字 | `text-white/60` |
| 深色卡分隔线 | `border-white/10` |
| 输入容器边框 | `border-[#E6E9EF]`（浅蓝灰） |
| 图标按钮边框 | `border-[#E4E4E4]` |
| 榜单行分隔线 | `border-black/[0.06]` |
| 榜单名次数字 | `text-black/25` |
| 正文副标题 | `text-black/50` |
| 导航链接 | `color:#0000009e`（62% 黑），active `#000000f0`（94% 黑） |
| NEW 徽章底 | `#00000013`（7.5% 黑） |

### 渐变

```css
/* 渐变文字（135deg，iOS 色） */
.text-gradient-blue   { background:linear-gradient(135deg,#007aff,#5ac8fa);
                        -webkit-background-clip:text; color:transparent; }
.text-gradient-purple{ background:linear-gradient(135deg,#af52de,#007aff);
                        -webkit-background-clip:text; color:transparent; }

/* 彩虹流光边框按钮（3s 循环滚动 background-position） */
.rainbow-border-btn { background:linear-gradient(90deg,#ff4242,#ffa142,#dada0b,#28bd28,#42d0ff,#66f,#ff42ff,#ff4242) 0 0/200% 100%;
  border-radius:20px; padding:1.5px; animation:rainbow-border 3s linear infinite; }
.rainbow-border-btn > span { background:#fff; border-radius:18.5px; color:#000000e6; font-weight:600; }

/* 彩虹辉光（按钮下方 4px 光条） */
.rainbow-glow { filter:blur(3px); opacity:.55; height:4px; border-radius:50%; /* 同上渐变 */ }

/* 安装卡辉光 */
.install-card-glow { background:linear-gradient(135deg,#007aff24,#af52de14,#ffffff80); border-radius:24px; }

/* Hero 光球（80px 大模糊装饰） */
.hero-glow { position:absolute; border-radius:50%; filter:blur(80px); opacity:.45; pointer-events:none; }
```

## 字体

```css
/* 正文（body 计算值） */
font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
font-size: 16px; line-height: 25.6px; color: #1c1c1e;

/* 展示字体（h2 计算值） */
font-family: "Outfit", -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif;

/* 可选：造字工房中文自定义字体两枚（.otf，正文不依赖） */
ChuangJiHei（造字工房创际黑）、BoHeHaiYan（造字工房薄荷海盐）
/* 衬线点缀字体 */ Literata 600
```

### 字号阶梯（实测计算值）

| 元素 | Tailwind 类 | 计算值 |
|---|---|---|
| H1（桌面） | `text-[30px] sm:text-[44px] md:text-[56px] md:leading-[64px] font-[500] tracking-0` | 56px / 64px / 500 / **-1.96px** |
| H2 | `text-[32px] md:text-[40px] leading-[1.3] font-medium text-black` | 40px / 52px / 500 / **-1.12px** |
| H3（卡片标题） | — | 16–22px / 600 |
| Tab | `text-[15px]` | 15px / 24px；选中 `font-medium text-black`，未选 `text-black/40 hover:text-black/70` |
| 导航链接 | `.nav-link` | 14px / 400 / **-0.14px** / 62% 黑 |
| 正文 | `text-[15px] leading-[22px]` | 15px / 22px / 50% 黑 |
| 辅助小字 | `text-[12px]`、`text-[11px]` | 12px / 11px |
| NEW 徽章 | `.nav-new-badge` | 7px / 600 / letter-spacing .04em |

## 圆角

- 胶囊件（按钮/徽章/输入容器）：`rounded-full`
- 榜单榜首卡：`rounded-[12px]`；图标 `rounded-[8px]`–`rounded-[10px]`
- glass-card：20px；rainbow 按钮：外 20px 内 18.5px；install-card-glow：24px
- 基准变量 `--radius: 1rem`

## 阴影（全部 8% 上下透明度，多层叠加）

```css
/* glass-card 静态：内嵌高光 + 内嵌下暗 + 两层外阴影 */
box-shadow: inset 0 1px #ffffffe6, inset 0 -1px #0000000a,
            0 4px 24px #0000000f, 0 1px 2px #0000000a;
/* glass-card hover */
box-shadow: inset 0 1px #fffffff2, inset 0 -1px #00000008,
            0 12px 40px #0000001a, 0 2px 6px #0000000f;
/* glass-pill */
box-shadow: 0 2px 8px #0000000f, inset 0 1px #ffffffe6;
/* glass-strong */
box-shadow: 0 12px 40px #0000001a, 0 1px 3px #0000000d;
/* 蓝色按钮辉光 */
box-shadow: 0 2px 8px #007aff40;  /* hover: 0 4px 16px #007aff59 */
/* 登录按钮 */
box-shadow: 0 2px #bbbbbb0d;
```

## 布局

- 内容容器：`max-w-[1280px]`，页面级 `margin: 0 max(48px, 50% - 640px)`
- Hero 文本容器：`max-w-[1100px]`，居中，`pt-[140px] md:pt-[200px]`
- 导航高度：`min-height: 60px`，`padding: 10px 0`
- 中屏断点：`min-[1100px]`（导航展开）、`min-[1280px]`（logo 放大）——自定义断点
- 榜单区：左 346px 深色冠军卡 + 右侧列表网格 `md:grid-cols-2 gap-x-8`
