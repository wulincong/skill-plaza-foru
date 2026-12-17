/**
 * # 堆叠面积图
 * @family AreaChart
 * @group 趋势与变化
 * @scenarios 堆叠面积, 总量与构成, 多层面积
 * @source Stacked Area Chart
 *
 * 多系列堆叠，同时看总量和各部分的构成变化。
 *
 * 要点：
 * - 给每个 `<Area />` 设相同的 `stackId`（如 `stackId="1"`）就会堆叠；不设 `stackId` 的面积不参与堆叠，独立绘制。
 * - 堆叠后每一层的高度是“自己的值”，顶边位置是“累计值”，所以最上面那条边就是总量趋势。
 * - 各层的上下顺序由 `<Area />` 的书写顺序决定：先写的在最下面。
 * - 系列含负值时用 `<AreaChart stackOffset="sign" />` 让正负分开堆叠；要归一化成 100% 用 `stackOffset="expand"`，见 `area-percent`。
 * - `niceTicks="snap125"` 把数值轴的刻度步长固定为 {1, 2, 2.5, 5} × 10ⁿ，标签更整齐（代价是边缘可能留白）；默认的 `"auto"` 更省空间。
 */
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function AreaStacked() {
  return (
    <AreaChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" niceTicks="snap125" stroke="#52525b" />
      <YAxis width="auto" niceTicks="snap125" stroke="#52525b" />
      <Tooltip />
      <Area type="monotone" dataKey="uv" stackId="1" stroke="#8884d8" fill="#8884d8" />
      <Area type="monotone" dataKey="pv" stackId="1" stroke="#82ca9d" fill="#82ca9d" />
      <Area type="monotone" dataKey="amt" stackId="1" stroke="#ffc658" fill="#ffc658" />
    </AreaChart>
  );
}
