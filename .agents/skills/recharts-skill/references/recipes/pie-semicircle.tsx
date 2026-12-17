/**
 * # 半圆 / 指定角度饼图
 * @family PieChart
 * @group 构成与占比
 * @scenarios 半圆, 仪表, 指定角度, startAngle / endAngle
 * @source Straight Angle Pie Chart
 *
 * 用 `startAngle` / `endAngle` 画出半圆或任意角度的扇形。
 *
 * 要点：
 * - 角度以 3 点钟方向为 0°、逆时针增大，默认 `startAngle={0} endAngle={360}`。`startAngle={180} endAngle={0}` 表示从 9 点钟方向经 12 点钟方向扫到 3 点钟方向，也就是上半圆；`startAngle` 大于 `endAngle` 时，扇区在屏幕上按顺时针排列。
 * - `cy="100%"` 把圆心压到容器底边，半圆才“站”在底边上。
 * - `outerRadius="120%"` 以容器较短边的一半为基准。半圆需要一块 2:1 的画布才放得下两侧的标签，所以外面套了一个纵向的 flex 容器，图表写成 `width: 100%` + `aspectRatio: 2`，高度不够时由 `maxHeight: 100%` 兜底，并在父容器里垂直居中。官方示例也是在图表样式里写的 `aspectRatio: 2`。
 * - 要画别的角度（比如 270° 的仪表弧）就改 `startAngle` / `endAngle` 两个数，并把 `cy` 从 `100%` 调回 `50%` 左右，让弧线的圆心回到容器中间。
 * - `label` 显示各扇区的数值；半圆的扇区比较扁、标签靠得近，嫌挤的话给 `label` 传一个函数只显示百分比。
 */
import { Pie, PieChart } from 'recharts';

const data = [
  { name: 'Group A', value: 400 },
  { name: 'Group B', value: 300 },
  { name: 'Group C', value: 300 },
  { name: 'Group D', value: 200 },
  { name: 'Group E', value: 278 },
  { name: 'Group F', value: 189 },
];

export default function PieSemicircle({ isAnimationActive = true }: { isAnimationActive?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', width: '100%', height: '100%' }}>
      <PieChart responsive style={{ width: '100%', maxHeight: '100%', aspectRatio: 2 }}>
        <Pie
          dataKey="value"
          startAngle={180}
          endAngle={0}
          data={data}
          cx="50%"
          cy="100%"
          outerRadius="120%"
          fill="#8884d8"
          label
          isAnimationActive={isAnimationActive}
        />
      </PieChart>
    </div>
  );
}
