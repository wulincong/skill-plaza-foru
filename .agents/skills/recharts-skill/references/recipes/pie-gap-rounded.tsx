/**
 * # 带间隙和圆角的饼图
 * @family PieChart
 * @group 视觉与动画
 * @scenarios 间隙, 圆角, 甜甜圈风格, paddingAngle, cornerRadius
 * @source Pie Chart with gap and rounded corners
 *
 * 用 `paddingAngle` 和 `cornerRadius` 做出扇区间隙与圆角。
 *
 * 要点：
 * - `paddingAngle={5}` 在相邻扇区之间留出 5° 的空隙，单位是角度而不是像素；整圆只有 360°，分项很多时不要设太大。
 * - `cornerRadius="50%"` 的单位其实是像素：字符串只会被解析成数字 50。扇区窄到放不下这么大的圆角时，Recharts 会自动把圆角收缩到刚好放下，所以这里的效果是两端全圆的“胶囊”扇区。
 * - `innerRadius="80%"`、`outerRadius="100%"` 把环做得很细，是这种甜甜圈风格好看的关键。想要实心饼图就删掉这两个属性，间隙和圆角照样生效。
 * - 各扇区的颜色来自数据项上的 `fill` 字段（3.x 仍然生效，不需要 `Cell`）；`Pie` 上的 `fill` 是没单独指定颜色时的兜底色。
 */
import { Pie, PieChart } from 'recharts';

const data = [
  { name: 'Group A', value: 400, fill: '#0088FE' },
  { name: 'Group B', value: 300, fill: '#00C49F' },
  { name: 'Group C', value: 300, fill: '#FFBB28' },
  { name: 'Group D', value: 200, fill: '#FF8042' },
];

export default function PieGapRounded({ isAnimationActive = true }: { isAnimationActive?: boolean }) {
  return (
    <PieChart responsive style={{ width: '100%', height: '100%' }}>
      <Pie
        data={data}
        innerRadius="80%"
        outerRadius="100%"
        cornerRadius="50%"
        fill="#8884d8"
        paddingAngle={5}
        dataKey="value"
        isAnimationActive={isAnimationActive}
      />
    </PieChart>
  );
}
