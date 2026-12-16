/**
 * # 自定义形状柱状图
 * @family BarChart
 * @group 视觉与动画
 * @scenarios 自定义柱形, 三角柱, 圆角柱, shape
 * @source Custom Shape Bar Chart
 *
 * 用 `shape` 自绘柱子（如三角柱），并用自定义 `LabelList` 给柱子加同色数值标签。
 *
 * 要点：
 * - `shape` 接一个组件，props（`BarShapeProps`）里有 `x / y / width / height`（像素）、`index`（第几根柱）、`isActive`、`payload`（原始数据行）等，返回自己的 SVG 元素即可。
 * - `getPath` 从左下角出发，用两段三次贝塞尔曲线收拢到顶部中点、再对称展开到右下角；控制点落在宽度的 1/3、1/2、2/3 处，所以柱子两侧是内凹的弧线。
 * - `activeBar`（布尔 `true`）让激活态复用同一个 `shape`，只是 `isActive` 变成 `true`：这里据此把 `strokeWidth` 从 0 变成 5，配合 `transition: 'stroke-width 0.3s'` 得到描边动画。
 * - `<LabelList content={CustomColorLabel} position="top" />`：自定义标签组件拿到 `LabelProps`（含 `index`），透传给 `<Label>` 并覆盖 `fill`，让数值标签与柱子同色。
 * - 按柱取色用 `colors[index % colors.length]`；只要圆角、不要换形状的话无需自定义 `shape`，直接 `<Bar radius={[10, 10, 0, 0]} />`（见 `bar-simple`）。
 */
import { Bar, BarChart, BarShapeProps, CartesianGrid, Label, LabelList, LabelProps, Tooltip, XAxis, YAxis } from 'recharts';

const colors = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#ff0000', '#ffc0cb', '#000000'];

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

const getPath = (x: number, y: number, width: number, height: number) =>
  `M${x},${y + height}` +
  `C${x + width / 3},${y + height} ${x + width / 2},${y + height / 3} ${x + width / 2},${y}` +
  `C${x + width / 2},${y + height / 3} ${x + (2 * width) / 3},${y + height} ${x + width},${y + height}` +
  'Z';

const TriangleBar = (props: BarShapeProps) => {
  const { x, y, width, height, index } = props;

  const color = colors[index % colors.length];

  return (
    <path
      strokeWidth={props.isActive ? 5 : 0}
      d={getPath(x, y, width, height)}
      stroke={color}
      fill={color}
      style={{
        transition: 'stroke-width 0.3s ease-out',
      }}
    />
  );
};

const CustomColorLabel = (props: LabelProps) => {
  const fill = colors[(props.index ?? 0) % colors.length];
  return <Label {...props} fill={fill} />;
};

export default function BarCustomShape() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <Tooltip cursor={{ fillOpacity: 0.5 }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Bar dataKey="uv" fill="#8884d8" shape={TriangleBar} activeBar>
        <LabelList content={CustomColorLabel} position="top" />
      </Bar>
    </BarChart>
  );
}
