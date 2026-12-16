/**
 * # 自定义内容的矩形树图
 * @family TreeMap
 * @group 视觉与动画
 * @scenarios 自定义节点, 自定义内容, 节点样式, content
 * @source Custom Content Treemap
 *
 * 用 `content` 自定义每个矩形里显示的内容，必须返回 SVG 元素。
 *
 * 要点：
 * - 示例按顶层分组的序号取色，给分组居中写名称并在左上角标序号，子矩形透明、只留描边。数据已精简。
 * - `content` 传一个组件（或函数），每个矩形（包括每一层的分组）都会调用一次，收到 `x / y / width / height / depth / index / name / root / children` 等信息，必须返回 SVG 元素（`<g>`、`<rect>`、`<text>`），不能是 HTML。用了 `content` 之后默认的名称标签不再绘制。
 * - `root` 是当前矩形的父节点：顶层分组的 `root.children.length` 就是分组总数，示例据此把 `index` 映射成 `COLORS` 的下标，让每个分组一个颜色。
 * - `depth` 从 0 开始：隐含的根节点是 0，顶层分组是 1，叶子是 2 及以上。所以示例只给 `depth < 2` 上底色，其余透明（`#ffffff00`）透出下面分组矩形的颜色；描边宽度和不透明度随深度递减（`1e-10` 是为了避开根节点的除零）。
 * - 叶子很窄时文字会溢出，可以像 `treemap-bundle-size` 那样先按 `width` / `height` 判断再决定画不画 `<text>`。
 * - 不写 `content` 就是默认渲染：顶层分组各取一种主题色，放得下名称的矩形显示名称。
 */
import { Treemap, type TreemapNode } from 'recharts';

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

const COLORS = ['#8889DD', '#9597E4', '#8DC77B', '#A5D297', '#E2CF45', '#F8C12D'];

const CustomizedContent = (props: TreemapNode) => {
  const { root, depth, x, y, width, height, index, name } = props;

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        style={{
          fill: depth < 2 ? COLORS[Math.floor((index / (root?.children?.length ?? 1)) * 6)] : '#ffffff00',
          stroke: '#fff',
          strokeWidth: 2 / (depth + 1e-10),
          strokeOpacity: 1 / (depth + 1e-10),
        }}
      />
      {depth === 1 ? (
        <text x={x + width / 2} y={y + height / 2 + 7} textAnchor="middle" fill="#fff" fontSize={14}>
          {name}
        </text>
      ) : null}
      {depth === 1 ? (
        <text x={x + 4} y={y + 18} fill="#fff" fontSize={16} fillOpacity={0.9}>
          {index + 1}
        </text>
      ) : null}
    </g>
  );
};

export default function TreemapCustomContent() {
  return (
    <Treemap
      style={{ width: '100%', height: '100%' }}
      data={data}
      dataKey="size"
      stroke="#fff"
      fill="#8884d8"
      content={CustomizedContent}
    />
  );
}
