/**
 * # 带轴标题的组合图
 * @family ComposedChart
 * @group 坐标轴与刻度
 * @scenarios 轴标题, 轴名称, axis label, 单位标注
 * @source Composed Chart With Axis Labels
 *
 * 给 X / Y 轴加标题文字。
 *
 * 要点：
 * - `<XAxis label={{ value: 'Pages', position: 'insideBottomRight', offset: 0 }} />`：`label` 接字符串或对象，对象里可以写 `position`、`angle`、`offset`、`fill`、`fontSize`。
 * - Y 轴标题用 `angle: -90` 竖排；`position: 'insideLeft'` 把它放进绘图区左侧，不占用额外边距。放到绘图区外（`'top'`、`'left'` 等）时要相应加大 `margin`。
 * - 标题放在绘图区内要留意别和数据重叠：X 轴标题靠右下角、Y 轴标题贴左缘是最常用的组合。
 * - `label` 也可以直接写字符串 `<YAxis label="Index" />`（显示在轴线中央），或传函数返回自定义 SVG。
 * - 刻度文字本身要加单位或格式化，用 `tickFormatter`，它和轴标题是两回事。
 */
import { Area, Bar, CartesianGrid, ComposedChart, Legend, Line, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 590, pv: 800, amt: 1400 },
  { name: 'Page B', uv: 868, pv: 967, amt: 1506 },
  { name: 'Page C', uv: 1397, pv: 1098, amt: 989 },
  { name: 'Page D', uv: 1480, pv: 1200, amt: 1228 },
  { name: 'Page E', uv: 1520, pv: 1108, amt: 1100 },
  { name: 'Page F', uv: 1400, pv: 680, amt: 1700 },
];

export default function ComposedAxisLabels() {
  return (
    <ComposedChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, bottom: 0, left: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid stroke="#f5f5f5" />
      <XAxis dataKey="name" label={{ value: 'Pages', position: 'insideBottomRight', offset: 0 }} scale="band" stroke="#52525b" />
      <YAxis label={{ value: 'Index', angle: -90, position: 'insideLeft' }} width="auto" stroke="#52525b" />
      <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Area type="monotone" dataKey="amt" fill="#8884d8" stroke="#8884d8" />
      <Bar dataKey="pv" barSize={20} fill="#413ea0" />
      <Line type="monotone" dataKey="uv" stroke="#ff7300" />
    </ComposedChart>
  );
}
