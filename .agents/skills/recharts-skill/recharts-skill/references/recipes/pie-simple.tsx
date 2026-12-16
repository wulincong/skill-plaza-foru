/**
 * # 基础饼图 / 环形图
 * @family PieChart
 * @group 构成与占比
 * @scenarios 占比, 构成, 份额, 百分比, 环形图, 甜甜圈图
 * @source 补充（非官方示例）
 *
 * 各部分占整体的比例；加上 `innerRadius` 就是环形图。
 *
 * 要点：
 * - 官方示例页没有基础饼图，此配方按官方 3.x 写法补齐，是其余饼图配方的起点。
 * - 饼图适合 2–6 个分项、且各分项之和等于整体；分项更多或需要嵌套时改用 `treemap-simple` / `sunburst-simple`。
 * - 给扇区单独上色，把 `fill` 写在数据项上：扇区和图例会用同一个颜色。不要用已废弃的 `Cell`；更复杂的定制（渐变、指针、悬停放大）用 `shape`，见 `pie-gradient`、`pie-needle`。
 * - `label` 显示各扇区的数值，也可传函数自定义文本（如百分比）。
 * - `innerRadius="55%"` + `outerRadius="80%"` 得到环形图；中心可以放总量（见 `pie-flexbox` 的 `Label` 用法）。
 * - 扇区默认从 3 点钟方向逆时针排列；想从 12 点钟方向顺时针排，设 `startAngle={90}`、`endAngle={-270}`。
 */
import { Legend, Pie, PieChart, Tooltip } from 'recharts';

const data = [
  { name: 'Group A', value: 400, fill: '#8884d8' },
  { name: 'Group B', value: 300, fill: '#82ca9d' },
  { name: 'Group C', value: 300, fill: '#ffc658' },
  { name: 'Group D', value: 200, fill: '#8dd1e1' },
];

export default function PieSimple() {
  return (
    <PieChart responsive style={{ width: '100%', height: '100%' }}>
      <Pie
        data={data}
        dataKey="value"
        nameKey="name"
        cx="50%"
        cy="50%"
        outerRadius="70%"
        // innerRadius="55%"  ← 取消注释即为环形图
        label
      />
      <Tooltip />
      <Legend />
    </PieChart>
  );
}
