---
name: recharts-skill
description: 用 Recharts（React 图表库 3.x）画图时的选型与实现指南。把官方示例页的 103 个示例蒸馏成按使用场景检索的配方，覆盖折线、面积、柱状、组合、散点、饼、雷达、径向柱、矩形树图、旭日图，以及 Tooltip、图例、响应式、坐标轴等通用能力，每个配方可直接运行；也能落地成纯 HTML（双击即开的单文件，或免构建模板）。只要用户提到趋势、对比、排名、占比、构成、分布、相关性、目标/阈值、完成率、区间、盈亏、瀑布图、K 线、甘特图、下钻、仪表盘等可视化需求，要在 React 或纯 HTML 页面里画图表、做数据看板，或想要不依赖构建工具、离线可用的单文件图表——即使没点名 Recharts——都应先加载本技能选型，再读对应配方实现。
---

# Recharts 图表选型与实现

用 Recharts 画图分两步：**先在本文选型，再读一个配方文件落地。**「场景速查表」把官方示例页的示例按使用场景重新组织，以用户想说清的事情为检索关键词，而不是以图表组件为入口。选型阶段只读本文；定下配方后只需读对应的那一个 `.tsx` 文件。

配方在 recharts 3.11.3 上验证通过。用户项目里的版本可能更低，动手前先看一眼它的 `package.json`（见 `references/recharts-v3.md`）。目标是纯 HTML 页面时选型不变，落地方式见 `references/standalone-html.md`。

## 工作流

1. 弄清三件事：**表达意图、数据形态、使用环境**（第一步）。用户没说清意图时，从数据和他对问题的问法里推断；实在拿不准就问一句“这张图最想让读者看到什么”。
2. 用「意图 → 图表家族」定家族（第二步）。用户已经点名了图表类型（“画个饼图”）时，直接到第三步按名称找。
3. 在「场景速查表」里按关键词定配方（第三步）。还要叠加的能力（自定义提示框、图例、响应式、多轴……）从「通用增强」里再取。
4. 读 `references/recipes/<配方>.tsx`，把数据、字段名、颜色换成项目的，按项目的版本和环境落地（第四步）。
5. 对照「自检清单」检查后再交付。

## 第一步：弄清意图、数据与环境

**意图**是读者看完应该记住的那件事：变化趋势、大小比较、构成比例、分布形态、变量关系、目标是否达成、增减来自哪里、时间怎么安排、多维特征如何。它决定图表家族；图表类型只是意图的结果，所以先问意图再选图，不要一上来就挑组件。

**数据形态**决定哪些图可行：

| 数据长什么样 | 例子 | 能画什么 |
|---|---|---|
| 类别 + 一个数值 | `[{ name: '华东', sales: 120 }]` | 柱状图、条形图、饼图 |
| 有序轴（时间、阶段）+ 一个数值 | `[{ date: '2026-01', gmv: 300 }]` | 折线图、面积图、柱状图 |
| 有序轴 + 多个数值 | `[{ date, app, web, h5 }]` | 多折线、堆叠面积 / 柱、百分比堆叠 |
| 两个数值变量 | `[{ height, weight }]` | 散点图 |
| 三个数值变量 | `[{ x, y, size }]` | 气泡图、三维散点 |
| 每个点有上下界 | `[{ date, low, high }]` 或 `[[low, high]]` | 范围面积、区间柱、区间带 |
| 开、高、低、收 | `[{ time, open, high, low, close }]` | K 线 |
| 嵌套层级 | `[{ name, children: [...] }]` | 矩形树图、旭日图、双层饼图 |
| 多维度得分 | `[{ subject, math, english, ... }]` | 雷达图 |
| 每个点是一段起止 | `[{ task, start, end }]` | 时间线 / 甘特图 |

**使用环境**影响选哪个变体：

- 放在哪：卡片、表格里的小图用 `*-tiny` 配方；看板主图用 `responsive` 撑满容器；类别名很长用横向布局。
- 目标页面：React 工程、纯 HTML 页面，还是别的框架。纯 HTML 页面（没有构建工具，或要一个双击就能打开的文件）的落地方式见 `references/standalone-html.md`。
- 数据量：类别超过 6 个就别用饼图；散点上千个参考 `scatter-performance`。
- 主题：深色主题要把配方里的浅色描边、白色底换成主题色。
- 版本：3.3 以前没有 `responsive` prop，3.9 以前没有新的动画 API。

## 第二步：由意图定图表家族

