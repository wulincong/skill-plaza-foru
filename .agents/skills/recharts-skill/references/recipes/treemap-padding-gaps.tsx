/**
 * # 带间距的矩形树图
 * @family TreeMap
 * @group 视觉与动画
 * @scenarios 间距, 留白, padding, 分组间隙
 * @source Treemap with Padding and Gaps
 *
 * 用 `nodeInset` 控制分组与子矩形之间的留白，`nodeGap` 控制同级矩形之间的缝。
 *
 * 要点：
 * - 示例配合自定义 `content` 给叶子上名称。数据已精简。
 * - `nodeInset`（3.9+）：每个带子节点的矩形先把自己的区域四周各缩进这么多像素，再给子节点布局，所以看到的是“父矩形与子矩形之间的留白”。它每一层都生效（最外层也不例外），层数越多可用面积越少。
 * - `nodeGap`：同一层的相邻矩形之间各让出一半，形成一条缝；贴着父容器边缘的那一侧不缩进，所以缝只出现在兄弟之间，外圈留白交给 `nodeInset`。
 * - 两者默认都是 0，矩形紧贴、只能靠描边分隔；想同时有“分组内留白 + 矩形间缝隙”就像示例一样两个都写。
 * - 这里用 `content` 自己画矩形：只有叶子（没有 `children`）且宽大于 36、高大于 18 时才写名称，分组矩形只上底色、子矩形透明透出底色；`nameKey="name"` 让提示框显示名称。
 * - 颜色按顶层分组的序号从 `colors` 里取，算式里的 `5` 是颜色个数，换调色板时记得一起改。
 */
import { Tooltip, Treemap, type TreemapNode } from 'recharts';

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

const colors = ['#8889DD', '#3a6bd6', '#ce6d1d', '#45b622', '#E2CF45'];

const renderNodeGapAndPaddingContent = (props: TreemapNode) => {
  const { root, depth, x, y, width, height, index, name, children } = props;

  const isLeaf = !children || children.length === 0;

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        style={{
          fill: depth < 2 ? colors[Math.floor((index / (root?.children?.length ?? 1)) * 5)] : '#ffffff00',
          stroke: '#fff',
          strokeWidth: 1,
        }}
      />
      {isLeaf && width > 36 && height > 18 ? (
        <text x={x + width / 2} y={y + height / 2 + 4} textAnchor="middle" fill="#fff" fontSize={12}>
          {name}
        </text>
      ) : null}
    </g>
  );
};

export default function TreemapPaddingGaps() {
  return (
    <Treemap
      style={{ width: '100%', height: '100%' }}
      data={data}
      dataKey="size"
      nameKey="name"
      aspectRatio={4 / 3}
      nodeInset={6}
      nodeGap={6}
      content={renderNodeGapAndPaddingContent}
    >
      <Tooltip />
    </Treemap>
  );
}
