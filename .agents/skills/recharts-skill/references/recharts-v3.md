# Recharts 3.x 要点

配方在 **recharts 3.11.3** 上验证通过。本文只收录影响配方能否在用户项目里跑起来的事实，每条都来自官方教程（尺寸、动画、Cell 迁移）、3.0 迁移指南或 3.11.3 的类型声明。遇到本文没覆盖的 API，以用户项目 `node_modules/recharts/types/` 里的类型声明为准。

## 安装与最小结构

- `npm install recharts`。3.0 起要求 React ≥ 16.8、TypeScript 5.x、Node ≥ 18，TS `target` 需为 `es6` 及以上。
- 不用构建工具、只要一个 HTML 页面时，见 `standalone-html.md`：Recharts 有 UMD 版，需要页面上先有 `React`、`ReactDOM`、`ReactIs` 三个全局变量。
- 一张图 = 一个图表容器 + 若干子元素：

  ```tsx
  <LineChart data={data}>          // 容器：LineChart / AreaChart / BarChart / ComposedChart / ScatterChart / PieChart ……
    <CartesianGrid strokeDasharray="3 3" />
    <XAxis dataKey="name" />       // 坐标轴
    <YAxis width="auto" />
    <Tooltip />                    // 交互
    <Legend />
    <Line type="monotone" dataKey="uv" stroke="#8884d8" />   // 图形元素
  </LineChart>
  ```

- 3.0 起自定义组件可以直接当图表的子元素使用，不再需要 `<Customized>`；`<Customized />` 也不再收到内部状态。
- 2.x 的 `CategoricalChartState` 已不存在。需要图表内部信息时用 hooks：`usePlotArea`、`useChartWidth`、`useChartHeight`、`useYAxisScale`、`useXAxisDomain`、`useActiveTooltipDataPoints`、`useIsTooltipActive` 等都从 `recharts` 导出（配方 `area-fill-by-value`、`pie-custom-label` 有用法）。
- `recharts-scale`、`react-smooth` 两个依赖已被移除；`getNiceTickValues` 现在直接从 `recharts` 导出。

## 尺寸

- **图表必须有尺寸**，否则什么都不渲染。三种给法：`width` / `height` 数字或百分比、`style`、或二者结合。
- **`responsive` prop（3.3+）**：监听容器尺寸变化并自适应，用的是标准 CSS 规则。推荐写法：

  ```tsx
  <LineChart responsive style={{ width: '100%', height: '100%' }} />   // 父元素要有明确高度
  <LineChart responsive style={{ width: '100%', maxWidth: 700, aspectRatio: 1.618 }} />   // 固定宽高比
  ```

- **`ResponsiveContainer`**：3.3 之前版本的写法，仍然可用。它的父元素必须有明确尺寸，而且不要写死子图表的 `width` / `height`（`responsive-area` 等配方是这个写法）。
- `<YAxis width="auto" />`（3.0+）让 Y 轴宽度自适应刻度文字，不用再手调 `margin.left`。
- `Treemap` 没有 `responsive` prop（3.11.3 的类型里没有），用 `style` 给尺寸即可。
- `layout="vertical"` 表示类目轴竖直放置，此时 `<XAxis type="number" />` 与 `<YAxis type="category" />` 角色互换（见 `bar-horizontal`）。

## 坐标轴

