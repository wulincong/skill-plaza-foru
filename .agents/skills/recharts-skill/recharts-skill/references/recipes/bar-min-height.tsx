/**
 * # 最小柱高
 * @family BarChart
 * @group 类别比较与排名
 * @scenarios 极小值, 接近 0, 最小高度, minPointSize
 * @source Bar Chart With Min Height
 *
 * 数值很小的柱子也保持可见的最小高度。
 *
 * 要点：
 * - `minPointSize` 是柱子的最小像素高度（横向柱状图里是最小宽度），默认 0，所以接近 0 的值会细到看不见；也可以传函数按值判断，如 `minPointSize={value => (value === 0 ? 3 : 0)}`。
 * - 它只是把柱子“撑”到最小尺寸，Tooltip 和坐标轴仍显示真实数值。
 * - 堆叠柱里被撑高的那一层会把上方的层整体顶开，不会重叠，但整根柱子会略高于真实总和。
 * - 柱顶的圆形标签是 `<LabelList content={...} />` 的自定义渲染：拿到柱子的 `x` / `y` / `width` 和 `value`，返回一段 SVG；这里把类目名（`Page A` 的 `A`）画在柱子上方，`margin.top` 要给它留出空间。
 */
import { Bar, BarChart, CartesianGrid, LabelList, LabelProps, Legend, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 8, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 18, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

// 在柱子上方画一个圆形标签，文字取类目名的第二个单词（Page A -> A）
const renderCustomizedLabel = (props: LabelProps) => {
  const { x, y, width, value } = props;

  if (x == null || y == null || width == null) {
    return null;
  }
  const radius = 10;

  return (
    <g>
      <circle cx={Number(x) + Number(width) / 2} cy={Number(y) - radius} r={radius} fill="#8884d8" />
      <text
        x={Number(x) + Number(width) / 2}
        y={Number(y) - radius}
        fill="#fff"
        textAnchor="middle"
        dominantBaseline="middle"
      >
        {String(value).split(' ')[1]}
      </text>
    </g>
  );
};

export default function BarMinHeight() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 25, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Bar dataKey="pv" fill="#8884d8" minPointSize={5}>
        <LabelList dataKey="name" content={renderCustomizedLabel} />
      </Bar>
      <Bar dataKey="uv" fill="#82ca9d" minPointSize={10} />
    </BarChart>
  );
}
