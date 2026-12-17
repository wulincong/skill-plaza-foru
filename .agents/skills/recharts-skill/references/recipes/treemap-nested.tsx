/**
 * # 嵌套矩形树图
 * @family TreeMap
 * @group 构成与占比
 * @scenarios 嵌套层级, 两级树图, nest
 * @source Nested Treemap
 *
 * `type="nest"` 的矩形树图：点击分组逐级下钻，底部面包屑回到上级。
 *
 * 要点：
 * - 先只铺开顶层分组，点击哪个分组就放大到它的子节点。数据已精简。
 * - 下钻和面包屑都是 `type="nest"` 内置的，不用自己写状态：点击带 `children` 的矩形，它就成为新的根并重新布局；SVG 底部固定留 30px 放面包屑，所以图高要比期望的绘图区多留一点。
 * - 下钻后 `depth` 从新的根重新计算：当前层的节点 `depth` 为 1，自定义 `content` 里按深度写字号、边框时要留意。
 * - `nameKey="name"` 决定面包屑和提示框里显示的字段（默认就是 `name`）；`<Tooltip />` 显示的是 `名称 : 数值`，数值是子节点之和。
 * - 下钻状态存在组件内部：`data` 的引用一变（比如写在 render 里每次新建数组）或容器尺寸变化，就会退回第一层。数据用模块级常量或 `useMemo` 保持稳定。
 * - `Treemap` 没有 `responsive` prop，用 `style` 撑满父容器；只有两层、不需要点击时用默认的 `type="flat"`（见 `treemap-simple`），想自己画每个矩形见 `treemap-bundle-size`。
 */
import { Tooltip, Treemap } from 'recharts';

const data = [
  {
    name: 'axis',
    children: [
      { name: 'Axis', size: 24593 },
      { name: 'CartesianAxes', size: 6703 },
      { name: 'Axes', size: 1302 },
    ],
  },
  {
    name: 'controls',
    children: [
      { name: 'TooltipControl', size: 8435 },
      { name: 'SelectionControl', size: 7862 },
      { name: 'PanZoomControl', size: 5222 },
      { name: 'ClickControl', size: 3824 },
    ],
  },
  {
    name: 'data',
    children: [
      { name: 'Data', size: 20544 },
      { name: 'DataList', size: 19788 },
      { name: 'NodeSprite', size: 19382 },
      {
        name: 'render',
        children: [
          { name: 'EdgeRenderer', size: 5569 },
          { name: 'ShapeRenderer', size: 2247 },
          { name: 'ArrowType', size: 698 },
        ],
      },
      { name: 'TreeBuilder', size: 9930 },
    ],
  },
  {
    name: 'events',
    children: [
      { name: 'DataEvent', size: 7313 },
      { name: 'SelectionEvent', size: 6880 },
      { name: 'TooltipEvent', size: 3701 },
    ],
  },
  {
    name: 'legend',
    children: [
      { name: 'Legend', size: 20859 },
      { name: 'LegendRange', size: 10530 },
      { name: 'LegendItem', size: 4614 },
    ],
  },
];

export default function TreemapNested() {
  return (
    <Treemap
      style={{ width: '100%', height: '100%' }}
      data={data}
      dataKey="size"
      nameKey="name"
      aspectRatio={4 / 3}
      stroke="#fff"
      fill="#8884d8"
      type="nest"
    >
      <Tooltip />
    </Treemap>
  );
}
