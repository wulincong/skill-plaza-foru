/**
 * # 同数据多图型组合图
 * @family ComposedChart
 * @group 视觉与动画
 * @scenarios 同数据多图型, 柱线叠加, 双重编码
 * @source Same Data Composed Chart
 *
 * 同一份数据同时用柱和线两种图型表达。
 *
 * 要点：
 * - `<Bar dataKey="uv" />` 和 `<Line dataKey="uv" />` 用同一个 `dataKey` 即可叠加，不需要复制数据；柱子写在 JSX 前面，线就画在柱子上方。
 * - 折线默认带圆点，去掉更干净：`<Line dataKey="uv" dot={false} />`。
 * - 图例和 Tooltip 会出现两条同名（都是 `uv`）的记录：给其中一个加 `legendType="none"`、`tooltipType="none"` 即可隐藏，或者用 `name` 区分开。
 * - 这是一种“双重编码”，用两种视觉通道强调同一个指标；换成不同指标就是 `composed-line-bar-area`。
 */
import { Bar, CartesianGrid, ComposedChart, Legend, Line, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 590, pv: 800, amt: 1400 },
  { name: 'Page B', uv: 868, pv: 967, amt: 1506 },
  { name: 'Page C', uv: 1397, pv: 1098, amt: 989 },
  { name: 'Page D', uv: 1480, pv: 1200, amt: 1228 },
  { name: 'Page E', uv: 1520, pv: 1108, amt: 1100 },
  { name: 'Page F', uv: 1400, pv: 680, amt: 1700 },
];

export default function ComposedSameData() {
  return (
    <ComposedChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, bottom: 0, left: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid stroke="#f5f5f5" />
      <XAxis dataKey="name" scale="band" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Bar dataKey="uv" barSize={20} fill="#413ea0" />
      <Line type="monotone" dataKey="uv" stroke="#ff7300" />
    </ComposedChart>
  );
}
