/**
 * # 带连线的散点图
 * @family ScatterChart
 * @group 关系与相关
 * @scenarios 散点连线, 轨迹, 路径, 两点间连线
 * @source Joint Line Scatter Chart
 *
 * 把散点用线连起来，表示轨迹或对应关系。
 *
 * 要点：
 * - `<Scatter line />` 按数据顺序把点连成折线，线色自动取该组的 `fill`；`lineJointType="monotone"` 让连线变平滑，默认是直线（`linear`）。
 * - 点的顺序就是连线的顺序：轨迹类数据请先按时间或 x 排好序再传入。
 * - `lineType="fitting"` 不再逐点相连，而是画一条线性回归趋势线。
 * - `line` 也可以写成对象来改线的样式，如 `line={{ strokeDasharray: '5 5' }}`。
 * - `<ZAxis type="number" range={[100, 100]} />` 让所有点一样大（10px）；`shape="cross"` / `shape="diamond"` 换点的符号。
 * - 轴的上限正好等于数据最大值，贴边的点会被画布边缘裁掉一半，所以 `margin` 右侧留了 20px（官方示例是 0）。
 */
import { CartesianGrid, Legend, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';

const data01 = [
  { x: 10, y: 30 },
  { x: 30, y: 200 },
  { x: 45, y: 100 },
  { x: 50, y: 400 },
  { x: 70, y: 150 },
  { x: 100, y: 250 },
];
const data02 = [
  { x: 30, y: 20 },
  { x: 50, y: 180 },
  { x: 75, y: 240 },
  { x: 100, y: 100 },
  { x: 120, y: 190 },
];

export default function ScatterJointLine() {
  return (
    <ScatterChart
      responsive
      style={{ width: '100%', height: '100%' }}
      margin={{ top: 20, right: 20, bottom: 0, left: 0 }}
    >
      <CartesianGrid stroke="#e7e5e4" />
      <XAxis type="number" dataKey="x" name="stature" unit="cm" stroke="#52525b" />
      <YAxis type="number" dataKey="y" name="weight" unit="kg" width="auto" stroke="#52525b" />
      <ZAxis type="number" range={[100, 100]} />
      <Tooltip cursor={{ strokeDasharray: '3 3' }} />
      <Legend />
      <Scatter name="A school" data={data01} fill="#8884d8" line shape="cross" />
      <Scatter name="B school" data={data02} fill="#82ca9d" line lineJointType="monotone" shape="diamond" />
    </ScatterChart>
  );
}
