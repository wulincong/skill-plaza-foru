/**
 * # 堆叠柱状图
 * @family BarChart
 * @group 类别比较与排名
 * @scenarios 堆叠柱, 总量与构成, 分组堆叠
 * @source Stacked Bar Chart
 *
 * 每根柱子按系列堆叠，同时看总量与构成。
 *
 * 要点：
 * - `stackId` 相同的 `<Bar>` 堆成一根柱子；`stackId` 不同或不写的 `<Bar>` 各成一组、组间并排——“分组堆叠”就靠这一点（见 `bar-mixed-sizes`）。
 * - 数据是宽表：每个类目一个对象，每个系列一个数值字段（`{ name, pv, uv }`），累计值由 Recharts 计算。
 * - `background` 在每根柱子的位置画一条与柱同宽、贯穿整个绘图区高度的浅色底条，用来标出“总量槽位”。
 * - `<YAxis niceTicks="snap125" />`（3.8+）把刻度吸附到 1 / 2 / 2.5 / 5 × 10ⁿ，标签更整齐；它只对数值轴有效，类目轴上写了也没有作用。
 * - 常见改法：`<BarChart stackOffset="expand">` 变成百分比堆叠；`stackOffset="sign"` 让正负值分向两侧（见 `bar-population-pyramid`）。
 */
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function BarStacked() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" niceTicks="snap125" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Bar dataKey="pv" stackId="a" fill="#8884d8" background />
      <Bar dataKey="uv" stackId="a" fill="#82ca9d" background />
    </BarChart>
  );
}
