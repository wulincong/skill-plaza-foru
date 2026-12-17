/**
 * # 自定义 Tooltip 内容
 * @family BarChart
 * @group 交互与探索
 * @scenarios 自定义提示框, tooltip 内容, 格式化, 排序
 * @source Custom Content Of Tooltip
 *
 * 用 `content` 传入自己的组件，完全决定提示框里显示什么。
 *
 * 要点：
 * - 示例按类目查出一段简介显示在数值下面；多个系列的显示顺序用 `itemSorter` 控制。
 * - `content` 传组件或函数，Recharts 会把 `active / payload / label` 等 props 传进来：`active` 表示当前是否有激活的数据项，`label` 是类目轴的值，`payload` 是当前数据项的数组（每个元素有 `value`、`name`、`color`、`dataKey` 和原始数据 `payload`）。
 * - 示例用 `visibility: hidden` 隐藏内容而不是返回 `null`，提示框外壳还在、只是内容不可见；实际项目里更常见的是 `if (!active) return null`。
 * - 自定义 `content` 返回的是 HTML（不是 SVG），可以用 `div` / `p` 和普通 CSS；Recharts 默认的白色外框（`contentStyle`）仍然包在外面。
 * - 只想改文本不必接管整个 `content`：`formatter` 改每个数据项的值，`labelFormatter` 改标题，`separator` 改名称和值之间的分隔符。
 * - 多个系列时默认按名称排序（`itemSorter` 默认 `'name'`），想按数值或数据顺序排就传 `'value'`、`'dataKey'` 或函数。
 * - `niceTicks="snap125"` 让 Y 轴刻度的步长取 1 / 2 / 2.5 / 5 × 10ⁿ，标签更好读；`<YAxis width="auto" />` 让 Y 轴宽度自适应刻度文字。
 */
import type { CSSProperties } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, type TooltipContentProps, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

const getIntroOfPage = (label: string | number | undefined) => {
  if (label === 'Page A') {
    return "Page A is about men's clothing";
  }
  if (label === 'Page B') {
    return "Page B is about women's dress";
  }
  if (label === 'Page C') {
    return "Page C is about women's bag";
  }
  if (label === 'Page D') {
    return 'Page D is about household goods';
  }
  if (label === 'Page E') {
    return 'Page E is about food';
  }
  if (label === 'Page F') {
    return 'Page F is about baby food';
  }
  return '';
};

const labelStyle: CSSProperties = { margin: 0, color: '#18181b' };
const introStyle: CSSProperties = { margin: '4px 0 0', color: '#52525b' };
const descStyle: CSSProperties = { margin: '4px 0 0', color: '#52525b' };

const CustomTooltip = ({ active, payload, label }: TooltipContentProps) => {
  const firstPayload = payload?.[0];
  const isVisible = active && firstPayload != null;
  return (
    <div style={{ visibility: isVisible ? 'visible' : 'hidden' }}>
      {isVisible && (
        <>
          <p style={labelStyle}>{`${label} : ${firstPayload.value}`}</p>
          <p style={introStyle}>{getIntroOfPage(label)}</p>
          <p style={descStyle}>Anything you want can be displayed here.</p>
        </>
      )}
    </div>
  );
};

export default function TooltipCustomContent() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{
        top: 5,
        right: 0,
        left: 0,
        bottom: 0,
      }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="name" niceTicks="snap125" />
      <YAxis width="auto" niceTicks="snap125" />
      <Tooltip content={CustomTooltip} />
      <Legend />
      <Bar dataKey="pv" barSize={20} fill="#8884d8" />
    </BarChart>
  );
}
