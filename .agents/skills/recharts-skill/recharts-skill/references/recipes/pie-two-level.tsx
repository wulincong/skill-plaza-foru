/**
 * # 双层饼图
 * @family PieChart
 * @group 构成与占比
 * @scenarios 两层占比, 主类 + 子类, 内外圈, 嵌套占比
 * @source Two Level Pie Chart
 *
 * 内外两个 Pie 分别表示大类与其子类的占比。
 *
 * 要点：
 * - 一个 `PieChart` 里放两个 `<Pie>`：内层 `outerRadius="50%"` 画实心的大类，外层 `innerRadius="60%" outerRadius="80%"` 画环形的子类。半径的百分比以容器较短边的一半为基准。
 * - 两层各是一个独立的数组，不需要嵌套；但子类之和要等于对应的大类（A = A1 + A2 = 400），两层的扇区角度才会一一对齐。
 * - 两层都是从一个角度开始依次排列的（默认从 3 点钟方向开始），所以两层数据的先后顺序必须一致。
 * - 想让子类颜色跟随大类：给数据项加 `fill` 字段，或用 `shape` 按扇区上色（写法见 `pie-simple`）。
 * - `label` 只加在外层上，显示每个子类的数值；两层都加会挤在一起。扇区默认带白色描边，同色的相邻扇区也分得清。
 */
import { Pie, PieChart, Tooltip } from 'recharts';

const data01 = [
  { name: 'Group A', value: 400 },
  { name: 'Group B', value: 300 },
  { name: 'Group C', value: 300 },
  { name: 'Group D', value: 200 },
];
const data02 = [
  { name: 'A1', value: 100 },
  { name: 'A2', value: 300 },
  { name: 'B1', value: 100 },
  { name: 'B2', value: 80 },
  { name: 'B3', value: 40 },
  { name: 'B4', value: 30 },
  { name: 'B5', value: 50 },
  { name: 'C1', value: 100 },
  { name: 'C2', value: 200 },
  { name: 'D1', value: 150 },
  { name: 'D2', value: 50 },
];

export default function PieTwoLevel({ isAnimationActive = true }: { isAnimationActive?: boolean }) {
  return (
    <PieChart responsive style={{ width: '100%', height: '100%' }}>
      <Pie
        data={data01}
        dataKey="value"
        cx="50%"
        cy="50%"
        outerRadius="50%"
        fill="#8884d8"
        isAnimationActive={isAnimationActive}
      />
      <Pie
        data={data02}
        dataKey="value"
        cx="50%"
        cy="50%"
        innerRadius="60%"
        outerRadius="80%"
        fill="#82ca9d"
        label
        isAnimationActive={isAnimationActive}
      />
      <Tooltip />
    </PieChart>
  );
}
