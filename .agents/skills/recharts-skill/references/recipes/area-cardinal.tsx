/**
 * # 平滑面积图
 * @family AreaChart
 * @group 视觉与动画
 * @scenarios 平滑曲线, cardinal, 曲线插值
 * @source Cardinal Area Chart
 *
 * 用 d3-shape 的 `curveCardinal` 让面积边缘更平滑。
 *
 * 要点：
 * - `type` 除了内置字符串（`monotone`、`basis`、`step`…），还可以直接传 d3-shape 的曲线工厂，这里是 `curveCardinal.tension(0.2)`。
 *   这是全部配方里唯一需要额外依赖的地方：`npm i d3-shape`，类型来自 `@types/d3-shape`。不想加依赖就用内置的 `type="basis"`，效果接近。
 * - `tension` 取 0–1：0 是标准的 Catmull–Rom 样条（最圆润），1 退化为直线；0.2 比默认略“紧”一点。
 * - cardinal 曲线会穿过每个数据点，但不保证单调，数据起伏大时可能过冲（凸出极值）。不能过冲就用 `type="monotone"`。
 * - 两个 `<Area />` 用同一个 `dataKey="uv"`，只是为了叠在一起对比插值效果；实际使用时保留一个即可。
 * - `fillOpacity={0.3}` 让两层半透明面积可以互相看见。
 */
import { curveCardinal } from 'd3-shape';
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

const cardinal = curveCardinal.tension(0.2);

export default function AreaCardinal() {
  return (
    <AreaChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip />
      <Area type="monotone" dataKey="uv" stroke="#8884d8" fill="#8884d8" fillOpacity={0.3} />
      <Area type={cardinal} dataKey="uv" stroke="#82ca9d" fill="#82ca9d" fillOpacity={0.3} />
    </AreaChart>
  );
}