| 用户想表达（口语关键词） | 首选家族 | 入门配方 | 说明 |
|---|---|---|---|
| 趋势、走势、变化、随时间…… | LineChart / AreaChart | `line-simple` | 强调体量用面积 `area-simple`；多个指标用 `line-multi-series` |
| 对比、比较、排名、最高最低、谁多谁少 | BarChart | `bar-simple`、`bar-horizontal` | 类别名长或做排名榜用条形图 |
| 占比、构成、份额、各占多少 | PieChart / TreeMap / SunburstChart | `pie-simple`、`treemap-simple` | 饼图不超过 6 片；分项多用树图；有嵌套用旭日图 |
| 占比随时间变化 | AreaChart / BarChart | `area-percent`、`bar-stacked` | 同时看总量与构成 |
| 分布、离散程度、分位数、离群值 | BarChart 自定义 shape / ScatterChart | `bar-boxplot`、`scatter-simple` | 两组分布对比用 `bar-population-pyramid` |
| 相关、关系、是否线性、有无聚集 | ScatterChart | `scatter-simple` | 加拟合线用 `composed-scatter-best-fit`；第三维用 `scatter-bubble` |
| 目标、达标、阈值、完成率、评分 | RadialBarChart / ReferenceLine / ComposedChart | `radial-bar-simple`、`line-reference-lines` | 单个百分比指标用径向柱图；趋势上的目标线用参考线 |
| 区间、范围、上下限、误差、置信 | AreaChart / BarChart / ComposedChart | `area-range`、`bar-range` | 看实际值是否落在正常范围内用 `composed-banded` |
| 盈亏、增减、正负、收支拆解 | BarChart | `bar-positive-negative`、`bar-waterfall` | 想看累计过程用瀑布图 |
| 排期、时间跨度、任务进度；K 线、行情 | BarChart | `bar-timeline`、`bar-candlestick` | 都用区间数据实现 |
| 多维能力、画像、综合对比 | RadarChart | `radar-simple` | 3–8 个维度最合适 |
| 实时、流式、滑动窗口 | LineChart / BarChart | `line-streaming`、`bar-animated-series` | 配方里有动画匹配的写法 |

这些原则解释了表为什么这么排，遇到表里没有的需求时按它推理：

- **折线只用于有序的 X 轴**（时间、阶段、分数段）。类别之间没有顺序时用柱状图：折线会把“连起来”暗示成“连续变化”。
- **柱子编码的是长度，必须从 0 起**；折线关注的是斜率，可以不从 0 起。
- **饼图读的是角度**，片数一多就分不出大小。超过 6 片改用条形图（排名）或矩形树图（层级、更多分项）。
- **面积图堆叠超过四五层就难读**，而且只有最底层有稳定的基线。想比较各层自身的变化，拆成多折线。
- **双 Y 轴会让两个指标看起来相关**，读者容易误读。先想能不能拆成两张联动的图（`line-synchronized`），或把其中一个归一化。
- **同一份数据只编码一次**。`composed-same-data` 这种柱线叠加只在需要双重强调时才用。

## 第三步：在场景速查表里定配方

下表由各配方文件的头部自动生成（`scripts/sync-recipe-index.mjs`）。先按小标题找到场景分组，再按关键词和「说明」挑出一个配方。同一个需求常有多个可选配方：先取最简单的那个，再按需叠加「通用增强」。

<!-- BEGIN:RECIPE_INDEX -->

### 趋势与变化｜指标随时间或有序轴怎么变

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `area-simple` | 基础面积图 | 体量、累积、总量趋势、面积图 | 用面积强调单个指标的体量随时间的积累。 |
| `area-stacked` | 堆叠面积图 | 堆叠面积、总量与构成、多层面积 | 多系列堆叠，同时看总量和各部分的构成变化。 |
| `bar-animated-series` | 柱状时间序列动画 | 实时柱状、滑动窗口、动画匹配、流式 | 柱状图的滑动窗口动画，对比不同的匹配与插值策略。 |
| `line-dashed` | 实线 + 虚线折线图 | 虚线、预测值、计划 vs 实际、预估区间 | 用虚线区分预测值、计划值这类非实际数据。 |
| `line-multi-series` | 多系列折线图 | 多条线、多系列对比、多指标趋势 | 多个指标各画一条线，对比它们的走势是否同步。 |
| `line-simple` | 基础折线图 | 趋势、走势、随时间变化、单指标、时间序列 | 看一个或几个指标随时间、阶段等有序类别变化的起点配方。 |
| `line-streaming` | 流式时间序列（滑动窗口） | 实时、流式、滑动窗口、animationMatchBy、数据追加 | 数据不断追加时的滑动窗口动画，用 `animationMatchBy` 让点保持身份。 |
| `line-vertical` | 横向折线图 | 横向折线、类别名过长、纵向阅读 | `layout="vertical"` 让折线沿纵向展开，适合类别名很长的场景。 |