- **双轴**：写两个 `<YAxis yAxisId="left" />` / `<YAxis yAxisId="right" />`，再给每个系列标 `yAxisId`。3.0 起多个 Y 轴按 `yAxisId` 的字母序排列，而不是书写顺序。
- **用了非默认的轴 id，要给 `<CartesianGrid xAxisId=... yAxisId=... />` 也标上**，否则网格线不渲染。
- 多轴图里 `<Tooltip axisId=... />` 指定提示框跟随哪个轴。
- 常用属性：`domain`（量程，如 `[0, 100]`、`['dataMin', 'dataMax']`、`['auto', 'dataMax + 50']`）、`interval`（刻度密度：数字或 `preserveStart` / `preserveEnd` / `preserveStartEnd` / `equidistantPreserveStart`）、`padding`（首尾留白）、`allowDataOverflow`（超出 domain 的点是否裁剪）、`tickFormatter`、`tick`（自定义刻度内容）、`type`（`number` / `category`）、`scale`（如 `time`、`band`、`symlog`）。
- 数值轴的默认 `domain` 是 `[0, 'auto']`：从 0 开始、上限取整到好看的刻度，不是数据的实际范围。想让轴紧贴数据，写 `domain={['dataMin', 'dataMax']}`。另外，没开 `allowDataOverflow` 时写死的数字 `domain` 只会被数据撑大，不会裁掉数据。
- 轴线在没有刻度时也会显示（与 2.x 不同）。

## 极坐标图：饼图、雷达图、径向柱图

- 饼图默认从 3 点钟方向逆时针排列扇区；要从 12 点钟方向顺时针排，设 `startAngle={90}`、`endAngle={-270}`。`startAngle` / `endAngle` 也能画出半圆、仪表盘这类造型。
- `innerRadius` / `outerRadius` 接受百分比或像素；设了 `innerRadius` 就是环形图。
- 雷达图和径向柱图的径向轴是 `<PolarRadiusAxis>`，量程同样默认从 0 起，评分制场景用 `domain={[0, 满分]}` 固定（见 `radar-domain`）。

## 单个元素的定制：用 `shape`，不用 `Cell`

- `Cell` 组件已标记废弃，将在 4.0 移除。给单个扇区、柱子、散点上色或改形状，用 `shape`：

  ```tsx
  const ColoredSector = (props: PieSectorShapeProps) => (
    <Sector {...props} fill={COLORS[props.index % COLORS.length]} />
  );
  <Pie data={data} dataKey="value" shape={ColoredSector} />
  ```

  柱子对应 `<Rectangle>` + `BarShapeProps`，散点对应 `<Symbols>` + `ScatterShapeProps`。
- 数据项自带的属性（如 `{ name: 'A', value: 1, fill: '#0088fe' }` 里的 `fill`）会被用到对应的元素上，这种写法仍然有效，而且图例会跟着取到这个颜色。用 `shape` 上色则不会：图例取的是系列级的 `fill`，需要时自定义 `<Legend content>`。
- 散点图、柱状图用 `activeShape` / `activeBar` 定制悬停时的样子；`shape` 和 `activeBar` 用同一个组件，可以靠 `props.isActive` 区分两种状态（`bar-animated-width`）。饼图的 `activeShape` / `inactiveShape` 已废弃，改用 `shape` + `props.isActive`（`pie-active-shape`、`pie-needle`）。

## 区间数据

`dataKey` 可以返回 `[low, high]` 元组，Bar 会画成只占这段区间的浮动柱，Area 会画出上下界之间的带子。这是范围柱、瀑布图、时间线、K 线的共同基础（`bar-range`、`bar-waterfall`、`bar-timeline`、`bar-candlestick`、`area-range`）。

## 动画（3.9+）

- 基础属性：`isAnimationActive`（`boolean | 'auto'`，默认 `'auto'`，尊重系统“减少动态效果”设置）、`animationBegin`、`animationDuration`、`animationEasing`。
- 三个互相正交的定制入口：
  - `animationMatchBy`：数据变化时新旧点如何配对。`matchByIndex`（默认，按下标）、`matchAppend`（追加场景）、`matchByDataKey('time')`（按数据字段保持点的身份），或自定义函数。
  - `animationInterpolateFn`：完全接管点位的插值，可以做透明度渐变、交叉淡化等。
  - `shape`：Area / Line 自带入场动画（`AreaRevealShape` 的裁剪展开、`LineDrawShape` 的描边），自定义 `shape` 会收到 `t`、`isAnimating`、`isEntrance`。
