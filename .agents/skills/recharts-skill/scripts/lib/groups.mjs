// Scenario groups, in display order. Shared by SKILL.md's generated recipe index and the
// gallery page, so the two always list the same groups in the same order.
//
// A group names the thing the user wants to show ("intent"), not the chart type: an agent
// starts from what the user is trying to say and lands on a recipe, instead of guessing a
// chart component first.

export const GROUPS = [
  { name: '趋势与变化', hint: '指标随时间或有序轴怎么变' },
  { name: '类别比较与排名', hint: '谁大谁小、谁高谁低' },
  { name: '构成与占比', hint: '整体由哪些部分组成、各占多少' },
  { name: '分布与统计', hint: '数据散得多开、分位数在哪、两组结构差在哪' },
  { name: '关系与相关', hint: '两个变量是否相关、有无聚集与离群' },
  { name: '目标·阈值·进度', hint: '离目标多远、是否达标、完成多少' },
  { name: '范围·区间', hint: '上下界、置信带、浮动区间' },
  { name: '增减·盈亏', hint: '正负贡献、累计增减、收支对冲' },
  { name: '时间轴与金融', hint: '任务排期、K 线行情' },
  { name: '多维画像', hint: '多个维度的得分对比' },
  { name: '交互与探索', hint: '悬停、点击、缩放、刷选、联动' },
  { name: '视觉与动画', hint: '颜色、形状、标签、动画的定制' },
  { name: '坐标轴与刻度', hint: '双轴、量程、刻度密度、轴标题' },
  { name: '数据缺失与性能', hint: '空值处理、大数据量' },
  { name: '布局与尺寸', hint: '迷你图、响应式、嵌入布局' },
];

export const GROUP_NAMES = GROUPS.map(group => group.name);

/** Recharts components a recipe's @family may name. */
export const FAMILIES = [
  'LineChart',
  'AreaChart',
  'BarChart',
  'ComposedChart',
  'ScatterChart',
  'PieChart',
  'RadarChart',
  'RadialBarChart',
  'TreeMap',
  'SunburstChart',
];

/** @source value for recipes that do not come from the official examples page. */
export const SUPPLEMENT_SOURCE = '补充（非官方示例）';