### 类别比较与排名｜谁大谁小、谁高谁低

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `bar-horizontal` | 补充 · 条形图（横向柱状图） | 条形图、横向柱状图、排名榜、长标签、类别对比 | 柱子横向排列的柱状图，适合排名榜和类别名较长的场景。 |
| `bar-min-height` | 最小柱高 | 极小值、接近 0、最小高度、minPointSize | 数值很小的柱子也保持可见的最小高度。 |
| `bar-mixed-sizes` | 堆叠 + 并列混合柱状图 | 部分堆叠、混合柱、图例悬停高亮 | 同一张图里既有堆叠柱又有独立柱，并带图例悬停高亮。 |
| `bar-simple` | 基础柱状图 | 类别对比、比较、排名、各项数值 | 比较若干类别的大小，最通用的对比图。 |
| `bar-stacked` | 堆叠柱状图 | 堆叠柱、总量与构成、分组堆叠 | 每根柱子按系列堆叠，同时看总量与构成。 |
| `composed-line-bar-area` | 柱 + 线 + 面积组合图 | 柱线组合、量率同图、组合图、柱线面积 | 在同一张图里组合柱、折线、面积和散点来表达不同指标。 |
| `composed-vertical` | 横向组合图 | 横向组合、长标签、layout vertical、柱线组合 | `layout="vertical"` 的柱 + 线 + 面积组合图。 |

### 构成与占比｜整体由哪些部分组成、各占多少

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `area-percent` | 百分比堆叠面积图 | 百分比堆叠、占比变化、100% 堆叠、归一化 | 各系列归一化为百分比堆叠，看占比随时间的变化。 |
| `pie-semicircle` | 半圆 / 指定角度饼图 | 半圆、仪表、指定角度、startAngle / endAngle | 用 `startAngle` / `endAngle` 画出半圆或任意角度的扇形。 |
| `pie-simple` | 补充 · 基础饼图 / 环形图 | 占比、构成、份额、百分比、环形图、甜甜圈图 | 各部分占整体的比例；加上 `innerRadius` 就是环形图。 |
| `pie-two-level` | 双层饼图 | 两层占比、主类 + 子类、内外圈、嵌套占比 | 内外两个 Pie 分别表示大类与其子类的占比。 |
| `sunburst-bundle-size` | 多层嵌套旭日图 | 旭日图、多层嵌套、套环图、径向层级占比 | 把多层级数据画成套环旭日图：内环是上一层，往外每一环是下一层，扇区角度就是占比。 |
| `sunburst-simple` | 基础旭日图 | 旭日图、径向层级、层级占比 | 用同心环表示层级的占比：最内环是第一层，往外每一环是下一层。 |
| `treemap-bundle-size` | 可点击下钻的矩形树图 | 下钻、点击展开、层级钻取、面包屑 | 点击矩形逐级下钻查看子层级，底部的面包屑可以回到任意上级。 |
| `treemap-nested` | 嵌套矩形树图 | 嵌套层级、两级树图、nest | `type="nest"` 的矩形树图：点击分组逐级下钻，底部面包屑回到上级。 |
| `treemap-simple` | 基础矩形树图 | 矩形树图、层级占比、面积占比、大量类别占比 | 用矩形面积表示层级数据的占比，类别很多、饼图放不下时用它。 |

### 分布与统计｜数据散得多开、分位数在哪、两组结构差在哪

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `bar-boxplot` | 箱线图 | 箱线图、分位数、离群值、分布统计、四分位 | 自定义 shape 画出中位数、四分位与须线的箱线图。 |
| `bar-population-pyramid` | 人口金字塔 | 金字塔、两组对比分布、年龄性别、背靠背 | 两组数据背靠背对称放置，对比它们的分布结构。 |

