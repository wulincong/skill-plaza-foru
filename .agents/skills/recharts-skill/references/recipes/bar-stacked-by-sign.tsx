/**
 * # 按符号堆叠柱状图
 * @family BarChart
 * @group 增减·盈亏
 * @scenarios 正负堆叠, 按符号分组, 收支对冲
 * @source Bar Chart Stacked By Sign
 *
 * 正值和负值分别往两边堆叠。
 *
 * 要点：
 * - `stackOffset="sign"` 写在图表上：正值从零线向上累加，负值从零线向下累加；默认的 `none` 不处理负值，正负柱段会叠在同一侧。
 * - 参与堆叠的 `<Bar />` 必须带相同的 `stackId`；JSX 里靠前的系列贴近零线。
 * - 典型用途是收支对冲：收入和支出各一个字段，一眼看出每期是盈是亏；想直接显示净额，把两个字段相加后再叠一个不堆叠的 `<Bar />`，或加一条 `<ReferenceLine />`。
 * - `stackOffset` 是图表级属性，会影响图中所有堆叠组；其他取值有 `expand`（归一化到 100%）、`wiggle`、`silhouette`、`positive`。
 */
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: -3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: -2000, pv: -9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: -1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: -3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function BarStackedBySign() {
  return (
    <BarChart
      responsive
      data={data}
      stackOffset="sign"
      margin={{ top: 25, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <ReferenceLine y={0} stroke="#000" />
      <Bar dataKey="pv" fill="#8884d8" stackId="stack" />
      <Bar dataKey="uv" fill="#82ca9d" stackId="stack" />
    </BarChart>
  );
}
