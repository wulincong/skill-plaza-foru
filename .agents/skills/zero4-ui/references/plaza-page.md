# Skill 广场页（/skills）设计 — 卡片/列表双视图

广场页（排序 tab + 卡片/列表双视图）完整方案。做「Skill 广场 / 应用市场 / 插件商店」类页面时读本文件。

demo 对照：`assets/plaza-demo.html`（本库自制，列表⇄卡片双视图实时可切）。

## 页面骨架

```
main
├── 页头：H1「全部技能」 + 副标题「简介 · 共 N 个技能」同一基线排布
├── 工具栏（桌面一行，lg 以下拆成移动版搜索+筛选）
│   ├── 排序 tab 组：全部 / 近期飙升 / 下载量 / 最近上新
│   ├── 筛选下拉 ×3：所有来源 / 所有场景分类 / 不限 API Key
│   ├── 搜索框（flex-1 撑满剩余宽度）
│   └── 视图切换器：列表 ⇄ 卡片
└── 内容区：列表视图 或 卡片网格
```

容器与入场：

```css
.page-content-container { width:100%; max-width:1280px;
  margin: 0 max(80px, 50% - 640px); padding: 0; }   /* 桌面；移动端 0 auto + padding 16px */
.animate-glass-reveal { opacity:0; animation: glassReveal .7s cubic-bezier(.16,1,.3,1) forwards; }
/* 页头 pt-20 md:pt-28（避开 60px 固定导航） */
```

## 页头（标题与副标题基线对齐）

```html
<div class="flex flex-wrap items-baseline gap-x-[14px] gap-y-[6px]">
  <h1 class="text-[32px] font-medium tracking-tight text-foreground">全部技能</h1>
  <p class="text-[14px] font-medium text-[rgba(0,0,0,0.55)] leading-relaxed">
    快速发现专家技能，让 AI 从通用走向专用<span class="text-[rgba(0,0,0,0.35)]"> · 共 19.5 万 个技能</span>
  </p>
</div>
```

## 排序 Tab 组（浅灰块选中，非下划线式）

```html
<div class="flex items-center gap-[16px] shrink-0">
  <!-- 选中 -->
  <button class="h-[34px] px-[12px] rounded-[8px] text-[13px] font-medium transition-colors duration-150
    whitespace-nowrap bg-[rgba(0,0,0,0.06)] text-[rgba(0,0,0,0.9)]">全部</button>
  <!-- 未选中 -->
  <button class="h-[34px] px-[12px] rounded-[8px] text-[13px] font-medium transition-colors duration-150
    whitespace-nowrap text-[rgba(0,0,0,0.55)] hover:text-[rgba(0,0,0,0.85)] hover:bg-[rgba(0,0,0,0.03)]">下载量</button>
</div>
```

## 筛选下拉按钮（shadcn Select 触发器）

```html
<button class="flex items-center justify-between gap-2 h-[40px] border rounded-[12px] py-2 px-[14px]
  whitespace-nowrap bg-white border-[rgba(0,0,0,0.08)] text-[14px] text-[rgba(0,0,0,0.9)]
  transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-black/10">
  <span>所有来源</span>
  <svg class="lucide lucide-chevron-down h-4 w-4 opacity-50"/><!-- 或 Check 图标表示已选筛选 -->
</button>
```

## 搜索框（40px 高、12px 圆角、左内嵌图标）

```html
<div class="relative flex-1 min-w-0">
  <svg class="lucide lucide-search pointer-events-none absolute left-[13px] top-1/2 h-[16px] w-[16px]
    -translate-y-1/2 text-[rgba(0,0,0,0.32)]"/>
  <input placeholder="搜索技能名称、描述或关键词…"
    class="h-[40px] w-full rounded-[12px] border border-[rgba(0,0,0,0.08)] bg-white pl-[38px] pr-[14px]
    text-[14px] text-[rgba(0,0,0,0.9)] outline-none placeholder:text-[rgba(0,0,0,0.35)]
    focus:border-black/20"/>
</div>
```

## ⭐ 视图切换器（iOS 分段控件模式，本页核心交互）

