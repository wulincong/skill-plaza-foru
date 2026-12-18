# 组件配方（CSS + Tailwind 类，可直接复用）

## 1. 固定玻璃导航栏

```css
/* 原生 CSS 版 */
.nav-header {
  position: fixed; left: 0; right: 0; z-index: 50;
  top: var(--top-banner-h, 0px);
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
  background: rgba(255,255,255,0.72);            /* #ffffffb8 */
  border-bottom: 1px solid transparent;
  transition: top .5s cubic-bezier(.25,1,.5,1),
              background-color .3s cubic-bezier(.25,1,.5,1),
              border-color .3s cubic-bezier(.25,1,.5,1);
}
.nav-header-scrolled {                            /* 滚动后加深 */
  background: rgba(255,255,255,0.94);             /* #fffffff0 */
  border-bottom-color: rgba(0,0,0,0.07);          /* #00000012 */
}
.nav-container {
  display: flex; justify-content: space-between; align-items: center;
  max-width: 1280px; min-height: 60px;
  margin: 0 max(48px, 50% - 640px); padding: 10px 0;
}
```

导航链接（14px、-0.01em、62% 黑，active 加粗并显示下划线光标）：

```css
.nav-link {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  height: 40px; padding: 0 10px; font-size: 14px; font-weight: 400;
  letter-spacing: -0.01em; color: rgba(0,0,0,0.62);               /* #0000009e */
  text-decoration: none; position: relative; border-radius: 0; cursor: pointer;
  transition: color .2s cubic-bezier(.25,1,.5,1);
}
.nav-link-active { color: rgba(0,0,0,0.94); font-weight: 500; }    /* #000000f0 */
.nav-link-active::after { opacity: 1; transform: translate(50%) scaleX(1); }
```

NEW 角标（24×12 胶囊，7px 字）：

```css
.nav-new-badge {
  position: absolute; top: -7px; right: -22px;
  display: inline-flex; align-items: center; justify-content: center;
  width: 24px; height: 12px; border-radius: 999px;
  background: rgba(0,0,0,0.075);                                  /* #00000013 */
  color: rgba(0,0,0,0.52); letter-spacing: .04em;
  font-size: 7px; font-weight: 600; line-height: 1;
  pointer-events: none; user-select: none;
}
```

## 2. 主按钮（黑色胶囊）与次按钮

```html
<!-- 发布 Skill 主按钮 -->
<button class="inline-flex items-center justify-center gap-1 h-9 rounded-full w-9 px-0
  md:w-auto md:px-4 text-[14px] font-medium transition-all duration-250
  shadow-[0_2px_0_0_rgba(187,187,187,0.05)] bg-[#202020] text-white
  hover:bg-[#383838] active:scale-[0.97] cursor-pointer">
  <svg class="lucide lucide-plus w-5 h-5"><!-- + 图标 --></svg>
  <span class="hidden md:inline">发布 Skill</span>
</button>

<!-- 蓝色变体（nav-publish-btn，旧版用 iOS 蓝） -->
.nav-publish-btn {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 8px 20px; border-radius: 980px; border: none;
  background: #007aff; color: #fff; font-size: 13px; font-weight: 600;
  letter-spacing: -0.01em; box-shadow: 0 2px 8px rgba(0,122,255,0.25);
  transition: all .3s cubic-bezier(.34,1.56,.64,1);
}
.nav-publish-btn:hover { background: #0071e3; transform: scale(1.03);
                         box-shadow: 0 4px 16px rgba(0,122,255,0.35); }

<!-- 登录次按钮（白底描边胶囊） -->
.nav-login-btn {
  display: inline-flex; justify-content: center; align-items: center; gap: 4px;
  height: 36px; padding: 6px 16px; border-radius: 100px;
  background: #fff; color: rgba(0,0,0,0.9); border: 1px solid #e6e9ef;
  font-size: 14px; font-weight: 500;
  box-shadow: 0 2px rgba(187,187,187,0.05);
  transition: all .3s cubic-bezier(.34,1.56,.64,1);
}
.nav-login-btn:hover { background: #f5f5f5; }

<!-- 图标按钮（圆形 40px，无底 hover 4% 黑） -->
class="-ml-2 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full
  transition-colors hover:bg-black/[0.04]"
```

