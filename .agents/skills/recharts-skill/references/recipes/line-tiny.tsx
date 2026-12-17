/**
 * # 迷你折线图
 * @family LineChart
 * @group 布局与尺寸
 * @scenarios sparkline, 迷你图, 卡片小图, 仪表盘
 * @source Tiny Line Chart
 * @height 100
 *
 * 去掉坐标轴的迷你折线，适合嵌在卡片或表格里。
 *
 * 要点：
 * - 迷你图只是“不写 `<XAxis>` / `<YAxis>` / `<CartesianGrid>` / `<Tooltip>` / `<Legend>`”的普通 `<LineChart>`，`<Line>` 本身不用改。
 * - 图表撑满父容器，大小由父元素决定：在卡片里给它一个 `width: 100%`、`height: 40` 左右的盒子即可（画廊里用 `@height 100` 展示）。
 * - `strokeWidth={2}` 让小尺寸下线条依然清晰；空间很小时再加 `dot={false}` 去掉数据点。
 * - 需要悬停提示时加 `<Tooltip />` 即可，坐标轴仍然可以不要。
 */
import { Line, LineChart } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function LineTiny() {
  return (
    <LineChart responsive data={data} style={{ width: '100%', height: '100%' }}>
      <Line
        type="monotone"
        dataKey="pv"
        stroke="#8884d8"
        strokeWidth={2}
        dot={{ fill: '#fff' }}
        activeDot={{ stroke: '#fff' }}
      />
    </LineChart>
  );
}
