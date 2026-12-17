/**
 * # 横向折线图
 * @family LineChart
 * @group 趋势与变化
 * @scenarios 横向折线, 类别名过长, 纵向阅读
 * @source Vertical Line Chart
 *
 * `layout="vertical"` 让折线沿纵向展开，适合类别名很长的场景。
 *
 * 要点：
 * - `layout="vertical"` 写在图表上：X 轴变成**数值轴**（`type="number"`），Y 轴变成**类目轴**（`dataKey="name" type="category"`）。
 * - 两个轴的 `dataKey` / `type` 要跟着对调。
 * - 没有写 `type` 的 `<Line>` 默认是 `type="linear"` 直线连接；要平滑就加 `type="monotone"`。
 * - 类目名很长时用 `<YAxis width="auto" />`，轴宽会按最长的标签自适应，不会截断。
 * - 横向图天然又高又窄，父容器给它一个偏窄、偏高的盒子效果最好；同样的对调写法也适用于 BarChart 和 AreaChart。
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

export default function LineVertical() {
  return (
    <LineChart
      layout="vertical"
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis type="number" stroke="#52525b" />
      <YAxis dataKey="name" type="category" width="auto" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Line dataKey="pv" stroke="#8884d8" dot={{ fill: '#fff' }} activeDot={{ stroke: '#fff' }} />
      <Line dataKey="uv" stroke="#82ca9d" dot={{ fill: '#fff' }} activeDot={{ stroke: '#fff' }} />
    </LineChart>
  );
}