## 3. 玻璃卡片四件套

```css
/* 通用玻璃面 */
.glass {
  background: var(--glass-bg);               /* rgba(255,255,255,0.65) */
  border: 1px solid var(--glass-border);
  box-shadow: var(--glass-shadow);
  backdrop-filter: var(--glass-blur);        /* blur(24px) saturate(180%) */
}

/* 可交互卡片（20px 圆角 + 弹簧上浮） */
.glass-card {
  background: var(--glass-bg);
  border: 1px solid var(--glass-border);
  backdrop-filter: var(--glass-blur);
  border-radius: 20px;
  transition: transform .45s cubic-bezier(.34,1.56,.64,1),
              box-shadow .45s cubic-bezier(.25,1,.5,1);
  box-shadow: inset 0 1px rgba(255,255,255,0.9),
              inset 0 -1px rgba(0,0,0,0.04),
              0 4px 24px rgba(0,0,0,0.06),
              0 1px 2px rgba(0,0,0,0.04);
}
.glass-card:hover {
  transform: translateY(-3px) scale(1.005);
  box-shadow: inset 0 1px rgba(255,255,255,0.95),
              inset 0 -1px rgba(0,0,0,0.03),
              0 12px 40px rgba(0,0,0,0.1),
              0 2px 6px rgba(0,0,0,0.06);
}

/* 小药丸（徽章/悬浮操作） */
.glass-pill {
  backdrop-filter: blur(12px) saturate(160%);
  background: rgba(255,255,255,0.7);         /* #ffffffb3 */
  border: 1px solid rgba(255,255,255,0.85);  /* #ffffffd9 */
  box-shadow: 0 2px 8px rgba(0,0,0,0.06), inset 0 1px rgba(255,255,255,0.9);
}

/* 强玻璃（大弹层） */
.glass-strong {
  background: var(--glass-bg-strong);        /* 85% 白 */
  backdrop-filter: blur(32px) saturate(200%);
  border: 1px solid rgba(255,255,255,0.95);
  box-shadow: 0 12px 40px rgba(0,0,0,0.1), 0 1px 3px rgba(0,0,0,0.05);
}

/* 深色玻璃导航（iOS 灰白） */
.glass-nav {
  backdrop-filter: saturate(180%) blur(24px);
  background: rgba(242,242,247,0.78);        /* #f2f2f7c7 */
  border-bottom: .5px solid rgba(60,60,67,0.1);
  box-shadow: inset 0 .5px rgba(255,255,255,0.6);
}
```

## 4. 复制安装胶囊（Hero 核心 CTA）

外层白底描边胶囊 h-12 + 内嵌黑按钮 h-9 + 中间代码文字截断：

```html
<div class="relative flex h-12 w-full max-w-[605px] items-center gap-3 overflow-hidden
  rounded-full border border-[#E6E9EF] bg-white py-[5px] pl-5 pr-[5px]">
  <span class="truncate font-mono text-[13px] text-black/50">
    根据 README 安装指引安装…
  </span>
  <button class="relative z-10 flex h-9 shrink-0 items-center rounded-full bg-[#202020]
    px-5 text-[14px] font-medium leading-[22px] text-white transition-colors duration-150
    enabled:hover:bg-[#383838] disabled:cursor-not-allowed disabled:bg-[#B2B2B2]">
    复制给 AI 安装
  </button>
</div>
```

## 5. 榜单冠军深色卡 + 列表行