```html
<!-- 容器：4% 黑底胶囊，内边 3px -->
<div class="flex h-[34px] items-center gap-[3px] rounded-[10px] bg-[rgba(0,0,0,0.04)] p-[3px] shrink-0">
  <!-- 选中态：白色浮起小块 + 浅投影 -->
  <button aria-label="列表" title="列表" aria-pressed="true"
    class="flex items-center justify-center gap-[6px] rounded-[7px] text-[13px] font-medium
    transition-all duration-200 h-[28px] w-[28px] bg-white text-[rgba(0,0,0,0.85)]
    shadow-[0_1px_3px_rgba(0,0,0,0.1)]">
    <svg class="lucide lucide-list h-[15px] w-[15px]"/>
  </button>
  <!-- 未选中：无底、45% 黑，hover 70% -->
  <button aria-label="卡片" title="卡片" aria-pressed="false"
    class="flex items-center justify-center gap-[6px] rounded-[7px] text-[13px] font-medium
    transition-all duration-200 h-[28px] w-[28px] text-[rgba(0,0,0,0.45)] hover:text-[rgba(0,0,0,0.7)]">
    <svg class="lucide lucide-layout-grid h-[15px] w-[15px]"/>
  </button>
</div>
```

交互要点：切换仅交换两个按钮的类（选中方加白底+投影），视图区淡入切换；纯图标无文字（28×28），`aria-label/title` 提供语义。

### 文本分段器变体（主题切换 / 每页条数 / 认证方式）

图标款之外，带文字标签的分段器（同轨道：fill 底 3px 内边、3px 间距、7px 圆角；选中 = popover 白块 + soft 投影 + 1px separator 内描边）：

| 规格 | 按钮高 | 水平内边距 |
|---|---|---|
| 标准（30–32px） | 32px | **15px** |
| 紧凑（26px） | 26px | **13px** |

> 内边距教训：两字中文标签用 12px 会显贴边（按钮内边距与轨道同色连成一片，末位按钮右侧只剩 3px 轨道就到容器圆角，浅色下尤为明显）——CJK 标签水平内边距 ≥ 字号的 1.1 倍，实测 15px/13px 观感均衡。

## 列表视图（默认）

容器：直接纵向排列（无卡片包裹、无分隔线，靠 hover 背景色分区）。

```html
<a data-testid="skill-list-item-root" href="/skills/…"
   class="grid w-full cursor-pointer grid-cols-[40px_minmax(0,1fr)] items-start gap-x-[12px]
          px-[20px] py-[24px] text-left no-underline transition-colors duration-200
          hover:bg-[#F9F9F9] md:grid-cols-[40px_minmax(0,1fr)_auto]">
  <!-- 列1：图标 40px -->
  <img class="w-10 h-10 rounded-[8px] object-cover shrink-0 self-center" src="…">
  <!-- 列2：标题行 + 一行描述 -->
  <div class="min-w-0">
    <div class="mb-[5px] flex flex-wrap items-center gap-x-[8px] gap-y-[4px]">
      <span class="text-[16px] font-medium text-foreground truncate tracking-tight leading-[1.5]">编程专家.Skill</span>
      <!-- 已认证小图标（可选） -->
      <span class="inline-flex items-center shrink-0"><img class="w-[15px] h-[15px]" alt="已认证"></span>
      <span class="inline-flex h-[20px] items-center whitespace-nowrap rounded-[12px] border
        border-[rgba(0,0,0,0.08)] px-[8px] text-[10px] leading-none text-[rgba(0,0,0,0.4)]">开发编程</span>
    </div>
    <p class="min-h-[19px] line-clamp-1 text-[12.5px] font-normal leading-[1.55] text-[rgba(0,0,0,0.52)]">一行描述…</p>
  </div>
  <!-- 列3（md+）：元数据三格（星标/下载/来源） -->
  <div class="hidden shrink-0 self-start items-center justify-end pt-[4px] text-[12px] font-light
       text-[rgba(0,0,0,0.4)] md:flex md:min-w-[206px]">
    <div class="grid grid-cols-[60px_72px_74px] items-center gap-x-2">
      <span class="flex items-center gap-1.5"><svg class="lucide lucide-star h-3 w-3"/><span class="tabular-nums">346</span></span>
      <span class="flex items-center gap-1.5"><svg class="lucide lucide-download h-3 w-3"/><span class="tabular-nums">337.1 万</span></span>
      <span class="whitespace-nowrap">Zero4-UI</span>
    </div>
  </div>
</a>
```

