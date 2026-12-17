/**
 * # 迷你柱状图
 * @family BarChart
 * @group 布局与尺寸
 * @scenarios sparkline, 迷你图, 卡片小图, 仪表盘
 * @source Tiny Bar Chart
 * @height 120
 *
 * 去掉坐标轴的迷你柱状图。
 *
 * 要点：
 * - 迷你图只保留 `<Bar />`：不渲染 `<XAxis />`、`<YAxis />`、`<CartesianGrid />`、`<Tooltip />`，所有空间都留给柱子。
 * - 尺寸用 `maxWidth` / `maxHeight` 封顶（官方示例约 300 × 100），容器更小时自动缩小；这是少数建议写死尺寸上限的场景。
 * - 数据多了柱子会变细，一般只放最近 5–12 个点；用 `barCategoryGap="20%"` 调柱间距。
 * - 想支持悬停查看数值，加一个 `<Tooltip />` 即可，不影响布局。
 */
import { Bar, BarChart } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function BarTiny() {
  return (
    <BarChart
      responsive
      data={data}
      style={{ width: '100%', maxWidth: 300, height: '100%', maxHeight: 100 }}
    >
      <Bar dataKey="uv" fill="#8884d8" />
    </BarChart>
  );
}