```html
<!-- 冠军卡：346px 宽深色卡 + 背景图 + 白/60 文字 -->
<div class="relative min-h-[320px] w-full shrink-0 overflow-hidden rounded-[12px]
  bg-[#111111] p-5 xl:w-[346px]">
  <img class="pointer-events-none absolute inset-0 h-full w-full select-none object-cover" ...>
  <div class="relative flex h-full min-h-[280px] flex-col">
    <span class="text-[11px] font-medium text-white/60">飙升榜首</span>
    <img class="w-12 h-12 rounded-[10px] object-cover shrink-0" ...>          <!-- 图标 -->
    <a class="mt-4 line-clamp-2 text-[22px] font-semibold leading-tight text-white
      transition-opacity hover:opacity-70">育儿专家</a>
    <p class="mt-3 line-clamp-3 text-[12px] leading-relaxed text-white/60">…</p>
    <div class="mt-auto flex items-end justify-between gap-4 border-t border-white/10 pt-4">
      <span class="truncate text-[12px] text-white/60">作者</span>
      <span class="flex shrink-0 items-center gap-1.5 text-white">
        <svg class="lucide lucide-download h-3.5 w-3.5" stroke-width="1.6"/>
        <span class="text-[14px] font-semibold tabular-nums">72.8 万</span>  <!-- 数字等宽 -->
      </span>
    </div>
  </div>
</div>

<!-- 列表行：编号 + 图标 + 标题 + 作者·分类 + 下载量，底部分隔线 -->
<div class="group flex min-w-0 items-center border-b border-black/[0.06] py-4 md:py-5">
  <span class="w-7 shrink-0 text-[12px] tabular-nums text-black/25">01</span>
  <img class="w-10 h-10 rounded-[8px] object-cover shrink-0">
  <div class="ml-3 min-w-0 flex-1">
    <div class="truncate text-[15px] font-medium">技能名</div>
    <div class="truncate text-[12px] text-black/40">作者 · 分类</div>
  </div>
  <span class="text-[13px] tabular-nums text-black/60">72.8 万</span>
</div>
```

## 6. Tab 下划线切换器

```html
<div role="tablist" class="flex gap-8">
  <button role="tab" aria-selected="true"
    class="relative pb-3 text-[15px] font-medium text-black
      focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:ring-offset-4">
    近期飙升
    <!-- 下划线：absolute 底部黑条，spring 进出 -->
  </button>
  <button role="tab" aria-selected="false"
    class="relative pb-3 text-[15px] text-black/40 transition-colors hover:text-black/70">
    下载热榜
  </button>
</div>
```

## 7. 玻璃页脚

```css
.footer-glass {
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  background: rgba(255,255,255,0.8);          /* #fffc */
  border-top: 1px solid rgba(0,0,0,0.08);     /* #00000014 */
  margin-top: auto;                            /* flex 布局贴底 */
}
```

## 8. Hero 大标题（逐字入场，详见 animations.md）

```html
<h1 class="m-0 flex items-center justify-center font-sans text-[30px] font-[500]
  leading-[1.15] tracking-0 text-black sm:text-[44px] md:text-[56px] md:leading-[64px]">
  <!-- 每个字一个 span，JS 逐个设置 opacity/blur/transform 完成入场 -->
</h1>
```

## 9. 图标规范

- 全站 lucide-react；导航图标 `h-3.5 w-3.5`（chevron），按钮图标 `w-5 h-5`
- stroke-width：UI 控件 2，内容区装饰 1.6
- 颜色跟 `currentColor`，靠父级 `text-black/40` 等控制

> 本文件只覆盖基础件。其余组件按族分文档：表单输入/弹层反馈/状态反馈 11 件（Switch、Checkbox、Radio、Select、Toast、Modal、Sheet、Tooltip、Skeleton、Empty、Progress）→ `references/forms-feedback.md`；数据展示（Table/Pagination）→ `references/data-table.md`；图标 → `references/icons.md`。对应 demo：`assets/form-feedback-demo.html`、`assets/components-extra.html`、`assets/data-table.html`、`assets/icons.html`。
