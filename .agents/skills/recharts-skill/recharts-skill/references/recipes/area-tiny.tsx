/**
 * # 迷你面积图
 * @family AreaChart
 * @group 布局与尺寸
 * @scenarios sparkline, 迷你图, 卡片小图, 仪表盘
 * @source Tiny Area Chart
 *
 * 去掉坐标轴的迷你面积图，适合卡片和仪表盘。
 *
 * 要点：
 * - 迷你图就是“只留 `<Area />`”：不写 `<XAxis />`、`<YAxis />`、`<CartesianGrid />`、`<Tooltip />`，四周的 `margin` 也压到 5px。
 * - 尺寸由外层盒子决定：`<AreaChart responsive style={{ width: '100%', height: '100%' }} />` 撑满父容器，
 *   这里的外层盒子沿用官方示例的 300 × 100。放进卡片或仪表盘时，把外层换成你的插槽尺寸即可，不要给图表本身写死宽高。
 * - 外层盒子必须有确定的高度，否则 `height: 100%` 没有参照，图表会是 0 高度。
 * - 需要悬停提示就加 `<Tooltip />`；一页里放几十个迷你图时，给 `<Area isAnimationActive={false} />` 关掉入场动画会更流畅。
 */
import { Area, AreaChart } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function AreaTiny() {
  return (
    <div style={{ width: 300, height: 100 }}>
      <AreaChart
        responsive
        data={data}
        margin={{ top: 5, right: 0, left: 0, bottom: 5 }}
        style={{ width: '100%', height: '100%' }}
      >
        <Area type="monotone" dataKey="uv" stroke="#8884d8" fill="#8884d8" />
      </AreaChart>
    </div>
  );
}
