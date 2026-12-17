/**
 * # 三维散点图
 * @family ScatterChart
 * @group 关系与相关
 * @scenarios 三维, 第三维映射大小, ZAxis
 * @source Three Dim Scatter Chart
 *
 * 用 `ZAxis` 把第三个维度映射为点的大小。
 *
 * 要点：
 * - `<ZAxis type="number" dataKey="z" range={[60, 400]} />` 不画任何东西，只决定点的大小：`z` 为 0 时面积取 60（px²），最大值对应 400。`range` 两端差得越大，大小对比越明显。
 * - ZAxis 默认的 domain 是 `[0, 'auto']`，所以 0 对应 `range` 的下限、数据最大值对应上限。想让数据的最小值和最大值正好铺满 `range`，就写 `domain={['dataMin', 'dataMax']}`（`scatter-custom-animation` 是这么做的）。
 * - `shape="star"` / `shape="triangle"` 是 `Scatter` 的内置符号，可选 `circle` `cross` `diamond` `square` `star` `triangle` `wye`；图例图标会自动跟着变。
 * - 两组数据各是一个 `<Scatter data={...} />`，读的是同一个 `z` 字段，所以共用一个 ZAxis；想各组用不同字段，就再放一个带 `zAxisId` 的 `<ZAxis>` 并在 Scatter 上指定。
 * - 轴的上限正好等于数据最大值，贴边的点会被画布边缘裁掉一半，所以 `margin` 右侧留了 20px（官方示例是 0）。
 */
import { CartesianGrid, Legend, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';

const data01 = [
  { x: 100, y: 200, z: 200 },
  { x: 120, y: 100, z: 260 },
  { x: 170, y: 300, z: 400 },
  { x: 140, y: 250, z: 280 },
  { x: 150, y: 400, z: 500 },
  { x: 110, y: 280, z: 200 },
];
const data02 = [
  { x: 200, y: 260, z: 240 },
  { x: 240, y: 290, z: 220 },
  { x: 190, y: 290, z: 250 },
  { x: 198, y: 250, z: 210 },
  { x: 180, y: 280, z: 260 },
  { x: 210, y: 220, z: 230 },
];

export default function Scatter3d() {
  return (
    <ScatterChart
      responsive
      style={{ width: '100%', height: '100%' }}
      margin={{ top: 20, right: 20, bottom: 0, left: 0 }}
    >
      <CartesianGrid stroke="#e7e5e4" />
      <XAxis type="number" dataKey="x" name="stature" unit="cm" stroke="#52525b" />
      <YAxis type="number" dataKey="y" name="weight" unit="kg" width="auto" stroke="#52525b" />
      <ZAxis type="number" dataKey="z" range={[60, 400]} name="score" unit="km" />
      <Tooltip cursor={{ strokeDasharray: '3 3' }} />
      <Legend />
      <Scatter name="A school" data={data01} fill="#8884d8" shape="star" />
      <Scatter name="B school" data={data02} fill="#82ca9d" shape="triangle" />
    </ScatterChart>
  );
}
