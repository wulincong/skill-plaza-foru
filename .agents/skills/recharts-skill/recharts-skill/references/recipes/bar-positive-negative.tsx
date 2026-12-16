/**
 * # 正负值柱状图
 * @family BarChart
 * @group 增减·盈亏
 * @scenarios 正负值, 盈亏, 增减, 零线, 盈利亏损
 * @source Positive and Negative Bar Chart
 *
 * 正值向上、负值向下，并用 ReferenceLine 画出零线。
 *
 * 要点：
 * - 数据里有负数时，柱子自动从零线向下画，不需要额外配置；`<ReferenceLine y={0} />` 把零线单独画出来，网格很淡时也能看清正负的分界。
 * - `tick` 传函数可以自定义刻度文字：把收到的 props 原样展开给 `<Text />`（保留位置和对齐方式），只覆盖 `fill` 等样式；刻度值在 `props.payload.value` 里。
 * - 想让零线居中、两侧等高：`<YAxis domain={([min, max]) => { const r = Math.max(Math.abs(min), Math.abs(max)); return [-r, r]; }} />`。
 * - 想按正负给柱子染色（盈利绿、亏损红），用 `shape`：`shape={props => <Rectangle {...props} fill={Number(props.value) >= 0 ? '#82ca9d' : '#ed7485'} />}`。
 * - 同一组柱子既要堆叠又含负值时，默认的 `stackOffset="none"` 不处理负值，正负柱段会重叠；改用 `stackOffset="sign"`（见 `bar-stacked-by-sign`）。
 */
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, Text, Tooltip, XAxis, YAxis, YAxisTickContentProps } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: -3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: -2000, pv: -9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: -1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: -3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

// 负值红色、正值绿色、零加粗
const CustomYAxisTick = (props: YAxisTickContentProps) => {
  const { value } = props.payload;
  const sign = Math.sign(value);
  const fill = sign < 0 ? 'red' : sign > 0 ? 'green' : 'black';

  return (
    <Text {...props} fill={fill} fontWeight={value === 0 ? 'bold' : 'normal'}>
      {value}
    </Text>
  );
};

export default function BarPositiveNegative() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 5, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" tick={CustomYAxisTick} />
      <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <ReferenceLine y={0} stroke="#000" />
      <Bar dataKey="pv" fill="#8884d8" />
      <Bar dataKey="uv" fill="#82ca9d" />
    </BarChart>
  );
}
