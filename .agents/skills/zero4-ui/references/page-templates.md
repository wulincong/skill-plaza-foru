# 页面模板（登录 / 技能详情 / 设置 / 404，组合方案）

> **来源说明**：四张模板全部〔组合〕——视觉语言 100% 取自提取 token 与既有组件配方；**全部构建在 token 层之上**（`<link tokens.css>` + preset 镜像），因此天然具备暗色模式（自动/浅/深切换器 + localStorage 记忆）。技能详情页为本设计系统的独立组合稿。

| 模板 | 文件 | 核心结构 |
|---|---|---|
| 登录/注册 | `assets/login.html` | 光球氛围 + 居中玻璃认证卡 |
| 技能详情 | `assets/skill-detail.html` | 面包屑 + 头部 + 标签页 + README + 侧栏 |
| 个人设置 | `assets/settings.html` | iOS 分组列表（760px 阅读宽） |
| 404 | `assets/404.html` | 渐变大字 + 居中行动区 |

## 登录/注册（login.html）

```
呼吸光斑场(固定三斑: 左二 + 右一黄金分割点, 随机色不规则 blob) + 噪点纹理(grain) → 居中 auth-card 420px
  拟态液态玻璃卡(iOS 26): 介质层拆两片 + 铬环 + 流光(详见下节), 圆角 28px
  ┌ logo(渐变方块+辉光) + 标题「欢迎回到 Zero4-UI」+ 副标题
  ├ 登录/注册 分段切换器（切注册: 显昵称字段 / 隐忘记密码 / 按钮文案变「创建账号」）
  ├ 表单: field-label 13px + field-input 42px(聚焦蓝环, error 红边红字提示)
  ├ 主按钮 44px 蓝胶囊(全宽) → 校验通过跳转详情页
  ├ 分隔线「或使用以下方式继续」(细线 + 45% 灰文案)
  └ OAuth: GitHub / 微信 描边胶囊(等宽) + 底部条款 35% 灰
```

**呼吸光斑场（login / 404 共用）**：固定三斑构图——**左侧上下两个 + 右侧一个（色斑中心锚在水平黄金分割点 61.8%，`left: calc(61.8% - w/2)`）**。每斑为不规则 blob：宽高不等 + 八值随机圆角 + 缓慢自转，内部**偏心双色径向渐变**（`circle at 随机 25–75%`，两色从 token 调色板随机抽取，避免"中心深边缘浅"雷同）；blur(70px)。颜色/外形/渐变每次加载随机；移动保持规律小幅椭圆（±4–6.5vw / ±2.5–4.5vh，周期 14–24s 各异）。切主题时按同结构换暗色变体（1.2s 平滑）；`prefers-reduced-motion` 下静止。**之上叠一层 5–8% 透明度的 SVG feTurbulence 噪点（.grain，fixed 全屏，z 在卡片之下）——纯磨砂背景太平滑会让折射"看不见"，颗粒是被透镜位移的显影介质。**

### 拟态玻璃（液态玻璃）规格 —— login.html 实现注解

> 「改透明度 ≠ 玻璃」。iOS 26 的玻璃感来自三层可分离的机制，缺一不可：

1. **边缘折射（透镜感）**：`backdrop-filter` 内置函数无法位移像素，需引用 SVG 滤镜 `backdrop-filter: url(#lg-refract) …`。JS 用 canvas 按卡片实际尺寸生成**位移贴图**（feImage data URL）：圆角矩形 SDF 求每像素到边的内侧距离 `dist`，`t = 1 - dist/BEZEL`（0=平坦区 1=贴边），强度 `m = sin(πt)^1.25`（唇形：中带峰值、两端归零），方向 = SDF 梯度（外法线）；R/G 通道编码 XY 偏移（128=中性），`scale ≈ 2×最大位移`。物理上只有倒角有坡度 → **折射只发生在边框一圈，内部平坦不扰读**。滤镜链再加 ±8% 双 scale 位移 + feColorMatrix 通道分离 + screen 合成 = **微色差**（红/青镶边）。
2. **介质层拆两片**（折射可见性的关键）：折射与磨砂冲突——位移后的颗粒会被后置 blur 抹平。方案：`.glass-edge`（负 z，环形 mask 宽 = BEZEL+2px）只轻磨 `blur(3px)`，位移清晰可辨；`.glass-frost`（负 z，content-box mask 露出内部）`blur(10px)` 保可读。位移在倒角内缘本就归零 → 硬边界物理无缝。渐进增强：`url()` 声明前先写 blur 回退声明，Firefox/Safari 解析失败自动回落重模糊磨砂（再叠 `CSS.supports` JS 兜底）。
3. **铬环 + 流光（"活"的来源）**：`::before` 2px 环形 mask（content-box XOR）+ conic 渐变（受光侧 ≈312° 亮弧、对侧 60% 处微反光、余下暗）= 玻璃厚度感；`@property --rim-sway` 注册后 9s ±7° 缓慢摆动（reduced-motion 静止）。`::after` = 指针跟随高光（pointermove 更新 `--lx/--ly`，进入 `--sheen→1`）+ 顶部环境光；**高光强度走主题变量 `--sheen-a/--sheen-b`（浅 18%/13% 白、深仅 6%/5% 白，半径 240px）——深色下是指尖微光而非大灯泡**。参数：RADIUS=28 / BEZEL=2 / MAX_DISP=4（介质环带宽 = BEZEL+2 ≈ 4px，读作贴边细折射线；再宽会显"宽边框"，再窄透镜感消失）；**位移幅度按距边距离钳制**（向外采样 ≤ 0.8×dist，杜绝角部越界采到滤镜区外透明像素产生的灰印）；贴图随 ResizeObserver 防抖重建（尺寸/圆角变化即重建）。曾试过 ±8% 双 scale 色差链（红/青镶边），视觉上不可辨识且角部合成风险高，已删——单 feDisplacementMap 干净可靠。倒角带底色压到近透明（浅 4.5% / 深 2.5% 白），避免读成"宽边框"。

