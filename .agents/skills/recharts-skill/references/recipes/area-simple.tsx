/**
 * # 基础面积图
 * @family AreaChart
 * @group 趋势与变化
 * @scenarios 体量, 累积, 总量趋势, 面积图
 * @source Simple Area Chart
 *
 * 用面积强调单个指标的体量随时间的积累。
 *
 * 要点：
 * - `<Area type="monotone" dataKey="uv" />` 画一个面积系列；和折线图相比多了 `fill`，适合强调“量”而不是“走势”。
 * - 渐变填充：在 `<defs>` 里定义一个自上而下的 `<linearGradient>`，面积用 `fill="url(#colorUv)"` 引用。
 *   同时要写 `fillOpacity={1}`：面积的默认填充透明度是 0.6，不关掉会把渐变一起压暗。
 * - 多个系列并列写多个 `<Area />` 即可，后画的盖在前画的上面；系列之间有包含关系、或者要看总量时改用堆叠，见 `area-stacked`。
 * - 渐变的 `id` 在页面内必须唯一。同一页面放多张图时用 `useId()` 生成，写法见 `area-range-custom-animation`。
 * - `animationBegin` / `animationDuration`（毫秒）分别控制入场动画的延迟和时长。
 */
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

export default function AreaSimple() {
  return (
    <AreaChart
      responsive
      data={data}
      margin={{ top: 10, right: 0, left: 0, bottom: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <defs>
        <linearGradient id="colorUv" x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor="#8884d8" stopOpacity={0.8} />
          <stop offset="95%" stopColor="#8884d8" stopOpacity={0} />
        </linearGradient>
        <linearGradient id="colorPv" x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor="#82ca9d" stopOpacity={0.8} />
          <stop offset="95%" stopColor="#82ca9d" stopOpacity={0} />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip />
      <Area
        type="monotone"
        dataKey="uv"
        stroke="#8884d8"
        fillOpacity={1}
        fill="url(#colorUv)"
        animationBegin={200}
        animationDuration={1300}
      />
      <Area type="monotone" dataKey="pv" stroke="#82ca9d" fillOpacity={1} fill="url(#colorPv)" />
    </AreaChart>
  );
}
