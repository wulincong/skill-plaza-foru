/**
 * # 柱 + 线 + 面积组合图
 * @family ComposedChart
 * @group 类别比较与排名
 * @scenarios 柱线组合, 量率同图, 组合图, 柱线面积
 * @source Line Bar Area Composed Chart
 *
 * 在同一张图里组合柱、折线、面积和散点来表达不同指标。
 *
 * 要点：
 * - `ComposedChart` 里可以混用 `<Bar />`、`<Line />`、`<Area />`、`<Scatter />`：它们共用图表上的 `data`，各自的 `dataKey` 取不同字段。
 * - 官方示例给 `<XAxis scale="band" />`：每个类目占一个带宽，柱子画在带宽内，折线、面积和散点的点落在带宽中心，几种图型自然对齐。
 * - 绘制顺序就是 JSX 顺序：面积在最下、散点在最上；`Area` / `Line` 的 `type="monotone"` 表示平滑曲线。
 * - 两个指标量纲不同时，给 `YAxis` 和系列分别加 `yAxisId`（见 `bar-biaxial`）。
 * - 图例文字默认取 `dataKey`，用 `name` 改成可读名称；不需要哪个系列就删掉对应那一行。
 */
import { Area, Bar, CartesianGrid, ComposedChart, Legend, Line, Scatter, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 590, pv: 800, amt: 1400, cnt: 490 },
  { name: 'Page B', uv: 868, pv: 967, amt: 1506, cnt: 590 },
  { name: 'Page C', uv: 1397, pv: 1098, amt: 989, cnt: 350 },
  { name: 'Page D', uv: 1480, pv: 1200, amt: 1228, cnt: 480 },
  { name: 'Page E', uv: 1520, pv: 1108, amt: 1100, cnt: 460 },
  { name: 'Page F', uv: 1400, pv: 680, amt: 1700, cnt: 380 },
];

export default function ComposedLineBarArea() {
  return (
    <ComposedChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, bottom: 0, left: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid stroke="#f5f5f5" />
      <XAxis dataKey="name" scale="band" stroke="#52525b" />
      <YAxis width="auto" niceTicks="snap125" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Area type="monotone" dataKey="amt" fill="#8884d8" stroke="#8884d8" />
      <Bar dataKey="pv" barSize={20} fill="#413ea0" />
      <Line type="monotone" dataKey="uv" stroke="#ff7300" />
      <Scatter dataKey="cnt" fill="red" />
    </ComposedChart>
  );
}
