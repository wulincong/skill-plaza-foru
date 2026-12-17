/**
 * # 按值着色的面积图
 * @family AreaChart
 * @group 视觉与动画
 * @scenarios 阈值变色, 超标标红, 条件配色, 分段着色
 * @source Area Chart Fill By Value
 *
 * 让面积在某个数值处前后分段着色：示例在零线处分成零上绿色、零下红色。
 *
 * 要点：
 * - 做法是一个 `gradientUnits="userSpaceOnUse"` 的竖直 `<linearGradient>`：它按像素坐标（`y1={0}` 到 `y2={height}`）铺满整张图，
 *   面积用 `fill="url(#splitColor)"` 引用。四个 `<stop>` 里有两个落在同一个位置（分界处），在那里形成一条硬边；
 *   离分界处越远颜色越浓，越靠近越淡（透明度 1 → 0.1）。
 * - 分界位置要用数值轴的比例尺算：`useYAxisScale()` 把数值 0 换算成像素 y，再除以 `useChartHeight()` 得到渐变的 `offset`（0–1）。
 *   这两个 hook 只能在图表内部调用，所以渐变写成了一个 `<Gradient />` 子组件。换阈值就改 `scale?.(0)` 里的 0。
 * - 这样着色会跟随坐标轴：数据变化、容器变高变矮时，分界线始终贴着阈值。
 * - 数值轴默认从 0 开始，数据全为正时分界线会落在最底下，看起来整片都是绿色。要展示“正负”效果，数据里要同时有正负值（示例数据正是如此）。
 * - 同样的办法可以用在任何阈值上（例如“超过 80 标红”），再多加一对 `<stop>` 并按同样的方式算一个 offset 即可。
 */
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis, useChartHeight, useYAxisScale } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: -1000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 500, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: -2000, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: -250, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

/** 在零线处把填充分成绿、红两段的渐变定义。 */
const Gradient = () => {
  const scale = useYAxisScale();
  const height = useChartHeight();
  const scaledZero = scale?.(0);
  if (scaledZero == null || height == null) {
    return null;
  }
  const ratio = scaledZero / height;

  return (
    <defs>
      <linearGradient id="splitColor" x1="0" x2="0" y1="0" y2={height} gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="green" stopOpacity={1} />
        <stop offset={`${ratio}`} stopColor="green" stopOpacity={0.1} />
        <stop offset={`${ratio}`} stopColor="red" stopOpacity={0.1} />
        <stop offset="1" stopColor="red" stopOpacity={1} />
      </linearGradient>
    </defs>
  );
};

export default function AreaFillByValue() {
  return (
    <AreaChart
      responsive
      data={data}
      margin={{ top: 10, right: 0, left: 0, bottom: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip />
      <Gradient />
      <Area type="monotone" dataKey="uv" stroke="#000" fill="url(#splitColor)" />
    </AreaChart>
  );
}
