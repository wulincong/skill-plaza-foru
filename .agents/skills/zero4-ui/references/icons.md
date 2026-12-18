# 图标库（SF Symbols 风格线性图标，82 个）

## 是什么 / 为什么不是 SF Symbols

Apple 的 **SF Symbols 是私有版权资产**（仅限配合 Apple 平台/软件使用，禁止打包再分发），所以本库改用 **Lucide v0.544.0（ISC License，含 Feather MIT 继承条款）**——视觉规格与 SF Symbols 几乎一致：

| 规格 | 值（两套通用） |
|---|---|
| 网格 / 视框 | 24 × 24 |
| 描边宽度 | 2（细 1.5 / 粗 2.5） |
| 端点 / 转角 | `stroke-linecap="round"` + `stroke-linejoin="round"` |
| 颜色 | `stroke="currentColor"` → 跟随文字色 / 主题自动翻转 |
| 填充 | `fill="none"`（纯线性） |

文件位置：`assets/icons/<name>.svg`（82 个 + `LICENSE-lucide.txt`）。总览页：`assets/icons.html`（搜索过滤 / 点击复制名称 / 尺寸·粗细·颜色规范演示 / 明暗主题）。

## 用法

```html
<!-- 推荐：直接内联 SVG（改自 icons/*.svg，颜色交给 currentColor） -->
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
     stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="m9 18 6-6-6-6"/>
</svg>

<!-- 或 <img>（颜色固定；暗色需两份或 CSS filter invert） -->
<img src="icons/check.svg" width="20" height="20" alt="完成">
```

尺寸规范：**16（行内）/ 20（按钮·输入框）/ 24（工具栏·空态）/ 32（强调）**。颜色走 token：次级 `var(--text-secondary)`、弱化 `var(--text-muted)`、成功 `--color-ios-green`、警告 `--color-ios-orange`、错误 `--color-ios-red`、品牌 `--color-primary`。

## 分类与文件名（lucide kebab-case）

| 分类 | 图标 |
|---|---|
| 箭头/导航 | chevron-right, chevron-left, chevron-up, chevron-down, arrow-right, arrow-left, arrow-up-right, external-link, menu |
| 基础操作 | search, x, check, plus, minus, ellipsis, ellipsis-vertical, copy, clipboard, trash-2, pencil, download, upload, share-2, refresh-cw, log-out, filter, sliders-horizontal, link |
| 通信 | mail, message-circle, send, bell, bell-off, at-sign |
| 文件/数据 | file-text, folder, image, paperclip, database, code, terminal |
| 媒体 | play, pause, star, heart, eye, eye-off, clock, calendar |
| 用户 | user, users, user-plus, smile |
| 状态/提示 | info, circle-alert, triangle-alert, circle-check, circle-x, circle-help, loader-circle |
| 技术/安全 | github, git-branch, cpu, zap, bot, sparkles, key-round, lock, shield-check, settings, globe |
| 主题/本地化 | sun, moon, monitor, languages |
| 布局/容器 | layout-grid, list, house, book-open, tag, package, layers |

## SF Symbols → 本库 映射（常用）

写惯 SwiftUI / 需要"苹果味"命名时对照：

| SF Symbol | 本库文件 | | SF Symbol | 本库文件 |
|---|---|---|---|---|
| chevron.right / left / up / down | chevron-right … | | arrow.clockwise | refresh-cw |
| arrow.right / left | arrow-right / arrow-left | | square.and.arrow.up | share-2 |
| arrow.up.right | arrow-up-right | | square.and.arrow.down | download |
| xmark | x | | square.and.arrow.up.on.square | external-link |
| checkmark | check | | doc.on.doc | copy |
| plus / minus | plus / minus | | doc.on.clipboard | clipboard |
| ellipsis | ellipsis | | pencil / square.and.pencil | pencil |
| ellipsis.vertical | ellipsis-vertical | | trash | trash-2 |
| magnifyingglass | search | | line.3.horizontal | menu |
| gearshape / gearshape.fill | settings | | slider.horizontal.3 | sliders-horizontal |
| line.3.horizontal.decrease | filter | | link | link |
| envelope | mail | | paperclip | paperclip |
| message / message.fill | message-circle | | paperplane | send |
| bell / bell.slash | bell / bell-off | | at | at-sign |
| doc.plaintext | file-text | | folder | folder |
| photo | image | | database（无官方对应） | database |
| chevron.left.forwardslash.chevron.right | code | | terminal（无官方对应） | terminal |
| play.fill / pause.fill | play / pause | | star / star.fill | star |
| heart / heart.fill | heart | | eye / eye.slash | eye / eye-off |
| clock | clock | | calendar | calendar |
| person / person.2 / person.badge.plus | user / users / user-plus | | face.smiling | smile |
| info.circle | info | | exclamationmark.circle | circle-alert |
| exclamationmark.triangle | triangle-alert | | checkmark.circle | circle-check |
| xmark.circle | circle-x | | questionmark.circle | circle-help |
| arrow.triangle.2.circlepath / progress | loader-circle | | lock / lock.fill | lock |
| key | key-round | | checkmark.shield | shield-check |
| globe | globe | | sun.max / moon | sun / moon |
| desktopcomputer | monitor | | globe.asia.australia | languages |
| square.grid.2x2 | layout-grid | | list.bullet | list |
| house / house.fill | house | | book | book-open |
| tag | tag | | shippingbox | package |
| square.stack.3d.up | layers | | cpu | cpu |
| bolt.fill | zap | | sparkles | sparkles |
| person.crop.circle.badge.checkmark | （组合实现） | | arrow.right.to.line | （组合实现） |

品牌类：`github`（GitHub 徽标）。微信等国内品牌图标 Lucide 不收录，沿用内联 SVG（见 login.html 的微信图标写法）。

## 扩充图标

```bash
# 从 lucide-static 按名拉取（版本与本库保持一致）
curl -fsSL "https://unpkg.com/lucide-static@0.544.0/icons/<name>.svg" -o icons/<name>.svg
```

选名技巧：圆圈容器类用 `circle-*` 前缀（对应 SF `*.circle`）；填充态本库没有（纯线性库），需要填充感用 `stroke-width: 2.5` + `color` 加深，或换 `lucide` 的 fill 变体资源。备选免费库：Tabler（MIT，圆角风格更钝）、Phosphor（MIT，六种粗细含 fill）。
