/**
 * # 基础旭日图
 * @family SunburstChart
 * @group 构成与占比
 * @scenarios 旭日图, 径向层级, 层级占比
 * @source Sunburst Chart Example
 *
 * 用同心环表示层级的占比：最内环是第一层，往外每一环是下一层。
 *
 * 要点：
 * - 扇区角度就是占比；示例用 `startAngle` / `endAngle` 画成半圆。
 * - `data` 是单个根对象（不是数组），每层用 `children` 嵌套，层数不限；节点的 `fill` 只管自己，子节点不写颜色就继承父节点的颜色，所以只给第一层各写一个 `fill`，整条分支就同色。
 * - 扇区角度直接取节点自己的 `value`，不会用子节点求和：父节点的 `value` 要等于子节点之和，否则子环会露出空缺（子节点偏小）或伸进旁边的扇区（子节点偏大）。示例里 `level 4` 比父节点小，所以只占父扇区的一部分。
 * - `startAngle={90} endAngle={270}` 从 6 点钟方向顺时针画到 12 点钟方向，得到左半圆；默认 0–360 是整圆。`innerRadius`（默认 50）是中心留空的半径。
 * - 每一环的厚度 = (`outerRadius` − `innerRadius`) ÷ 层数，层越多环越细；`outerRadius` 不写就是容器的内切圆半径。`padding` 是扇区之间分隔线的宽度，`ringPadding` 是环与环之间的间隔。
 * - 默认给每个扇区标上它的数值（`value`）；想显示名称写 `label={{ dataKey: 'name' }}`，想关掉写 `label={false}`（`textOptions` 已废弃）。扇区很小时标签会叠在一起，按扇区宽度判断放不放得下再显示（`treemap-bundle-size` 有这种写法）。悬停提示用 `<Tooltip />`；`SunburstChart` 支持 `responsive`，配 `style` 撑满父容器。
 */
import { SunburstChart, type SunburstData, Tooltip } from 'recharts';

const hierarchy: SunburstData = {
  name: 'Root',
  value: 100,
  children: [
    {
      name: 'Child1',
      fill: '#264653',
      value: 30,
      children: [
        { name: 'third child', value: 10 },
        { name: 'another child', value: 5 },
        {
          name: 'next child',
          value: 15,
          children: [
            { name: 'third level child', value: 5 },
            { name: 'third level child', value: 5 },
            { name: 'third level child', value: 5, children: [{ name: 'level 4', value: 2 }] },
          ],
        },
      ],
    },
    {
      name: 'Child2',
      fill: '#2a9d8f',
      value: 20,
      children: [
        { name: 'another child', value: 10 },
        {
          name: 'next child',
          value: 10,
          children: [
            { name: 'level 3 of child 2', value: 5 },
            { name: 'level 3 of child 2', value: 3 },
            { name: 'level 3 of child 2', value: 2 },
          ],
        },
      ],
    },
    { name: 'Child3', fill: '#e9c46a', value: 20 },
    {
      name: 'Child4',
      fill: '#F4A261',
      value: 10,
      children: [
        { name: 'child4 child', value: 5 },
        { name: 'child4 child', value: 5 },
      ],
    },
    { name: 'Child5', fill: '#e76f51', value: 20 },
  ],
};

export default function SunburstSimple() {
  return (
    <SunburstChart
      responsive
      style={{ width: '100%', height: '100%' }}
      startAngle={90}
      endAngle={270}
      data={hierarchy}
    >
      <Tooltip />
    </SunburstChart>
  );
}
