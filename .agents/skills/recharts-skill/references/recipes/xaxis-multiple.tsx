/**
 * # 多 X 轴折线图
 * @family LineChart
 * @group 坐标轴与刻度
 * @scenarios 多 X 轴, 双时间轴, 两种横轴刻度
 * @source Multiple X Axes
 *
 * 同一张图叠加多条 X 轴，每个系列各绑一条自己的横轴。
 *
 * 要点：
 * - 适合两个时间粒度、或横轴量纲不同的指标共用一张图；示例叠了 4 条。
 * - 只要同一类型的轴（XAxis / YAxis / ZAxis）不止一条且都指定了 `xAxisId`，每个图形元素（`<Line>` / `<Area>` / `<Bar>` …）也必须写同一个 `xAxisId`；`<Tooltip>` 同样要用 `axisId` 指定吸附到哪条轴。
 * - 每条轴的排布方式互相独立：`dataKey="name"` 那条是类目轴（按数据顺序等距），`type="number"` 的轴按数值大小排布。示例里每个系列用和轴相同的 `dataKey`，y 值和 x 值是同一个字段，画出来是对角线；`name` 那条是字符串，主要用来演示轴与系列的绑定。
 * - `orientation="top"` 把整条轴翻到图表上方；`mirror` 只把刻度文字翻到轴线的另一侧（画进图表内部），轴线位置不变。`height` 是这条轴在布局里占的高度，要放得下刻度文字。
 * - 示例没有写 `<YAxis />`，所以不显示 Y 轴；所有折线共用一条隐含的 Y 轴，范围由全部系列的数据决定。需要右轴或不同量纲时，再给 `<YAxis yAxisId>` 和系列配对。
 */
import { Line, LineChart, Tooltip, XAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function XaxisMultiple() {
  return (
    <LineChart responsive data={data} style={{ width: '100%', height: '100%' }}>
      <XAxis dataKey="name" xAxisId="a" orientation="top" height={40} />
      <XAxis mirror dataKey="uv" xAxisId="b" height={50} />
      <XAxis dataKey="pv" type="number" xAxisId="c" height={60} />
      <XAxis mirror dataKey="amt" type="number" orientation="top" xAxisId="d" height={20} />
      <Tooltip axisId="a" />
      <Line dataKey="name" xAxisId="a" />
      <Line dataKey="uv" xAxisId="b" />
      <Line dataKey="pv" xAxisId="c" />
      <Line dataKey="amt" xAxisId="d" />
    </LineChart>
  );
}
