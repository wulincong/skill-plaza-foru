/**
 * # 渐变饼图
 * @family PieChart
 * @group 视觉与动画
 * @scenarios 渐变, gradient, 立体感
 * @source Pie Chart with Gradient
 *
 * 用 SVG `radialGradient` 给扇区填充径向渐变，做出由中心向外越来越实的立体感。
 *
 * 要点：
 * - 渐变定义写在 `shape` 里，按 `props.index` 给每个扇区各生成一组 `radialGradient` 和 `clipPath`；`id` 在页面内不能重复，所以都带上序号。
 * - 填充渐变用 `gradientUnits="userSpaceOnUse"`，并把圆心和半径设成饼图本身的 `cx`、`cy`、`outerRadius`。这样所有扇区共用同一个“从圆心向外”的坐标系，颜色从中心透明（`stopOpacity={0}`）渐变到边缘 0.8。
 * - 描边渐变没写 `gradientUnits`，用的是默认的 `objectBoundingBox`：坐标是 0–1，相对单个扇区自己的包围盒。
 * - 悬停高亮是个技巧：把 `strokeWidth` 设成巨大的 `'100%'`，让描边把整个扇区填满；再用 `clipPath` 把描边裁剪在扇区形状内，就不会盖住相邻的扇区。
 * - 数据取自官方示例的 mock 生成器（字段 `label`、`x`、`y`、`z`），这里固化成静态数组。`dataKey="x"` 表示用 `x` 当扇区的数值，换成业务数据时记得同步改 `dataKey`。
 */
import { Pie, PieChart, Sector, Tooltip } from 'recharts';
import type { PieSectorShapeProps } from 'recharts';

const data = [
  { label: 'Iter: 0', x: 237, y: 779, z: 1983 },
  { label: 'Iter: 1', x: 123, y: 588, z: 1916 },
  { label: 'Iter: 2', x: 257, y: 490, z: 1289 },
  { label: 'Iter: 3', x: 175, y: 797, z: 1832 },
];

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

const GradientSector = (props: PieSectorShapeProps) => {
  const color = COLORS[props.index % COLORS.length];
  const gradientCenterX = (typeof props.width === 'number' ? props.width : 0) / 2;
  const gradientCenterY = (typeof props.height === 'number' ? props.height : 0) / 2;

  return (
    <>
      <defs>
        <radialGradient
          id={`fillGradient${props.index}`}
          cx={props.cx}
          cy={props.cy}
          r={props.outerRadius}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={color} stopOpacity={0} />
          <stop offset="100%" stopColor={color} stopOpacity={0.8} />
        </radialGradient>
        <radialGradient id={`borderGradient${props.index}`} cx={gradientCenterX} cy={gradientCenterY}>
          <stop offset="0%" stopColor={color} stopOpacity={0} />
          <stop offset="100%" stopColor={color} stopOpacity={0.8} />
        </radialGradient>
        <clipPath id={`clipPath${props.index}`}>
          <Sector {...props} />
        </clipPath>
      </defs>
      <Sector
        {...props}
        clipPath={`url(#clipPath${props.index})`}
        fill={`url(#fillGradient${props.index})`}
        stroke={`url(#borderGradient${props.index})`}
        strokeWidth={props.isActive ? '100%' : 0}
      />
    </>
  );
};

export default function PieGradient({ isAnimationActive = true }: { isAnimationActive?: boolean }) {
  return (
    <PieChart responsive style={{ width: '100%', height: '100%' }}>
      <Pie data={data} dataKey="x" isAnimationActive={isAnimationActive} shape={GradientSector} innerRadius="20%" />
      <Tooltip />
    </PieChart>
  );
}
