/**
 * # 自定义标签的折线图
 * @family LineChart
 * @group 视觉与动画
 * @scenarios 数据标签, 标注, 点旁文字, LabelList
 * @source Customized Label Line Chart
 *
 * 在折线的每个点旁显示自定义文本标签。
 *
 * 要点：
 * - `<Line label={CustomizedLabel} />` 会为每个数据点调用这个组件（参数类型 `LabelProps`），拿到 `x` / `y`、`value`、`payload` 等按需排版。
 * - 坑：3.11.3 的 `Line` 不会给标签传 `stroke`，所以官方写法里的 `fill={stroke}` 不起作用，文字是默认颜色；想跟折线同色就把 `fill` 写成固定色值。
 * - 返回的必须是 SVG 元素（这里是 `<text>`）；`dy={-4}` 让文字上移 4px，`textAnchor="middle"` 让文字在点的正上方居中。
 * - `label` 也可以直接写对象（如 `{ position: 'top', fontSize: 11, fill: '#52525b' }`）或字符串，用 Recharts 自带的定位；需要自己排版或格式化数值时才用函数形式。
 * - `tick={CustomizedAxisTick}` 是另一回事：它自定义的是**坐标轴刻度文字**。这里把 X 轴标签旋转 -35°，并用 `height={60}` 给旋转后的文字留出空间。
 * - 容器较窄时，旋转后的刻度标签仍可能被自动隐藏几个；需要全部显示时加 `interval={0}`。
 */
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
  type BaseTickContentProps,
  type LabelProps,
} from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

/** 每个数据点上方的数值标签。注意 3.11.3 的 Line 不传 stroke，所以 fill={stroke} 实际不生效。 */
const CustomizedLabel = ({ x, y, stroke, value }: LabelProps) => {
  return (
    <text x={x} y={y} dy={-4} fill={stroke} fontSize={10} textAnchor="middle">
      {value}
    </text>
  );
};

/** X 轴刻度：整体旋转 -35°，类目名较长时不容易互相重叠。 */
const CustomizedAxisTick = ({ x, y, payload }: BaseTickContentProps) => {
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={0} dy={16} textAnchor="end" fill="#666" transform="rotate(-35)">
        {payload.value}
      </text>
    </g>
  );
};

export default function LineCustomLabel() {
  return (
    <LineChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 10 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" height={60} tick={CustomizedAxisTick} />
      <YAxis width="auto" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <Line
        type="monotone"
        dataKey="pv"
        stroke="#8884d8"
        label={CustomizedLabel}
        dot={{ fill: '#fff' }}
        activeDot={{ stroke: '#fff' }}
      />
      <Line type="monotone" dataKey="uv" stroke="#82ca9d" dot={{ fill: '#fff' }} activeDot={{ stroke: '#fff' }} />
    </LineChart>
  );
}
