/**
 * # 双 Y 轴柱状图
 * @family BarChart
 * @group 坐标轴与刻度
 * @scenarios 双轴, 两个 Y 轴, 量纲不同
 * @source Biaxial Bar Chart
 *
 * 两个指标量纲不同时，各用一个 Y 轴。
 *
 * 要点：
 * - 每条 `<YAxis yAxisId="..." />` 和每个 `<Bar yAxisId="..." />` 靠 `yAxisId` 配对；系列的 `yAxisId` 默认是 `0`，而这里两条轴的 id 是 `left` / `right`，所以每个系列都必须显式指定。
 * - 第二条轴用 `orientation="right"` 放到右侧；把轴的 `stroke` 设成对应系列的颜色，读者一眼知道哪根柱子读哪条轴。
 * - `width="auto"` 让 Y 轴宽度自适应刻度文字，左右两边都不用手调留白。
 * - `<CartesianGrid yAxisId="left" />` 指明网格跟哪根轴取刻度：两根 Y 轴都是自定义 id、没有默认的 `0` 号轴，不写的话横向网格线画不出来（上游示例漏了这一处）。
 * - 柱 + 线各用一个 Y 轴时改用 `ComposedChart`（见 `composed-*` 配方）；给 `<Bar name="PV" unit="次" />` 加上名称和单位，Tooltip 和图例会带上。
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

export default function BarBiaxial() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" yAxisId="left" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis yAxisId="left" orientation="left" stroke="#8884d8" width="auto" />
      <YAxis yAxisId="right" orientation="right" stroke="#82ca9d" width="auto" />
      <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Bar yAxisId="left" dataKey="pv" fill="#8884d8" />
      <Bar yAxisId="right" dataKey="uv" fill="#82ca9d" />
    </BarChart>
  );
}
