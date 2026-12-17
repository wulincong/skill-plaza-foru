/**
 * # 响应式面积图（ResponsiveContainer）
 * @family AreaChart
 * @group 布局与尺寸
 * @scenarios 响应式, 自适应宽度, 容器自适应, ResponsiveContainer
 * @source Area Responsive Container
 *
 * 用 `ResponsiveContainer` 包裹图表实现自适应，这是 3.3 之前版本的写法。
 *
 * 要点：
 * - 新项目改用图表的 `responsive` prop（见 `line-simple`），不再需要外包容器。
 * - `ResponsiveContainer` 量的是自己，所以父元素必须有明确尺寸：这里用 `height: 300` 的 `div`。父元素高度由内容决定时量出来是 0，图表不会渲染。
 * - `width="100%" height="100%"` 是最稳妥的写法。官方示例写的是 `width="100%" aspect={1.618} maxHeight={500}`（高度按宽度算、最多 500px），那种写法下容器自身高度仍是 0、图表靠溢出显示，父元素不会自动撑高，放进定高盒子会溢出，所以这里改成定高父容器。
 * - 里面图表的 `width` / `height` 由容器提供，不用再写；用了 `ResponsiveContainer` 也不需要再给图表加 `responsive`。
 * - 图表本身是带参考线的面积图：`<ReferenceLine x="Page C">` 画竖线、`y={4000}` 画横线，详见 `line-reference-lines`。
 */
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function ResponsiveArea() {
  return (
    <div style={{ width: '100%', height: 300 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{
            top: 20,
            right: 0,
            left: 0,
            bottom: 0,
          }}
        >
          <XAxis dataKey="name" />
          <YAxis width="auto" />
          <CartesianGrid strokeDasharray="3 3" />
          <Tooltip />
          <ReferenceLine x="Page C" stroke="green" label="Min PAGE" />
          <ReferenceLine y={4000} label="Max" stroke="red" strokeDasharray="3 3" />
          <Area type="monotone" dataKey="uv" stroke="#8884d8" fill="#8884d8" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
