/**
 * # 响应式饼图（ResponsiveContainer）
 * @family PieChart
 * @group 布局与尺寸
 * @scenarios 响应式, 自适应宽度, 容器自适应, ResponsiveContainer
 * @source Pie Responsive Container
 *
 * 用 `ResponsiveContainer` 包裹饼图，饼图随容器自动缩放。
 *
 * 要点：
 * - 新项目改用图表的 `responsive` prop（见 `pie-simple`），不再需要外包容器。
 * - `<ResponsiveContainer>` 不写 `width` / `height` 时默认都是 `100%`，所以父元素必须有明确尺寸：这里用 `height: 300` 的 `div`，否则高度量出来是 0、图表不渲染。
 * - 饼图默认圆心在绘图区中心、`outerRadius` 是可用最大半径的 80%，所以容器变窄时饼图会跟着变小；用了容器也不需要再给图表加 `responsive`。
 * - `label` 在每个扇区上显示数值；示例所有扇区共用 `fill="#8884d8"` 一种颜色。想让每个扇区不同色，用 `shape`（`Cell` 已废弃），写法见 `pie-simple`。
 */
import { Pie, PieChart, ResponsiveContainer } from 'recharts';

const data = [
  { name: 'Group A', value: 400 },
  { name: 'Group B', value: 300 },
  { name: 'Group C', value: 300 },
  { name: 'Group D', value: 200 },
];

export default function ResponsivePie() {
  return (
    <div style={{ width: '100%', height: 300 }}>
      <ResponsiveContainer>
        <PieChart>
          <Pie dataKey="value" data={data} fill="#8884d8" label />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
