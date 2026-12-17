/**
 * # 基础柱状图
 * @family BarChart
 * @group 类别比较与排名
 * @scenarios 类别对比, 比较, 排名, 各项数值
 * @source Simple Bar Chart
 *
 * 比较若干类别的大小，最通用的对比图。
 *
 * 要点：
 * - `<XAxis dataKey="name" />` 指定类目轴字段；每个 `<Bar dataKey="..." />` 是一个系列，多个 `<Bar>` 默认并排（分组柱）。
 * - `radius={[10, 10, 0, 0]}` 依次圆化左上、右上、右下、左下四个角，这里只圆顶部。
 * - `activeBar={{ fill, stroke }}` 定制“Tooltip 激活的那根柱子”的外观（官方故意用撞色示意）；不需要就删掉，或设为 `false`。
 * - `<YAxis width="auto" />` 让数值轴宽度自适应刻度文字，避免数字被截断。
 * - 想要横向柱、排名榜看 `bar-horizontal`；想同时看总量与构成看 `bar-stacked`。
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

export default function BarSimple() {
  return (
    <BarChart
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
      <Bar
        dataKey="pv"
        fill="#8884d8"
        activeBar={{ fill: '#ffc0cb', stroke: '#0000ff' }}
        radius={[10, 10, 0, 0]}
      />
      <Bar
        dataKey="uv"
        fill="#82ca9d"
        activeBar={{ fill: '#ffd700', stroke: '#800080' }}
        radius={[10, 10, 0, 0]}
      />
    </BarChart>
  );
}
