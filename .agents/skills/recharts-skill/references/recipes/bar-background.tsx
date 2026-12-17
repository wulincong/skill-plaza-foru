/**
 * # 带背景的柱状图
 * @family BarChart
 * @group 目标·阈值·进度
 * @scenarios 目标背景, 满量程, 进度条, 背景轨道
 * @source Bar Chart with background
 *
 * 柱子后面铺一层浅色背景轨道，像进度条一样显示占满量程的比例。
 *
 * 要点：
 * - `<Bar background={{ fill: '#eee' }} />`：背景块和柱子同宽，高度从坐标区顶部到底部（而不是到某个目标值），所以它表示的是“满量程”。
 * - `background` 也接受 `true`（默认浅灰）或一个渲染函数，按 `props.payload` 可以给每根柱子画不同的背景。
 * - 要表达“目标值”，在背景之上加 `<ReferenceLine y={9000} stroke="#ff7300" />`；只需要柱子的比例感时，用这个 `background` 就够了。
 * - 圆角要分别设置：柱子用 `radius`，背景写在自己的对象里，如 `background={{ fill: '#eee', radius: [6, 6, 0, 0] }}`。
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

export default function BarBackground() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 25, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Bar dataKey="pv" fill="#8884d8" background={{ fill: '#eee' }} />
      <Bar dataKey="uv" fill="#82ca9d" />
    </BarChart>
  );
}
