# 页面骨架 HTML 片段（Tailwind 布局参考）

以下为典型页面骨架结构（lucide svg 已省略内部 path），可直接作布局参考。

## 页面骨架

```html
<body>
  <header class="fixed left-0 right-0 z-50 nav-header nav-header-default">…</header>
  <main class="flex-1 flex flex-col">
    <div class="relative">
      <section class="relative overflow-clip pt-[140px] md:pt-[200px]">…Hero…</section>
      …各区块 section…
    </div>
  </main>
  <footer class="footer-glass" role="contentinfo">…</footer>
</body>
```

## 导航栏（三段式：logo | 绝对居中菜单 | 操作区）

```html
<header class="fixed left-0 right-0 z-50 nav-header nav-header-default">
  <div class="nav-container relative">
    <!-- 左：logo（+ 移动端菜单按钮，min-[1100px] 隐藏） -->
    <div class="flex items-center gap-3 shrink-0">
      <div class="min-[1100px]:hidden">
        <button class="-ml-2 flex h-10 w-10 cursor-pointer items-center justify-center
          rounded-full transition-colors hover:bg-black/[0.04]" aria-label="打开导航菜单">
          <svg class="lucide lucide-menu h-5 w-5">…</svg>
        </button>
      </div>
      <a aria-label="Zero4-UI 首页" href="/" class="group flex items-center gap-2">
        <img alt="Zero4-UI" class="h-7 min-[1280px]:h-8 object-contain" src="…">
      </a>
    </div>

    <!-- 中：绝对定位居中（不随两侧宽度变化跳动） -->
    <div class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 max-w-[calc(100%-320px)]">
      <nav class="hidden min-[1100px]:flex items-center gap-1 whitespace-nowrap" aria-label="主导航">
        <div class="relative">
          <button id="nav-skills-trigger" class="nav-link" aria-haspopup="menu" aria-expanded="false">
            技能 <svg class="lucide lucide-chevron-down h-3.5 w-3.5 transition-transform duration-200"/>
          </button>
          <!-- mega 菜单挂载点 -->
        </div>
        <a href="/plugins" class="nav-link">
          <span class="nav-primary-link-label">插件<span class="nav-new-badge">NEW</span></span>
        </a>
        <a href="/pricing" class="nav-link"><span class="nav-primary-link-label">定价</span></a>
        <!-- … -->
      </nav>
    </div>

    <!-- 右：主按钮 + 圆形图标按钮 -->
    <div class="shrink-0">
      <div class="flex items-center gap-2 md:gap-5">
        <button class="… bg-[#202020] …" aria-label="发布 Skill">
          <svg class="lucide lucide-plus w-5 h-5"/><span class="hidden md:inline">发布 Skill</span>
        </button>
        <button class="relative inline-flex items-center justify-center w-9 h-9 rounded-full
          bg-white border border-[#E4E4E4] transition-colors duration-250 hover:bg-[#F5F5F5]">
          <!-- 头像/铃铛 -->
        </button>
      </div>
    </div>
  </div>
</header>
```

## Hero 区（居中 + 逐字 H1 + 副标题 + 安装胶囊 + 能力轮播）

```html
<div class="relative">
  <section class="relative overflow-clip pt-[140px] md:pt-[200px]">
    <div class="relative z-10 mx-auto max-w-[1280px] -translate-y-5 px-4 text-center md:px-0">
      <div class="mx-auto max-w-[1100px]">
        <h1 aria-label="让你的 AI 装上 Zero4-UI，解锁更多能力"
            class="m-0 flex items-center justify-center font-sans text-[30px] font-[500]
                   leading-[1.15] tracking-0 text-black sm:text-[44px] md:text-[56px] md:leading-[64px]">
          <span aria-hidden="true" class="flex w-full flex-col items-center justify-center lg:flex-row">
            <span class="inline-flex shrink-0">
              <!-- 每字一个 span，JS 控制 opacity/filter/transform 逐字入场 -->
              <span style="opacity:1; filter:blur(0); transform:none">让</span>
              <span style="opacity:1; filter:blur(0); transform:none">你</span>…
            </span>
          </span>
        </h1>
        <p class="m-0 text-[15px] leading-[22px] text-black/50">让专业能力被使用、被复用、被变现</p>
        <!-- 安装胶囊（见 components.md §4） -->
      </div>
      <!-- 核心能力轮播区 -->
    </div>
  </section>
</div>
```

## 榜单区结构（Tab + 冠军卡 + 列表网格）

```html
<section>
  <h2 class="text-[32px] font-medium leading-[1.3] text-black md:text-[40px]">发现当下值得使用的 Skill</h2>
  <p class="m-0 text-[15px] leading-[22px] text-black/50">从近期趋势和下载热度中，快速找到值得尝试的 Skill。</p>

  <div role="tablist" aria-label="首页技能榜单">
    <button role="tab" aria-selected="true"  class="… font-medium text-black">近期飙升</button>
    <button role="tab" aria-selected="false" class="… text-black/40 hover:text-black/70">下载热榜</button>
  </div>
  <a href="/skills?sortBy=trending" class="…">查看更多</a>

  <div role="tabpanel" class="mt-6">
    <div class="flex flex-col gap-6 xl:flex-row">
      <!-- 左：冠军深色卡 346px（components.md §5） -->
      <!-- 右：grid min-w-0 flex-1 grid-cols-1 md:grid-cols-2 md:gap-x-8，每行榜单行 -->
    </div>
  </div>
</section>
```

## 页脚结构

```html
<footer class="footer-glass">
  <a aria-label="Zero4-UI 首页" href="/"><img alt="Zero4-UI" …></a>
  <p>站点一句话简介</p>
  <h3>快捷入口</h3> <!-- 服务协议 / 隐私协议 / 建议反馈 -->
  <h3>友情链接</h3>
  <p>来源声明…</p>
  <p>Copyright © 2026 Zero4-UI. …</p>
</footer>
```

## 无障碍与埋点细节（工程实践）

- 所有可交互元素带 `aria-label`（中文），下拉按钮带 `aria-haspopup/aria-expanded/aria-controls`
- 埋点属性：`dt-eid`（事件 id）+ `dt-remark`（分号分隔键值），如 `dt-eid="home-ranking-top-card" dt-remark="tab=trending;skill=user_x/xxx"`
- Tab 面板 `tabindex="0"`，可聚焦
- 装饰图 `aria-hidden="true"` + `draggable="false"` + `pointer-events-none select-none`
- 数字统计用 `tabular-nums` 保证对齐