## 卡片视图

网格容器：

```html
<div class="grid grid-cols-1 gap-[16px] sm:grid-cols-2 xl:grid-cols-3">
```

卡片（白底描边浅卡，非玻璃卡；hover 加深边框 + 浅投影）：

```html
<a data-testid="skill-grid-card" href="/skills/…"
   class="group flex h-full flex-col rounded-[12px] border border-[rgba(0,0,0,0.06)] bg-white
          px-[20px] py-[24px] no-underline transition-all duration-200
          hover:border-[rgba(0,0,0,0.12)] hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
  <!-- 头部：图标 + 标题 + 分类徽章 -->
  <div class="flex items-start gap-[12px]">
    <img class="w-10 h-10 rounded-[8px] object-cover shrink-0">
    <div class="min-w-0 flex-1">
      <div class="flex flex-wrap items-center gap-x-[6px] gap-y-[3px]">
        <span class="truncate text-[15px] font-medium leading-[1.4] tracking-tight text-foreground">编程专家.Skill</span>
        <span class="inline-flex items-center shrink-0"><img class="w-[15px] h-[15px]" alt="已认证"></span>
      </div>
      <div class="mt-[6px] flex flex-wrap items-center gap-x-[8px] gap-y-[4px]">
        <span class="inline-flex h-[20px] items-center rounded-[12px] border border-[rgba(0,0,0,0.08)]
          px-[8px] text-[10px] leading-none text-[rgba(0,0,0,0.4)]">开发编程</span>
        <!-- 可选：需配置 Key 徽章（见下） -->
      </div>
    </div>
  </div>
  <!-- 描述两行截断 -->
  <p class="mt-[8px] line-clamp-2 text-[13px] font-normal leading-[1.55] text-[rgba(0,0,0,0.55)]">描述…</p>
  <!-- 底部元数据（mt-auto 可选；规格 mt-[20px]） -->
  <div class="mt-[20px] flex items-center gap-x-[12px] text-[12px] font-light leading-[1.4] text-[rgba(0,0,0,0.4)]">
    <span class="flex items-center gap-1.5"><svg class="lucide lucide-star h-3 w-3"/><span class="tabular-nums">346</span></span>
    <span class="flex items-center gap-1.5"><svg class="lucide lucide-download h-3 w-3"/><span class="tabular-nums">337.1 万</span></span>
    <span class="whitespace-nowrap">Zero4-UI</span>
  </div>
</a>
```

## 徽章体系

| 徽章 | 样式 |
|---|---|
| 分类 | 20px 高、12px 圆角、8% 黑描边、10px 字、40% 黑字（见上） |
| 已认证 | 15×15 认证图标（无文字），跟在标题后 |
| 需配置 API Key | 琥珀胶囊：`bg-[#fff4e5] text-[#d97706] border-[rgba(217,119,6,0.15)] h-[20px] rounded-[20px] px-[9px] text-[10px]` + 10px 钥匙图标，带 `title="该 Skill 需要配置 API Key"` |
| 字母头像回退 | 无图标时显示首字母色块：iOS 系统色 10% 底 + 系统色字，如 `background:rgba(52,199,89,0.1); color:#34c759`，40px 圆角 8px、14px 粗体。色板轮换用 --chart-1~5（#007aff/#34c759/#ff9500/#af52de/#ff2d55） |

## 数字与文案规范

- 所有统计数字 `tabular-nums`（星标数、下载量），单位「万」跟在数字后（`337.1 万`）
- 下载量/星标用 lucide star + download 12px 图标 + `gap-1.5`
- 描述：列表视图 `line-clamp-1`、12.5px、52% 黑；卡片视图 `line-clamp-2`、13px、55% 黑
- 空态/计数用 35% 黑（`共 19.5 万 个技能`）

## 与首页榜单行的区别

首页榜单行（带编号 01/02、底部分隔线、行高 py-4~5）是「排行榜」语言；广场列表行（无编号、无分隔线、hover 整行变 #F9F9F9、py-6、三列元数据右对齐）是「目录」语言。两者不要混用。
