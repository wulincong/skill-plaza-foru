/**
 * # 基础矩形树图
 * @family TreeMap
 * @group 构成与占比
 * @scenarios 矩形树图, 层级占比, 面积占比, 大量类别占比
 * @source Simple Treemap
 *
 * 用矩形面积表示层级数据的占比，类别很多、饼图放不下时用它。
 *
 * 要点：
 * - 带 `children` 的节点是一个分组，叶子按 `size` 铺满分组区域。数据已精简。
 * - 数据是嵌套对象数组：只有叶子需要写数值（`dataKey` 指向的字段），分组的面积由子节点自动求和，不用自己算。
 * - `aspectRatio={4 / 3}` 是布局参数（每个矩形的目标宽高比，默认 1.618），不是 CSS；尺寸由 `style` 决定。`Treemap` 没有 `responsive` prop，写 `style={{ width: '100%', height: '100%' }}` 即可撑满父容器（父容器要有明确高度），但 3.11.3 只在挂载时读一次尺寸，容器变了不会自动重排。
 * - 写了 `fill` / `stroke` 后所有矩形统一用这个颜色、靠白色描边分隔；不写则顶层分组各取一种主题色，子矩形透明、透出所在分组的颜色。
 * - `type` 默认 `"flat"`，一次铺开全部层级；想让点击分组逐级放大、带面包屑返回，改用 `type="nest"`（见 `treemap-nested`）。
 * - 矩形宽高都大于 20px 且放得下名称时才显示默认标签；要自己控制文字和配色用 `content`（见 `treemap-custom-content`）。
 */
import { Treemap } from 'recharts';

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
    ],
  },
  {
    name: 'data',
    children: [
      { name: 'Data', size: 20544 },
      { name: 'DataList', size: 19788 },
      { name: 'NodeSprite', size: 19382 },
      { name: 'ScaleBinding', size: 11275 },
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
  {
    name: 'operator',
    children: [
      { name: 'Labeler', size: 9956 },
      {
        name: 'layout',
        children: [
          { name: 'NodeLinkTreeLayout', size: 12870 },
          { name: 'RadialTreeLayout', size: 12348 },
          { name: 'CirclePackingLayout', size: 12003 },
          { name: 'ForceDirectedLayout', size: 8411 },
        ],
      },
      { name: 'Distortion', size: 6314 },
    ],
  },
];

export default function TreemapSimple() {
  return (
    <Treemap
      style={{ width: '100%', height: '100%' }}
      data={data}
      dataKey="size"
      aspectRatio={4 / 3}
      stroke="#fff"
      fill="#8884d8"
    />
  );
}
