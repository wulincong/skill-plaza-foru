/**
 * # 带参考线的折线图
 * @family LineChart
 * @group 目标·阈值·进度
 * @scenarios 趋势, 目标线, 阈值, 均值线, 警戒线, 达标
 * @source Line Chart With Reference Lines
 *
 * 在趋势图上叠加目标线、阈值线或均值线，一眼看出是否达标。
 *
 * 要点：
 * - `<ReferenceLine y={9800} />` 画水平参考线，`<ReferenceLine x="Page C" />` 画竖直参考线。
 * - `label` 接字符串或对象（位置、颜色、字号）；`ifOverflow="extendDomain"` 可让参考线超出数据范围时自动扩展 Y 轴。
 * - 目标值通常不在数据里，直接写成常量即可；均值可以先用数组求出来再传入。
 * - 同样的写法适用于 AreaChart、BarChart、ComposedChart。
 */
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function LineReferenceLines() {
  return (
    <LineChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <ReferenceLine x="Page C" stroke="#ff7300" label="Max PV PAGE" />
      <ReferenceLine y={9800} stroke="#ff7300" label="Max" />
      <Line type="monotone" dataKey="pv" stroke="#8884d8" dot={{ fill: '#fff' }} activeDot={{ stroke: '#fff' }} />
      <Line type="monotone" dataKey="uv" stroke="#82ca9d" dot={{ fill: '#fff' }} activeDot={{ stroke: '#fff' }} />
    </LineChart>
  );
}
