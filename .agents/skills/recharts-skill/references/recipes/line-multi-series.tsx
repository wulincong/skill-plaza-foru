/**
 * # 多系列折线图
 * @family LineChart
 * @group 趋势与变化
 * @scenarios 多条线, 多系列对比, 多指标趋势
 * @source Line Chart Has Multi Series
 *
 * 多个指标各画一条线，对比它们的走势是否同步。
 *
 * 要点：
 * - 数据是“每个系列一个数组”：`<LineChart>` 不传 `data`，而是给每个 `<Line data={s.data} />`，各系列的数据点不必一一对齐。
 * - `<XAxis dataKey="category" allowDuplicatedCategory={false} />` 把所有系列的类目去重后合成一条类目轴；不写这个 prop，重复的类目会各占一格。
 * - 换字段名时同步改 `<XAxis dataKey>` 和 `<YAxis dataKey>` / `<Line dataKey>`；`name` 会显示在 tooltip 和图例里。
 * - 官方示例三条线用的是同一种颜色；这里改成按系列取色（`color` 字段），图例和折线才分得开。
 */
import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';

const series = [
  {
    name: 'Series 1',
    color: '#8884d8',
    data: [
      { category: 'A', value: 0.1 },
      { category: 'B', value: 0.2 },
      { category: 'C', value: 0.3 },
    ],
  },
  {
    name: 'Series 2',
    color: '#82ca9d',
    data: [
      { category: 'B', value: 0.4 },
      { category: 'C', value: 0.5 },
      { category: 'D', value: 0.6 },
    ],
  },
  {
    name: 'Series 3',
    color: '#ffc658',
    data: [
      { category: 'C', value: 0.7 },
      { category: 'D', value: 0.8 },
      { category: 'E', value: 0.9 },
    ],
  },
];

export default function LineMultiSeries() {
  return (
    <LineChart responsive style={{ width: '100%', height: '100%' }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="category" type="category" allowDuplicatedCategory={false} stroke="#52525b" />
      <YAxis dataKey="value" width="auto" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      {series.map(s => (
        <Line
          key={s.name}
          dataKey="value"
          data={s.data}
          name={s.name}
          stroke={s.color}
          dot={{ fill: '#fff' }}
          activeDot={{ stroke: '#fff' }}
        />
      ))}
    </LineChart>
  );
}