暗色：tint 换深灰半透明渐变、铬环白 42%→5%、frost `brightness(.92)`、grain 提到 8%；`--glass-*/--rim-*/--grain-a` 变量组双通道（media + data-theme）随 token 层翻转。

要点：错误态 = `border-color: var(--color-ios-red)` + 12px 红字提示（表单反馈的最小完备集）；卡片入场 `bubbleRise .5s`。

## 技能详情（skill-detail.html）

```
glass-nav → 面包屑(13px/40%黑, 斜杠分隔)
头部区(76px 渐变图标 + 名称28px + 版本mono徽章 + 绿「已通过审核」)
  元信息行: 作者(字母头像) / ↓12.4k 安装 / ♥842 星 / MIT / 更新时间
  动作: 安装 Skill(蓝胶囊+辉光) + GitHub(描边)
标签页(下划线式, active=前景色2px下划线): 详情 | 版本历史 | 评论 7
内容栅格 lg:grid-cols-[minmax(0,1fr)_300px]
  左: .markdown-body README(标题/代码块/表格/引用/有序列表——token 层原值)
  右: 安装卡(copy-pill 复制命令→图标变勾) / 元信息卡(版本·大小·许可·依赖) / 相关技能卡
```

要点：markdown-body 已 token 化（表格边框 `--color-ios-separator`、行内代码紫 8% 底、pre 用 `--color-surface-fill`、blockquote 用 `--color-primary-tint`+蓝边），暗色自动翻转。

## 个人设置（settings.html）

```
760px 单列(阅读最优宽) + iOS 分组列表
  个人资料: 48px 头像 + 名称/邮箱(mono) + 编辑按钮
  通知: 三行 Switch(审核结果/评论/产品动态)
  偏好: 界面主题 Select(★ 联动 data-theme 真实换肤) + 语言 Select
  安全: 修改密码/两步验证 行 + 右箭头(iOS chevron 行模式)
  危险区: 红描边卡片(25% 红边框) + 删除账号红按钮(红字 6% 红底)
保存按钮 → glass Toast「设置已保存」
```

要点：**主题下拉是功能件**——选择即设 `data-theme` 并记忆，是「组件 × token 层」组合的样板；行内正向状态用绿（`已开启 · TOTP`）。

## 404（404.html）

```
居中: 渐变"404"大字(clamp 96-148px, gradient-blue, glassReveal 入场)
  标题「这个页面走丢了」+ muted 描述(带 inline code 玩梗)
  行动: 返回首页(蓝胶囊) / 看看示例技能(描边)
  底部 mono 错误码 40% 文案
环境: 呼吸光斑场(同 login, 固定三斑: 左二 + 右一黄金分割点)
```

## 通用骨架（四页共享的决策）

- **接入**：`tokens.css` + Tailwind CDN（真实项目换 `tailwind.preset.js`）；自定义 CSS 只允许 `var(--*)`，零字面量颜色
- **主题切换**：右上角（无导航页）/ 导航栏内（有导航页）三段控件；`<head>` 内联脚本读 localStorage 提前设 `data-theme` 防闪烁
- **暗色零成本**：所有模板不写任何 `dark:` 前缀，翻转完全由变量完成；墨色主按钮文字用 `var(--color-background)` 实现黑白反转
- **导航页骨架**：`glass-nav` 固定 60px + 内容 `margin: 0 max(48px, 50% - 640px)`（布局 token）