### 关系与相关｜两个变量是否相关、有无聚集与离群

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `composed-scatter-best-fit` | 散点 + 拟合线 | 相关性、拟合线、回归线、趋势线、best fit | 散点图上叠加一条最佳拟合直线。 |
| `scatter-3d` | 三维散点图 | 三维、第三维映射大小、ZAxis | 用 `ZAxis` 把第三个维度映射为点的大小。 |
| `scatter-bubble` | 气泡图 | 气泡图、三维数据、大小映射、数量级 | 用气泡大小表示第三个数值维度。 |
| `scatter-joint-line` | 带连线的散点图 | 散点连线、轨迹、路径、两点间连线 | 把散点用线连起来，表示轨迹或对应关系。 |
| `scatter-simple` | 基础散点图 | 相关性、相关、两个变量、分布、聚集与离群 | 看两个数值变量之间的关系和分布。 |

### 目标·阈值·进度｜离目标多远、是否达标、完成多少

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `bar-background` | 带背景的柱状图 | 目标背景、满量程、进度条、背景轨道 | 柱子后面铺一层浅色背景轨道，像进度条一样显示占满量程的比例。 |
| `bar-stacked-with-line` | 堆叠柱 + 阈值线 | 堆叠柱阈值、总量标签、超标标注、ReferenceLine | 堆叠柱上方显示总量，并用 ReferenceLine 标出阈值。 |
| `composed-target-price` | 目标价 + 区间图 | 目标价、价格区间、活动标签、hover 标签、LabelList | 面积表示价格区间，折线表示现价与目标价，悬停点显示活动标签。 |
| `line-compare-two` | 两线对比图（悬停显示差值） | 对比基准、跑赢/跑输、差值、对标、基准线 | 悬停时用竖线段标出两条曲线之间的差距，例如组合收益 vs 基准。 |
| `line-reference-lines` | 带参考线的折线图 | 趋势、目标线、阈值、均值线、警戒线、达标 | 在趋势图上叠加目标线、阈值线或均值线，一眼看出是否达标。 |
| `pie-needle` | 带指针的饼图 | 仪表盘、指针、比率、得分 | 用扇区加自定义指针做简易仪表盘。 |
| `radial-bar-simple` | 径向柱状图（进度 / 评分） | 完成率、进度、评分、百分比圆环、gauge | 用圆弧柱表示完成率、得分等百分比指标。 |

### 范围·区间｜上下界、置信带、浮动区间

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `area-range` | 范围面积图 | 区间、范围、最低–最高、置信区间、上下界 | 用 `[low, high]` 数据画出上下界之间的面积带。 |
| `bar-range` | 范围柱状图 | 区间、范围、最低–最高、浮动柱 | 用 `[low, high]` 画出只占一段区间的浮动柱。 |
| `bar-ranged-stacked` | 范围堆叠柱状图 | 区间堆叠、范围柱堆叠 | 用区间数据做堆叠柱，表示每段的起止范围。 |
| `composed-banded` | 区间带图 | 正常范围带、区间带、置信带、band、落在范围内 | 在折线后面铺一条区间带，看实际值是否落在范围内。 |
| `radar-range` | 范围雷达图 | 区间雷达、范围、最低–最高 | 用 `[low, high]` 数据画出具上下界的雷达区域。 |

### 增减·盈亏｜正负贡献、累计增减、收支对冲

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `bar-positive-negative` | 正负值柱状图 | 正负值、盈亏、增减、零线、盈利亏损 | 正值向上、负值向下，并用 ReferenceLine 画出零线。 |
| `bar-stacked-by-sign` | 按符号堆叠柱状图 | 正负堆叠、按符号分组、收支对冲 | 正值和负值分别往两边堆叠。 |
| `bar-waterfall` | 瀑布图 | 瀑布图、累计增减、利润桥、收支拆解、逐步累加 | 展示一系列正负值如何累积成总额（用区间柱实现）。 |
| `line-negative-reference` | 含负值的参考线折线图 | 负值、零线、正负分界、盈亏趋势 | 数据有正有负时，隐藏贴边的坐标轴线，改用 `ReferenceLine` 在零点画正负分界线。 |

### 时间轴与金融｜任务排期、K 线行情

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `bar-candlestick` | K 线图 | K 线、蜡烛图、OHLC、行情 | 用区间柱加 ErrorBar 画出开盘、收盘、最高、最低价。 |
| `bar-timeline` | 时间线 / 甘特图 | 甘特图、时间线、进度条、任务排期、起止时间 | 用区间柱 `[start, end]` 表示任务或事件的时间跨度。 |

