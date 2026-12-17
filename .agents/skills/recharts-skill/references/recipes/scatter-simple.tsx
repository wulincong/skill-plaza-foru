/**
 * # 基础散点图
 * @family ScatterChart
 * @group 关系与相关
 * @scenarios 相关性, 相关, 两个变量, 分布, 聚集与离群
 * @source Simple Scatter Chart
 *
 * 看两个数值变量之间的关系和分布。
 *
 * 要点：
 * - 散点图的两个轴都是数值轴：`<XAxis dataKey="x" type="number" />` 与 `<YAxis dataKey="y" type="number" />`。轴的 `unit` 会拼在刻度文字和提示框数值的后面（如 `100cm`），`name` 只进提示框。
 * - 数据写在每个 `<Scatter data={...} />` 上而不是图表上；放几个 `<Scatter>` 就有几组点，各用 `fill` 上色，`name` 进图例。
 * - 数值轴默认的 domain 是 `[0, 'auto']`：从 0 开始，上限取整到好看的刻度（本例 x 是 100–240，轴却是 0–240）。想让轴紧贴数据范围，就写 `domain={['dataMin', 'dataMax']}`。
 * - `<ZAxis dataKey="z" range={[64, 144]} />` 不画任何东西，只把第三个字段映射成点的大小。`range` 是符号的面积（px²），ZAxis 的默认 domain 同样从 0 起，所以这里的点落在 11–13.5px 之间。不需要第三维就删掉它，所有点变成同样大小。
 * - `isAnimationActive` 是可选 prop：在会频繁重绘的页面里传 `false` 可以关掉入场动画。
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

export default function ScatterSimple({ isAnimationActive = true }: { isAnimationActive?: boolean }) {
  return (
    <ScatterChart
      responsive
      style={{ width: '100%', height: '100%' }}
      margin={{ top: 20, right: 20, bottom: 10, left: 10 }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="x" type="number" name="stature" unit="cm" stroke="#52525b" />
      <YAxis dataKey="y" type="number" name="weight" unit="kg" width="auto" stroke="#52525b" />
      <ZAxis dataKey="z" type="number" range={[64, 144]} name="score" unit="km" />
      <Tooltip cursor={{ strokeDasharray: '3 3' }} />
      <Legend />
      <Scatter name="A school" data={data01} fill="#8884d8" isAnimationActive={isAnimationActive} />
      <Scatter name="B school" data={data02} fill="#82ca9d" isAnimationActive={isAnimationActive} />
    </ScatterChart>
  );
}
