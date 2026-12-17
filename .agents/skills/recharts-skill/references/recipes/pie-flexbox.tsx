/**
 * # Flex 布局中的饼图
 * @family PieChart
 * @group 布局与尺寸
 * @scenarios flex 布局, 并排多图, 自适应尺寸
 * @source Pie Chart in Flexbox
 * @height 360
 *
 * `responsive` 配合 flex 属性控制多张饼图的尺寸与排布。
 *
 * 要点：
 * - 带 `responsive` 的图表按标准 CSS 规则定尺寸，所以它就是一个普通的盒子。放进 flex 容器后，用 `flex`、`width`、`maxWidth`、`maxHeight`、`aspectRatio` 这些 CSS 属性就能控制每张图的大小，不需要 `ResponsiveContainer`。
 * - 三张饼图各演示一种约束：`flex: '1 1 120px'`（从 120px 起步、可伸可缩）、`maxWidth: '300px'`（限制最大宽度）、`maxHeight: '20vh'`（限制最大高度）。每张饼图中心的 `Label` 写的就是它用的约束。
 * - `flexWrap: 'wrap'` 让容器变窄时自动换行；`alignItems: 'stretch'` 让子项在交叉轴上撑满容器。
 * - 坑：是否换行看的是各项 `flex-basis` 的合计，收缩只发生在同一行内部。官方示例第一张写的是 `flex: 1 1 200px`，在 400–500px 宽的容器里三张放不进一行，会换成两行、撑出固定高度的父容器；这里改成 120px 让它们保持并排。
 * - 饼图始终在自己的盒子里按较短的一边画圆并居中，所以盒子不是正方形时饼图只会变小，不会变形。
 * - `height: 'calc(100% - 20px)'` 里的 20px 对应容器上下各 10px 的 padding。容器要同时写 `boxSizing: 'border-box'`，否则边框和 padding 会把总高度撑出父容器。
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

export default function PieFlexbox() {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        boxSizing: 'border-box',
        width: '100%',
        height: '100%',
        border: '1px solid #ccc',
        padding: '10px',
        justifyContent: 'space-around',
        alignItems: 'stretch',
      }}
    >
      <PieChart responsive style={{ height: 'calc(100% - 20px)', width: '33%', flex: '1 1 120px', aspectRatio: 1 }}>
        <MyPie />
        <Label position="center" fill="#666">
          Flex: 1 1 120px
        </Label>
      </PieChart>

      <PieChart responsive style={{ height: 'calc(100% - 20px)', width: '33%', maxWidth: '300px', aspectRatio: 1 }}>
        <MyPie />
        <Label position="center" fill="#666">
          maxWidth: &#39;300px&#39;
        </Label>
      </PieChart>

      <PieChart responsive style={{ height: 'calc(100% - 20px)', maxHeight: '20vh', width: '33%', aspectRatio: 1 }}>
        <MyPie />
        <Label position="center" fill="#666">
          maxHeight: &#39;20vh&#39;
        </Label>
      </PieChart>
    </div>
  );
}