### 多维画像｜多个维度的得分对比

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `radar-domain` | 指定量程的雷达图 | 指定量程、domain、固定满分 | 用 `domain` 固定径向轴的量程，例如把满分固定成 150，让得分和满分直接可比。 |
| `radar-simple` | 基础雷达图 | 雷达图、多维对比、能力模型、综合评分 | 把多个维度的得分画成一张雷达图，一眼看出对象在各维度上的强弱。 |

### 交互与探索｜悬停、点击、缩放、刷选、联动

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `area-custom-events` | 自定义鼠标事件的面积图 | 点击事件、鼠标事件、获取坐标、onClick、onMouseMove | 给图表绑定 onClick / onMouseMove 等事件，并用 `getRelativeCoordinate` 拿到相对坐标。 |
| `area-prevent-context-menu` | 禁用右键菜单 | 右键、contextmenu、禁止默认菜单 | 阻止在图表上右键弹出浏览器菜单。 |
| `area-synchronized` | 联动面积图 | 联动、同步、多图共享光标、syncId | 多张面积图共享 `syncId`，悬停时同步光标。 |
| `bar-brush` | 刷选柱状图 | 刷选、区间选择、brush、局部查看 | 底部的 Brush 组件拖动选择一段数据区间。 |
| `bar-custom-event` | 点击柱子事件 | 点击柱子、onClick、柱子点击回调 | 给柱子绑定点击事件并拿到被点击的数据。 |
| `legend-opacity` | 图例控制透明度 | 图例悬停、高亮系列、半透明、其他系列淡化 | 悬停图例让其他系列变半透明，突出当前系列。 |
| `line-dynamic-zindex` | 动态层级的折线图 | 悬停置顶、图例悬停高亮、zIndex、系列高亮 | 悬停图例项时把对应折线置顶（`zIndex`）并调成半透明以示区分，移开后恢复。 |
| `line-highlight-zoom` | 框选缩放折线图 | 缩放、框选、放大区间、zoom | 拖拽框选一段区间放大查看，并可一键还原。 |
| `line-synchronized` | 联动折线图 | 联动、同步、多图共享光标、对齐对比、syncId | 多张图共享 `syncId`，悬停时同步光标，并用 Brush 联动选择区间。 |
| `pie-active-shape` | 悬停放大的饼图 | 悬停放大、扇区突出、activeShape、选中扇区 | 悬停时扇区向外放大并显示占比。 |
| `radial-bar-focus-legend` | 图例点击聚焦的径向柱图 | 图例点击、聚焦、选中高亮 | 点击图例只突出显示对应的径向柱。 |
| `tooltip-custom-content` | 自定义 Tooltip 内容 | 自定义提示框、tooltip 内容、格式化、排序 | 用 `content` 传入自己的组件，完全决定提示框里显示什么。 |

