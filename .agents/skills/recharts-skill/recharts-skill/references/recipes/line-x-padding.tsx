/**
 * # X 轴留白的折线图
 * @family LineChart
 * @group 坐标轴与刻度
 * @scenarios 首尾留白, padding, 两端留白
 * @source Line Chart With X Axis Padding
 *
 * 用 XAxis 的 `padding` 控制首尾数据点与坐标轴的距离。
 *
 * 要点：
 * - `padding={{ left: 30, right: 30 }}` 是首尾两个刻度到绘图区边缘的距离（单位 px），默认都是 0；只想改一侧就只写 `left` 或 `right`。
 * - 默认时第一个和最后一个数据点正好落在绘图区的左右边缘上，圆点会压在 Y 轴线和右边界上；`padding` 就是把它们往里收的办法。
 * - `padding` 会压缩刻度可用的宽度，标签挤不下时 Recharts 会自动少显示几个刻度；需要全部显示时加 `interval={0}`。
 * - 同一个 prop 也适用于 YAxis（写 `{ top, bottom }`），横向折线图和条形图里用它控制上下的留白。
 * - 3.11 还支持字符串 `padding="gap"` / `"no-gap"`，按相邻数据的间距自动计算留白，主要给柱状图用。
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

export default function LineXPadding() {
  return (
    <LineChart responsive data={data} style={{ width: '100%', height: '100%' }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" padding={{ left: 30, right: 30 }} stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Line type="monotone" dataKey="pv" stroke="#8884d8" dot={{ fill: '#fff' }} activeDot={{ r: 8, stroke: '#fff' }} />
      <Line type="monotone" dataKey="uv" stroke="#82ca9d" dot={{ fill: '#fff' }} activeDot={{ stroke: '#fff' }} />
    </LineChart>
  );
}
