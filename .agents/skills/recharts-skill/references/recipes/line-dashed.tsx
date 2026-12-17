/**
 * # 实线 + 虚线折线图
 * @family LineChart
 * @group 趋势与变化
 * @scenarios 虚线, 预测值, 计划 vs 实际, 预估区间
 * @source Dashed Line Chart
 *
 * 用虚线区分预测值、计划值这类非实际数据。
 *
 * 要点：
 * - `strokeDasharray` 是 SVG 的“线段 长 间隔 长”序列（单位 px）：`"5 5"` 是普通虚线，`"3 4 5 2"` 是长短交替的花线。
 * - 官方示例里两条线都用了虚线，为的是对比两种节奏；实际使用时“实际值”那条不写这个 prop（实线），只给“预测 / 计划”那条加虚线。
 * - 图例图标会自动跟着变成同样的虚线，不需要另外设置。
 * - 数据形状与 `line-simple` 相同（`{ name, pv, uv, amt }`），换成“月份 + 实际 + 预测”的字段名即可。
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

export default function LineDashed() {
  return (
    <LineChart
      responsive
      data={data}
      margin={{ top: 15, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Line
        type="monotone"
        dataKey="pv"
        stroke="#8884d8"
        strokeDasharray="5 5"
        dot={{ fill: '#fff' }}
        activeDot={{ stroke: '#fff' }}
      />
      <Line
        type="monotone"
        dataKey="uv"
        stroke="#82ca9d"
        strokeDasharray="3 4 5 2"
        dot={{ fill: '#fff' }}
        activeDot={{ stroke: '#fff' }}
      />
    </LineChart>
  );
}