### 视觉与动画｜颜色、形状、标签、动画的定制

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `area-cardinal` | 平滑面积图 | 平滑曲线、cardinal、曲线插值 | 用 d3-shape 的 `curveCardinal` 让面积边缘更平滑。 |
| `area-custom-animation` | 自定义动画面积图 | 自定义动画、入场动画、从下往上生长、animationInterpolateFn | 用 `animationInterpolateFn` 和自定义 `shape` 让面积从底部生长。 |
| `area-fill-by-value` | 按值着色的面积图 | 阈值变色、超标标红、条件配色、分段着色 | 让面积在某个数值处前后分段着色：示例在零线处分成零上绿色、零下红色。 |
| `area-range-custom-animation` | 范围面积自定义动画 | 自定义动画、区间面积动画、animationInterpolateFn | 范围面积的自定义动画：切换数据集时对比点的动画与基线的动画。 |
| `bar-animated-width` | 悬停柱宽动画 | 悬停动画、柱子缩放、CSS 过渡、activeBar | 悬停时用 CSS transition 平滑改变柱子宽度（同一 shape 处理激活与非激活态）。 |
| `bar-custom-shape` | 自定义形状柱状图 | 自定义柱形、三角柱、圆角柱、shape | 用 `shape` 自绘柱子（如三角柱），并用自定义 `LabelList` 给柱子加同色数值标签。 |
| `bar-scroll-animation` | 滚动驱动动画 | 滚动动画、scroll、自定义动画控制器、AnimationControllerProvider | 用 `AnimationControllerProvider` 让柱状图随页面滚动进度展开。 |
| `composed-same-data` | 同数据多图型组合图 | 同数据多图型、柱线叠加、双重编码 | 同一份数据同时用柱和线两种图型表达。 |
| `legend-custom-styles` | 自定义图例样式 | 自定义图例、图例图标、图例样式、iconType | 自定义图例的图标形状与字体样式。 |
| `line-custom-dot` | 自定义数据点的折线图 | 自定义数据点、高亮峰值、标记异常点、自定义 dot | 用 `dot` / `activeDot` 自绘数据点，例如高亮最大值。 |
| `line-custom-label` | 自定义标签的折线图 | 数据标签、标注、点旁文字、LabelList | 在折线的每个点旁显示自定义文本标签。 |
| `line-opacity-animation` | 透明度渐显动画折线图 | 入场动画、自定义动画、渐显、opacity、shape 动画 | 自定义 `shape` 实现折线入场时的透明度渐显动画。 |
| `pie-custom-label` | 自定义标签的饼图 | 饼图标签、百分比标签、自定义 label | 在每个扇区里显示百分比标签，悬停时其他扇区变淡以突出当前扇区。 |
| `pie-gap-rounded` | 带间隙和圆角的饼图 | 间隙、圆角、甜甜圈风格、paddingAngle、cornerRadius | 用 `paddingAngle` 和 `cornerRadius` 做出扇区间隙与圆角。 |
| `pie-gradient` | 渐变饼图 | 渐变、gradient、立体感 | 用 SVG `radialGradient` 给扇区填充径向渐变，做出由中心向外越来越实的立体感。 |
| `scatter-cells` | 单点定制散点图 | 单点颜色、单点形状、Symbols、个别点高亮 | 用 `shape` 给个别散点指定颜色或符号。 |
| `scatter-custom-animation` | 自定义动画散点图 | 自定义动画、入场动画、散点动画、animationInterpolateFn | 用 `animationInterpolateFn` 实现散点的自定义动画。 |
| `scatter-labels` | 带标签的散点图 | 散点标签、标注、LabelList | 在每个散点旁显示文本标签。 |
| `tooltip-styles` | Tooltip 样式定制 | 提示框样式、contentStyle、itemStyle、labelStyle | 用 `contentStyle` / `itemStyle` / `labelStyle` 分别定制提示框、数据行和标题的样式。 |
| `treemap-custom-content` | 自定义内容的矩形树图 | 自定义节点、自定义内容、节点样式、content | 用 `content` 自定义每个矩形里显示的内容，必须返回 SVG 元素。 |
| `treemap-padding-gaps` | 带间距的矩形树图 | 间距、留白、padding、分组间隙 | 用 `nodeInset` 控制分组与子矩形之间的留白，`nodeGap` 控制同级矩形之间的缝。 |

### 坐标轴与刻度｜双轴、量程、刻度密度、轴标题

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `bar-biaxial` | 双 Y 轴柱状图 | 双轴、两个 Y 轴、量纲不同 | 两个指标量纲不同时，各用一个 Y 轴。 |
| `bar-multi-x-axis` | 多 X 轴柱状图 | 多 X 轴、分组刻度、月 + 季度、层级刻度 | 两条 X 轴叠加显示“月份 + 季度”这样的层级刻度。 |
| `composed-axis-labels` | 带轴标题的组合图 | 轴标题、轴名称、axis label、单位标注 | 给 X / Y 轴加标题文字。 |
| `legend-position` | 图例位置 | 图例位置、上下左右、居中、verticalAlign | 用 `position` 把图例放在图表的上、下、左、右或贴边内侧，再用 `layout`、`offset` 微调。 |
| `line-axis-interval` | 刻度间隔对比图 | 刻度太密、刻度重叠、interval、稀疏刻度 | 用 `interval` 控制 X 轴刻度显示密度（五种策略并排对比）。 |
| `line-biaxial` | 双 Y 轴折线图 | 双轴、两个 Y 轴、量纲不同、单位不同 | 两个指标数值范围差异大时，各用一个 Y 轴（`yAxisId`）。 |
| `line-vertical-domain` | 指定量程的横向折线图 | 固定量程、指定范围、domain、满分 100 | 给数值轴写 `domain`（如 `[0, 'dataMax + 1000']` 或 `[0, 100]`），把量程固定住，不再让 Recharts 自动推算。 |
| `line-x-padding` | X 轴留白的折线图 | 首尾留白、padding、两端留白 | 用 XAxis 的 `padding` 控制首尾数据点与坐标轴的距离。 |
| `scatter-multi-y-axis` | 双 Y 轴散点图 | 双轴、两个 Y 轴、两组散点 | 两组散点各用一个 Y 轴。 |
| `xaxis-multiple` | 多 X 轴折线图 | 多 X 轴、双时间轴、两种横轴刻度 | 同一张图叠加多条 X 轴，每个系列各绑一条自己的横轴。 |

