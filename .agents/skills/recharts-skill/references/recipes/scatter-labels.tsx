/**
 * # 带标签的散点图
 * @family ScatterChart
 * @group 视觉与动画
 * @scenarios 散点标签, 标注, LabelList
 * @source Scatter Chart With Labels
 *
 * 在每个散点旁显示文本标签。
 *
 * 要点：
 * - 把 `<LabelList dataKey="x" />` 放进 `<Scatter>` 里，就会给每个点加一个标签。散点的 `LabelList` 必须显式写 `dataKey`（取哪个字段当文字），`fill` 指定文字颜色。
 * - `position` 决定标签相对点的位置（如 `top`、`right`、`inside`），`formatter` 可以改写文字，`background` 给文字加底色。
 * - 这里 `ZAxis range={[900, 4000]}` 把点放得很大（直径约 52–71px），标签才不会和点挤在一起；点很密时标签会互相重叠，按需调小 `range` 或只给部分点加标签。
 * - `activeShape={{ fill: '#008000' }}`：悬停时该点变绿。想完全控制悬停样式就传一个函数（写法见 `scatter-cells`）。
 */
import { CartesianGrid, LabelList, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';

const data = [
  { x: 100, y: 200, z: 200 },
  { x: 120, y: 100, z: 260 },
  { x: 170, y: 300, z: 400 },
  { x: 140, y: 250, z: 280 },
  { x: 150, y: 400, z: 500 },
  { x: 110, y: 280, z: 200 },
];

export default function ScatterLabels() {
  return (
    <ScatterChart
      responsive
      style={{ width: '100%', height: '100%' }}
      margin={{ top: 20, right: 0, bottom: 0, left: 0 }}
    >
      <CartesianGrid stroke="#e7e5e4" />
      <XAxis type="number" dataKey="x" name="stature" unit="cm" stroke="#52525b" />
      <YAxis type="number" dataKey="y" name="weight" unit="kg" width="auto" stroke="#52525b" />
      <Tooltip cursor={{ strokeDasharray: '3 3' }} />
      <Scatter name="A school" data={data} fill="#8884d8" activeShape={{ fill: '#008000' }}>
        <LabelList dataKey="x" fill="#000000" />
      </Scatter>
      <ZAxis range={[900, 4000]} dataKey="z" />
    </ScatterChart>
  );
}
