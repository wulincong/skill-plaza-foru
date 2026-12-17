/**
 * # 双 Y 轴散点图
 * @family ScatterChart
 * @group 坐标轴与刻度
 * @scenarios 双轴, 两个 Y 轴, 两组散点
 * @source Multiple Y Axes Scatter Chart
 *
 * 两组散点各用一个 Y 轴。
 *
 * 要点：
 * - 放两个 `<YAxis>`，用 `yAxisId="left"` / `yAxisId="right"` 区分，右侧的加 `orientation="right"`；每个 `<Scatter yAxisId="...">` 只认对应的那条轴。
 * - 两组数据可以共用同一个字段名（这里都是 `y`）：量纲不同，所以各算各的刻度，左轴是 0–400、右轴是 0–800（数值轴默认从 0 起）。
 * - 给两条轴设 `stroke` 颜色，让读者一眼看出哪组点对应哪条轴。
 * - X 轴只有一个（`<XAxis type="number" dataKey="x" />`），两组点共用，所以两组的 x 要在同一个尺度上可比。
 * - 需要图例就加 `<Legend />`；两组 `name` 相同会显示成两个一样的名字，实际使用时改成有区分度的名字。
 * - `<CartesianGrid yAxisId="left" />` 指明网格跟哪根轴取刻度：两根 Y 轴都是自定义 id、没有默认的 `0` 号轴，不写的话横向网格线画不出来（上游示例漏了这一处）。
 */
import { CartesianGrid, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts';

const data01 = [
  { x: 100, y: 200, z: 200 },
  { x: 120, y: 100, z: 260 },
  { x: 170, y: 300, z: 400 },
  { x: 140, y: 250, z: 280 },
  { x: 150, y: 400, z: 500 },
  { x: 110, y: 280, z: 200 },
];
const data02 = [
  { x: 300, y: 300, z: 200 },
  { x: 400, y: 500, z: 260 },
  { x: 200, y: 700, z: 400 },
  { x: 340, y: 350, z: 280 },
  { x: 560, y: 500, z: 500 },
  { x: 230, y: 780, z: 200 },
  { x: 500, y: 400, z: 200 },
  { x: 300, y: 500, z: 260 },
  { x: 240, y: 300, z: 400 },
  { x: 320, y: 550, z: 280 },
  { x: 500, y: 400, z: 500 },
  { x: 420, y: 280, z: 200 },
];

export default function ScatterMultiYAxis() {
  return (
    <ScatterChart
      responsive
      style={{ width: '100%', height: '100%' }}
      margin={{ top: 20, right: 0, bottom: 0, left: 0 }}
    >
      <CartesianGrid stroke="#e7e5e4" yAxisId="left" />
      <XAxis type="number" dataKey="x" name="stature" unit="cm" stroke="#52525b" />
      <YAxis
        yAxisId="left"
        type="number"
        dataKey="y"
        name="weight"
        unit="kg"
        stroke="#8884d8"
        width="auto"
      />
      <YAxis
        yAxisId="right"
        type="number"
        dataKey="y"
        name="weight"
        unit="kg"
        orientation="right"
        stroke="#82ca9d"
        width="auto"
      />
      <Tooltip cursor={{ strokeDasharray: '3 3' }} />
      <Scatter yAxisId="left" name="A school" data={data01} fill="#8884d8" />
      <Scatter yAxisId="right" name="A school" data={data02} fill="#82ca9d" />
    </ScatterChart>
  );
}