### 数据缺失与性能｜空值处理、大数据量

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `area-connect-nulls` | 连接空值的面积图 | 缺失值、null、断点、数据有洞、connectNulls | 面积图遇到空值时，选择断开还是连接。 |
| `line-connect-nulls` | 连接空值的折线图 | 缺失值、null、断点、数据有洞、connectNulls | 数据有缺口时，选择断开还是跨过空值连起来。 |
| `scatter-performance` | 大数据量散点图 | 大数据量、性能、上千点、密度 | 渲染上千个点，用于评估散点图性能。 |

### 布局与尺寸｜迷你图、响应式、嵌入布局

| 配方 | 名称 | 场景关键词 | 说明 |
|---|---|---|---|
| `area-tiny` | 迷你面积图 | sparkline、迷你图、卡片小图、仪表盘 | 去掉坐标轴的迷你面积图，适合卡片和仪表盘。 |
| `bar-tiny` | 迷你柱状图 | sparkline、迷你图、卡片小图、仪表盘 | 去掉坐标轴的迷你柱状图。 |
| `line-tiny` | 迷你折线图 | sparkline、迷你图、卡片小图、仪表盘 | 去掉坐标轴的迷你折线，适合嵌在卡片或表格里。 |
| `pie-flexbox` | Flex 布局中的饼图 | flex 布局、并排多图、自适应尺寸 | `responsive` 配合 flex 属性控制多张饼图的尺寸与排布。 |
| `pie-grid` | Grid 布局中的饼图 | grid 布局、网格布局、自适应尺寸 | `responsive` 配合 CSS Grid 让饼图填满单元格。 |
| `responsive-area` | 响应式面积图（ResponsiveContainer） | 响应式、自适应宽度、容器自适应、ResponsiveContainer | 用 `ResponsiveContainer` 包裹图表实现自适应，这是 3.3 之前版本的写法。 |
| `responsive-composed` | 响应式组合图（ResponsiveContainer） | 响应式、自适应宽度、容器自适应、ResponsiveContainer | 用 `ResponsiveContainer` 包裹组合图：自适应的是容器，与图表类型无关。 |
| `responsive-pie` | 响应式饼图（ResponsiveContainer） | 响应式、自适应宽度、容器自适应、ResponsiveContainer | 用 `ResponsiveContainer` 包裹饼图，饼图随容器自动缩放。 |
<!-- END:RECIPE_INDEX -->

## 通用增强：叠加在任意图表上

下面这些配方不绑定某一种图。选定主图之后，把增强配方里对应的片段搬进主图即可：

| 需要 | 配方 | 搬什么 |
|---|---|---|
| 自定义悬停提示 | `tooltip-custom-content`、`tooltip-styles` | `<Tooltip content={...}>`；`contentStyle` / `itemStyle` / `labelStyle` |
| 图例的交互、位置、样式 | `legend-opacity`、`legend-position`、`legend-custom-styles` | `<Legend>` 的 `onMouseEnter`；`position`（3.10+，取代已废弃的 `align`）、`layout`、`offset`；`content` / `iconType` |
| 目标线、阈值线 | `line-reference-lines` | `<ReferenceLine y={target} label="目标" />`，任何笛卡尔图都能用 |
| 双 Y 轴 | `line-biaxial`、`bar-biaxial`、`scatter-multi-y-axis` | 两个 `<YAxis yAxisId>`，以及系列上的 `yAxisId` |
| 多 X 轴、层级刻度 | `xaxis-multiple`、`bar-multi-x-axis` | 第二个 `<XAxis xAxisId>` 与自定义 `tick` |
| 固定量程 | `line-vertical-domain`、`radar-domain` | `domain={[0, 100]}` |
| 刻度太密或重叠 | `line-axis-interval`、`line-x-padding` | `interval`、`padding` |
| 轴标题 | `composed-axis-labels` | 轴上的 `label` |
| 缺失值 | `line-connect-nulls`、`area-connect-nulls` | `connectNulls` |
| 缩放、区间选择 | `line-highlight-zoom`、`bar-brush` | `ReferenceArea` + 受控 `domain`；`<Brush>` |
| 多图联动 | `line-synchronized`、`area-synchronized` | 相同的 `syncId` |
| 自适应尺寸 | `line-simple`（3.3+）、`responsive-area` 等（旧版本） | `responsive` prop；`ResponsiveContainer` |
| 悬停时高亮某一系列 | `line-dynamic-zindex`、`legend-opacity` | `zIndex`、`strokeOpacity` |

