/**
 * # Grid 布局中的饼图
 * @family PieChart
 * @group 布局与尺寸
 * @scenarios grid 布局, 网格布局, 自适应尺寸
 * @source Pie Chart in Grid
 * @height 360
 *
 * `responsive` 配合 CSS Grid 让饼图填满单元格。
 *
 * 要点：
 * - 带 `responsive` 的图表按标准 CSS 规则定尺寸，所以每张 `PieChart` 可以直接当 grid item 用：`gridColumn`、`gridRow` 决定它占哪几个单元格，不用再包一层容器。
 * - 容器是 3 列 × 3 行的九宫格：左上角的饼图跨 2×2，右侧两个各占 1×1，底部的横跨整行（3×1）。每张饼图中心的 `Label` 写的是它占的格子。
 * - 行高要写 `minmax(0, 1fr)` 而不是 `1fr`：`1fr` 的最小值默认是内容高度，会被正方形的图表撑开，三行就不再等分。官方示例的父容器高度是自适应的，所以不受影响。
 * - `maxWidth: '100%'`、`maxHeight: '100%'` 加 `aspectRatio: 1`：图表尽量保持正方形，但不超过单元格。饼图本身按较短的一边画圆，所以单元格不是正方形时它只是变小，不会变形。
 * - 底部那张写了 `height: '100%'` 和 `margin: '0 auto'`：高度撑满一行，auto 外边距让它在整行里水平居中。
 * - 容器的高度设为 `100%` 并写 `boxSizing: 'border-box'`，三行才会按父容器的实际高度等分。父容器没有确定高度时，行会被内容撑开。
 */
import { Label, Pie, PieChart } from 'recharts';

const data = [
  { name: 'Group A', value: 400, fill: '#0088FE' },
  { name: 'Group B', value: 300, fill: '#00C49F' },
  { name: 'Group C', value: 300, fill: '#FFBB28' },
  { name: 'Group D', value: 200, fill: '#FF8042' },
];

const MyPie = () => (
  <Pie data={data} dataKey="value" nameKey="name" outerRadius="80%" innerRadius="60%" isAnimationActive={false} />
);

export default function PieGrid() {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gridTemplateRows: 'repeat(3, minmax(0, 1fr))',
        gap: '10px',
        boxSizing: 'border-box',
        width: '100%',
        height: '100%',
        border: '1px solid #ccc',
        padding: '10px',
      }}
    >
      <PieChart
        responsive
        style={{
          gridColumn: '1 / 3',
          gridRow: '1 / 3',
          border: '1px solid #ddd',
          maxWidth: '100%',
          maxHeight: '100%',
          aspectRatio: 1,
        }}
      >
        <MyPie />
        <Label position="center" fill="#666">
          2x2 cell
        </Label>
      </PieChart>

      <PieChart
        responsive
        style={{
          gridColumn: '3 / 4',
          gridRow: '1 / 2',
          border: '1px solid #ddd',
          maxWidth: '100%',
          maxHeight: '100%',
          aspectRatio: 1,
        }}
      >
        <MyPie />
        <Label position="center" fill="#666">
          1x1 cell
        </Label>
      </PieChart>

      <PieChart
        responsive
        style={{
          gridColumn: '3 / 4',
          gridRow: '2 / 3',
          border: '1px solid #ddd',
          maxWidth: '100%',
          maxHeight: '100%',
          aspectRatio: 1,
        }}
      >
        <MyPie />
        <Label position="center" fill="#666">
          1x1 cell
        </Label>
      </PieChart>

      <PieChart
        responsive
        style={{
          gridColumn: '1 / 4',
          gridRow: '3 / 4',
          border: '1px solid #ddd',
          height: '100%',
          aspectRatio: 1,
          margin: '0 auto',
        }}
      >
        <MyPie />
        <Label position="center" fill="#666">
          3x1 cell
        </Label>
      </PieChart>
    </div>
  );
}