- 滑动窗口的时间序列想干净地滚动：折线用 `type="linear"`，`animationMatchBy={matchByDataKey('time')}`，XAxis 设 `allowDataOverflow` 并给出固定的 `domain`。
- `AnimationControllerProvider` 可以换掉基于 `requestAnimationFrame` 的默认控制器，例如让动画跟随滚动位置（`bar-scroll-animation`）。

## Tooltip 与 Legend

- 自定义内容写 `<Tooltip content={...} />`，参数类型是 `TooltipContentProps`（2.x 的 `TooltipProps` 已改名）；其中 `label` 可能是 `undefined`、`string` 或 `number`。
- 常用属性：`formatter`、`labelFormatter`、`itemSorter`、`filterNull`、`cursor`、`position`、`offset`、`allowEscapeViewBox`、`wrapperStyle`、`contentStyle` / `itemStyle` / `labelStyle`、`portal`（渲染到别处）、`axisId`（多轴时）。
- 2.x 里 Scatter / Bar / Pie 的 `activeIndex` prop 已移除，改用 `<Tooltip defaultIndex={n} />`。
- `<Legend>` 的默认顺序在 3.0 可能变化，需要固定顺序时用 `itemSorter`。位置用 `position`（3.10+：`top` / `left` / `right` / `bottom` / `center` / `insideXxx`……）加 `offset`（离边界的距离），旧的 `align` 已废弃；`layout` 决定横排还是竖排（默认 `auto`）。`content` 自定义渲染，`payload` 里是各系列的图标与颜色。
- 参考元素：`<ReferenceLine segment={[{ x, y }, { x, y }]} />` 画一段线；`ifOverflow` 控制参考元素超出坐标范围时的表现（`"discard"` 丢弃、`"hidden"` 隐藏、`"visible"` 照常显示、`"extendDomain"` 扩展坐标轴把它包进来）。`alwaysShow`、`isFront` 两个 prop 已移除。

## 图层顺序

3.4 起用 `zIndex` prop 控制图层（`DefaultZIndexes` 里有各元素的默认值），3.0–3.3 按渲染顺序。

## 从 2.x 迁移时容易踩的坑

| 现象 | 原因与处理 |
|---|---|
| `<Customized>` 里的组件拿不到状态 | 内部状态对象已移除，改用 hooks |
| 散点、柱、扇区上传 `activeIndex` 无效 | prop 已移除，用 `<Tooltip defaultIndex>` |
| `Area` 开启 `connectNulls` 后，`null` 点被当作 0 | 3.0 起的行为，与 2.x 不同；确认它符合预期，否则调整数据 |
| 饼图的 `blendStroke` 报错 | 已移除，改用 `stroke="none"` |
| 双轴图的网格消失 | 给 `CartesianGrid` 标上 `xAxisId` / `yAxisId` |
| 双轴左右位置和写的不一样 | 3.0 起按 `yAxisId` 字母序排列，命名时注意 |
| 图例顺序变了 | 用 `Legend itemSorter` |
| 键盘操作不再触发 `onMouseMove` | `accessibilityLayer` 3.0 起默认开启，键盘事件走独立通道 |
| `ResponsiveContainer` 的 `ref.current.current` 取不到 | 已移除 |
| 单元素上色的 `Cell` 写法 | 仍可用但已废弃，改用 `shape` |

## TypeScript

- 配方全部在 `strict` + `noUncheckedIndexedAccess` 下通过类型检查。
- 数据类型不为默认的 `any` 时，给图表容器传泛型：`<AreaChart<Row> ...>`，之后 `dataKey` 函数的参数就有类型。
- 常用类型：`MouseHandlerDataParam`（鼠标事件参数）、`TooltipContentProps` / `TooltipValueType`（提示框）、`BarShapeProps` / `PieSectorShapeProps` / `ScatterShapeProps` / `AreaRevealShapeProps`（自定义形状）、`TreemapNode` / `SunburstData`（层级数据）、`AxisInterval`、`AnimationInterpolateFn`。
- 自定义 `shape` 的 props 里，原始数据在 `props.payload` 上；按自己的数据类型收窄它，而不是对整个 props 用 `any`。
