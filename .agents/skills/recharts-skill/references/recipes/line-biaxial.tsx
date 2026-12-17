/**
 * # 双 Y 轴折线图
 * @family LineChart
 * @group 坐标轴与刻度
 * @scenarios 双轴, 两个 Y 轴, 量纲不同, 单位不同
 * @source Biaxial Line Chart
 *
 * 两个指标数值范围差异大时，各用一个 Y 轴（`yAxisId`）。
 *
 * 要点：
 * - 写两个轴：`<YAxis yAxisId="left" />` 和 `<YAxis yAxisId="right" orientation="right" />`，再用 `yAxisId` 把每条 `<Line>` 挂到对应的轴上。
 * - `yAxisId` 可以是字符串或数字，两边要一致；不写 `yAxisId` 的系列默认挂到 `0` 号轴，所以每条线都要显式指定。
 * - 建议把轴的 `stroke`（或 `tick` 颜色）设成和对应折线同一个颜色，读者才知道哪条线读哪个刻度。
 * - 两个轴各自独立推算量程，所以两条线的交点没有数值含义，不要据此下结论。
 * - `<CartesianGrid yAxisId="left" />` 指明网格跟哪根轴取刻度：两根 Y 轴都是自定义 id、没有默认的 `0` 号轴，不写的话横向网格线画不出来（上游示例漏了这一处）。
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

export default function LineBiaxial() {
  return (
    <LineChart
      responsive
      data={data}
      margin={{ top: 15, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" yAxisId="left" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis yAxisId="left" width="auto" stroke="#52525b" />
      <YAxis yAxisId="right" orientation="right" width="auto" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Line
        yAxisId="left"
        type="monotone"
        dataKey="pv"
        stroke="#8884d8"
        dot={{ fill: '#fff' }}
        activeDot={{ r: 8, stroke: '#fff' }}
      />
      <Line
        yAxisId="right"
        type="monotone"
        dataKey="uv"
        stroke="#82ca9d"
        dot={{ fill: '#fff' }}
        activeDot={{ stroke: '#fff' }}
      />
    </LineChart>
  );
}
