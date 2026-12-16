/**
 * # 基础折线图
 * @family LineChart
 * @group 趋势与变化
 * @scenarios 趋势, 走势, 随时间变化, 单指标, 时间序列
 * @source Simple Line Chart
 *
 * 看一个或几个指标随时间、阶段等有序类别变化的起点配方。
 *
 * 要点：
 * - `responsive` + `style={{ width: '100%', height: '100%' }}` 让图表撑满父容器，父容器要有明确高度；
 *   想固定宽高比就把 height 换成 `aspectRatio: 1.618`。
 * - `<XAxis dataKey="name" />` 指定类目轴字段；每个 `<Line dataKey="..." />` 画一条线。
 * - `type="monotone"` 平滑且不过冲，`type="linear"` 直线连接。
 * - `<YAxis width="auto" />` 让 Y 轴宽度自适应刻度文字（3.x 写法）。
 * - 需要悬停提示加 `<Tooltip />`，需要图例加 `<Legend />`。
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

export default function LineSimple() {
  return (
    <LineChart
      responsive
      data={data}
      margin={{ top: 5, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Line type="monotone" dataKey="pv" stroke="#8884d8" dot={{ fill: '#fff' }} activeDot={{ r: 8, stroke: '#fff' }} />
      <Line type="monotone" dataKey="uv" stroke="#82ca9d" dot={{ fill: '#fff' }} activeDot={{ stroke: '#fff' }} />
    </LineChart>
  );
}
