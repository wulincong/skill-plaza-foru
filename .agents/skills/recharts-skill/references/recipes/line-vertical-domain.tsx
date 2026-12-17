/**
 * # 指定量程的横向折线图
 * @family LineChart
 * @group 坐标轴与刻度
 * @scenarios 固定量程, 指定范围, domain, 满分 100
 * @source Vertical Line Chart With Specified Domain
 *
 * 给数值轴写 `domain`（如 `[0, 'dataMax + 1000']` 或 `[0, 100]`），把量程固定住，不再让 Recharts 自动推算。
 *
 * 要点：
 * - 这是横向图（`layout="vertical"`），数值轴在底部，所以 `domain` 写在 `<XAxis type="number">` 上；普通纵向布局时把同样的 `domain` 写到 `<YAxis>` 上即可。
 * - `domain` 的每一项可以是数字、`'dataMin'` / `'dataMax'`、`'dataMax + 1000'` 这类表达式字符串，或一个接收 `[dataMin, dataMax]` 并返回新范围的函数。
 * - 想固定成 `0–100` 就写 `domain={[0, 100]}`；数据超出这个范围时要加 `allowDataOverflow` 才会真的裁剪，否则量程会被自动放大到能容纳全部数据。
 * - `domain` 只管量程，刻度个数和间距仍由 Recharts 自动挑选，需要控制时再加 `ticks` 或 `tickCount`。
 */
import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function LineVerticalDomain() {
  return (
    <LineChart
      layout="vertical"
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis type="number" domain={[0, 'dataMax + 1000']} stroke="#52525b" />
      <YAxis dataKey="name" type="category" width="auto" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Line dataKey="pv" stroke="#8884d8" dot={{ fill: '#fff' }} activeDot={{ stroke: '#fff' }} />
      <Line dataKey="uv" stroke="#82ca9d" dot={{ fill: '#fff' }} activeDot={{ stroke: '#fff' }} />
    </LineChart>
  );
}