## 第四步：读配方，落地到项目

1. 打开 `references/recipes/<配方>.tsx`。文件开头的注释说明适用场景与要点，其后是完整可运行的组件。
2. 把组件复制进项目，连同样例数据先跑起来，再把 `dataKey` 和数据换成项目的字段。`dataKey` 可以是字段名，也可以是函数（如 `entry => entry.range[1]`）。
3. 按项目调整：
   - **尺寸**：配方默认撑满父容器（`responsive` + `style={{ width: '100%', height: '100%' }}`），父元素必须有明确高度；要固定宽高比就把 `height` 换成 `aspectRatio`。图表没有尺寸就不会渲染。
   - **颜色**：配方用的是官方调色板（`#8884d8`、`#82ca9d`……），换成项目主题色；深色主题下轴和文字的颜色也要换。
   - **版本**：项目的 Recharts 低于 3.3 时，把 `responsive` 换成 `ResponsiveContainer`（写法见 `responsive-area`）；低于 3.9 时没有 `animationInterpolateFn` / `animationMatchBy`，动画类配方不适用。还没装依赖时执行 `npm install recharts`。
4. 类型：配方在 `strict` 模式下通过类型检查。换了数据字段后如果报类型错误，优先给图表组件传泛型（如 `<AreaChart<Row> ...>`）或修正 `dataKey` 函数的参数类型，不要用 `any` 掩盖。
5. 需要把两种图叠在一起时用 `ComposedChart`，把柱、线、面积等子元素放进去即可（参考 `composed-*` 配方）。
6. **目标是纯 HTML 页面**（没有构建工具，或要一个双击就能打开、离线可用的文件）：不要把 TSX 配方直接贴进 HTML，它依赖 JSX 和打包。读 `references/standalone-html.md`：有 Node 时用脚本把配方打包成单文件，配方一行不用改；没有 Node 时用免构建模板，把 JSX 改写成 htm 语法。

## 自检清单

交付前逐条确认：

- 图表正常显示，控制台没有 `width(-1) and height(-1)` 这类尺寸警告。
- 刻度文字不重叠；类别太多时用了 `interval`、横向布局或聚合。
- 不只靠色相区分类别（配合图例或标签），深色背景下可读。
- 动画保持 `isAnimationActive` 的默认值 `'auto'`，它会尊重系统“减少动态效果”的设置；除非用户明确要求，不要设成 `true` 强制播放。
- Tooltip、图例、点击等交互在真实数据下可用，数据为空时不报错。
- 项目的类型检查通过；纯 HTML 产物要双击就能打开，断网也能显示。

## 范围之外

- Recharts 还支持漏斗图（`Funnel` / `FunnelChart`）和桑基图（`Sankey`），但官方示例页没有对应示例，本技能未收录配方。需要时查官方 API 文档：https://recharts.github.io/zh-CN/api/
- 地图、关系网络、3D 不在 Recharts 的能力范围内。
- 第一至三步的选型方法与图表库无关。用户项目用的是 ECharts、Chart.js 等其他库时，只借用选型结论，实现时查对应库的文档。

## 目录与维护

```
recharts-skill/
├── SKILL.md                     本文；「场景速查表」由脚本生成，不要手改
├── references/
│   ├── recipes/                 配方，文件名即配方 ID
│   ├── recipe-conventions.md    配方约定：新增或修改配方前必读
│   ├── recharts-v3.md           Recharts 3.x 要点与 2 → 3 迁移的坑
│   └── standalone-html.md       纯 HTML 落地方式：打包单文件 / 免构建模板 / CDN
├── assets/standalone/           免构建模板 template.html 和它依赖的 vendor/ 脚本
└── scripts/
    ├── build-standalone-html.mjs   把配方打包成单个 HTML 文件
    ├── build-standalone-assets.mjs 重新生成 assets/standalone/vendor/
    ├── sync-recipe-index.mjs       由配方头部重新生成本文的场景速查表
    └── check-skill.mjs            一致性检查（头部字段、依赖、索引、素材是否最新）
```

新增配方的流程：按 `references/recipe-conventions.md` 写好文件，运行 `node scripts/sync-recipe-index.mjs`，再运行 `node scripts/check-skill.mjs` 确认通过。升级 react 或 recharts 后，运行 `node scripts/build-standalone-assets.mjs` 让免构建模板跟上版本。
