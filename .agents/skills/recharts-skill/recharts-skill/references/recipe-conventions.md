# 配方约定（recipe conventions）

`references/recipes/` 下的每个 `.tsx` 文件是一个「配方」。智能体按场景选中配方后只读这一个文件，就能把可运行的图表代码搬进用户项目，所以配方必须**自包含、可直接运行、读了就知道何时用和怎么改**。新增或修改配方时遵守以下约定。

## 1. 一个文件 = 一张图

- 文件名即配方 ID：`<家族前缀>-<场景>.tsx`，全小写 kebab-case。前缀取自 Recharts 家族：`line` / `area` / `bar` / `composed` / `scatter` / `pie` / `radar` / `radial-bar` / `treemap` / `sunburst` / `tooltip` / `legend` / `responsive` / `xaxis`。
- 默认导出一个 React 组件，组件名是 ID 的 PascalCase（`line-reference-lines` → `LineReferenceLines`）。
- 只允许从 `react` 和 `recharts` 导入（唯一的例外是 `area-cardinal` 依赖 `d3-shape`）。不引入 CSS 文件、第三方库或共享工具模块——复制单个文件即可运行。
- 组件不能有必填 props，可以有可选 props（例如 `isAnimationActive`、`defaultIndex`）。
- 不依赖环境：不用 `window` 尺寸之外的浏览器 API，不在模块顶层访问 `document`。

## 2. 头部注释 = 元数据（必须放在文件最前面）

头部注释同时服务三类读者：智能体（何时用、怎么改）、画廊页面（卡片与筛选）、`scripts/sync-recipe-index.mjs`（生成 SKILL.md 的配方索引）。格式固定如下，字段顺序不要变：

```tsx
/**
 * # 带参考线的折线图
 * @family LineChart
 * @group 目标·阈值·进度
 * @scenarios 趋势, 目标线, 阈值, 均值线, 警戒线, 达标
 * @source Line Chart With Reference Lines
 *
 * 在趋势图上叠加目标线、阈值线或均值线，一眼看出是否达标。
 *
 * 要点：
 * - `<ReferenceLine y={9800} />` 画水平参考线，`<ReferenceLine x="Page C" />` 画竖直参考线。
 * - `label` 接字符串或对象；目标值通常不在数据里，直接写成常量即可。
 * - 同样的写法适用于 AreaChart、BarChart、ComposedChart。
 */
```

| 字段 | 含义 | 写法要求 |
|---|---|---|
| `# 标题` | 中文名 | 名词短语，说清“是什么图”，10 字左右 |
| `@family` | Recharts 家族 | `LineChart` `AreaChart` `BarChart` `ComposedChart` `ScatterChart` `PieChart` `RadarChart` `RadialBarChart` `TreeMap` `SunburstChart` 之一。通用特性（tooltip / legend 等）写它示例所用的图表家族 |
| `@group` | 场景分组 | 15 个分组之一，见 SKILL.md「场景速查表」的小标题 |
| `@scenarios` | 场景关键词 | 用户或智能体会用来描述需求的词，逗号分隔，3–6 个。**这是选型的检索入口**：既写用户口语（“占比”“排名”），也写技术词（`syncId`、`connectNulls`） |
| `@source` | 来源 | 对应的官方示例名（与 recharts.github.io 示例页一致）；非官方示例写 `补充（非官方示例）` |
| `@height` | 可选，建议高度 | 画廊用它设置图表盒子高度，默认 300。多图并排或上下堆叠的配方才需要（如 420） |

标签之后是说明，用 markdown 子集（段落、`- ` 列表、反引号代码、`**粗体**`，不要用表格和标题）：

- **第一段是「一句话」**：这个配方解决什么问题。它会原样出现在 SKILL.md 的索引表里，务必自成一体、说清场景。
- 之后写「要点」：3–6 条，只写读了代码不容易立刻看懂的东西——关键 prop 的作用、数据形状（如 `[low, high]`）、常见改法（换字段名、换颜色、加交互）、版本或弃用提示、坑。不要逐行复述代码。

## 3. 尺寸：撑满父容器

```tsx
<LineChart responsive style={{ width: '100%', height: '100%' }} ...>
```

- `responsive`（Recharts ≥ 3.3）监听容器尺寸变化，用标准 CSS 规则定尺寸，取代了 `ResponsiveContainer`。
- 父容器必须有明确高度；画廊为每个配方提供一个定高的盒子（默认 300px）。需要其他高度的配方用 `@height` 声明。
- `Treemap` 没有 `responsive` prop（3.11.3 实测），只写 `style` 即可。
- 配方内部有工具按钮时，用 `flex` 纵向布局，图表放在 `flex: 1; minHeight: 0` 的盒子里。
- 多张子图组成的配方（如联动图、刻度对比图）在父盒子里自行布局，不要假设固定像素宽度。

