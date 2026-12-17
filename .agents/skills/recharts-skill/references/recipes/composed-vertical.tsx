/**
 * # 横向组合图
 * @family ComposedChart
 * @group 类别比较与排名
 * @scenarios 横向组合, 长标签, layout vertical, 柱线组合
 * @source Vertical Composed Chart
 *
 * `layout="vertical"` 的柱 + 线 + 面积组合图。
 *
 * 要点：
 * - `layout="vertical"` 把类目轴竖着放，两个轴的角色互换：`<XAxis type="number" />` 是数值轴，`<YAxis dataKey="name" type="category" scale="band" />` 是类目轴。
 * - 类目自下而上排列（第一行数据在最下面），适合类别名较长的场景；想从上往下读，把数据倒序或给 `<YAxis reversed />`。
 * - `Area` / `Line` 在横向布局下同样可用，这里沿用了官方示例的直线连接（未设 `type`）。
 * - `width="auto"` 让类目轴的宽度自适应标签，长标签不会被截断。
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

export default function ComposedVertical() {
  return (
    <ComposedChart
      layout="vertical"
      responsive
      data={data}
      margin={{ top: 20, right: 0, bottom: 0, left: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid stroke="#f5f5f5" />
      <XAxis type="number" niceTicks="snap125" stroke="#52525b" />
      <YAxis dataKey="name" type="category" scale="band" width="auto" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Area dataKey="amt" fill="#8884d8" stroke="#8884d8" />
      <Bar dataKey="pv" barSize={20} fill="#413ea0" />
      <Line dataKey="uv" stroke="#ff7300" />
    </ComposedChart>
  );
}