## 4. 配色：写具体色值

配方要能在任何项目里直接显示，所以不用 CSS 变量，直接写十六进制色值。官方示例用的是文档站主题变量，对应关系如下（即官方调色板）：

| 文档站变量 | 色值 | | 文档站变量 | 色值 |
|---|---|---|---|---|
| `--color-chart-1` | `#8884d8` | | `--color-chart-7` | `#83a6ed` |
| `--color-chart-2` | `#82ca9d` | | `--color-chart-8` | `#ff7300` |
| `--color-chart-3` | `#ffc658` | | `--color-chart-9` | `#413ea0` |
| `--color-chart-4` | `#8dd1e1` | | `--color-chart-10` | `#6ea1c7` |
| `--color-chart-5` | `#a4de6c` | | `--color-chart-11` | `#ed7485` |
| `--color-chart-6` | `#d0ed57` | | | |
| `--color-surface-base` | `#ffffff` | | `--color-border-2` | `#a8a29e` |
| `--color-surface-raised` | `#fafafa` | | `--color-border-3` | `#d6d3d1` |
| `--color-text-1` | `#18181b` | | `--color-text-3` | `#52525b` |

给单个扇区、柱子、散点上色或改形状时用 `shape`（见第 7 节），不要用 `Cell`。官方示例里写在数据项上的 `fill` 字段（如 `{ name: 'Group A', value: 400, fill: '#0088FE' }`）在 3.x 仍然生效，可以原样保留。

## 5. 数据：留在文件里，小而确定

- 样例数据写在同一个文件里（组件之外的 `const`），字段名保持与官方示例一致，便于对照原示例。
- 上游用 `generateMockData` / `generateMockMarketData` 这类随机生成器的地方，改成同形状的本地静态数组或确定性的生成函数（不调用 `Math.random`），保证每次渲染一致。
- 官方示例的数据超过约 40 行时，精简为仍能体现效果的子集（层级数据要保持嵌套结构完整），并在要点里注明“数据已精简”。
- 区间类数据的形状是 `[low, high]` 元组；`dataKey` 既可以是字段名，也可以是函数。

## 6. 不带文档站设施

官方示例源码里混有文档站专用的东西，蒸馏时全部去掉：

| 上游里的东西 | 处理方式 |
|---|---|
| `import { RechartsDevtools } from '@recharts/devtools'` 与 `<RechartsDevtools />` | 删除（仅开发期调试用） |
| `levers`（`animationDurationLever`、`swapDataLever`、`replayAnimationLever`、`streamWindowLever`、`createSelectLever` 等）与 `ControlsType` / `defaultControlsState` | 删除。取官方默认控件状态作为固定值；若交互本身就是示例的要点（重播动画、切换数据、开始流式播放、切换策略），用 `useState` 加原生 `<button>` / `<select>` 做一个极简工具条放在图表上方（内联样式，不加 CSS 文件） |
| `LinkToApi`、`react-router`、文档站内部组件 | 删除或换成原生元素 |
| `defaultIndex` / `defaultTool` 等仅供文档站播放器使用的 props | 删除 |

## 7. 已废弃或不推荐的 API

- `Cell` 组件已废弃（4.0 将移除）。单个元素上色或改形状，用 `shape`：在自定义组件里渲染 `<Sector />` / `<Rectangle />` / `<Symbols />` 并按 `props.index` 取值。
- 用 `shape` 单独上色有一个副作用：图例取的是系列级的 `fill`，不会跟着扇区的颜色走。要让图例颜色一致，把 `fill` 写在数据项上（3.x 仍然生效），或者自定义 `<Legend content>`（见 `radial-bar-focus-legend`）。
- `ResponsiveContainer` 仍可用，但新项目用 `responsive` prop；`responsive-*` 配方的存在只是为了兼容 3.3 之前的版本。
- 不要写死 `width` / `height` 数字，除非示例的要点就是固定尺寸（如迷你图）。

## 8. TypeScript 与校验

- 画廊工程的 `tsconfig.json` 是 `strict` + `noUnusedLocals` + `noUnusedParameters` + `noUncheckedIndexedAccess`。上游示例是在非严格设置下写的，类型报错时用准确的类型修复，不要加 `any` 或 `@ts-expect-error` 来糊过去；确实无法表达时保留并注释原因。
- 改完配方后在仓库根目录运行 `npm run typecheck`，确保没有你改动文件的报错。
- 配方头部由 `scripts/lib/parse-recipe-header.mjs` 解析；`npm run check:skill` 会检查头部字段、SKILL.md 索引与配方文件三者一致。
