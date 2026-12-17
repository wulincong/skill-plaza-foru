/**
 * # 响应式组合图（ResponsiveContainer）
 * @family ComposedChart
 * @group 布局与尺寸
 * @scenarios 响应式, 自适应宽度, 容器自适应, ResponsiveContainer
 * @source Composed Responsive Container
 *
 * 用 `ResponsiveContainer` 包裹组合图：自适应的是容器，与图表类型无关。
 *
 * 要点：
 * - 新项目改用图表的 `responsive` prop（见 `line-simple`），不再需要外包容器。
 * - `<ResponsiveContainer>` 不写 `width` / `height` 时默认都是 `100%`，所以父元素必须有明确尺寸：这里用 `height: 300` 的 `div`，否则高度量出来是 0、图表不渲染。
 * - 里面 `<ComposedChart width={500} height={400}>` 的宽高只是兜底值，运行时会被容器量到的尺寸覆盖，可以不写；用了容器也不需要再给图表加 `responsive`。
 * - 组合图里每个系列的绘制顺序等于书写顺序：`<Area>` 写在 `<Bar>` 前面，面积才不会盖住柱子。
 * - `<XAxis scale="band" />` 让类目轴按等宽分段排布、柱子居中落在每一段里（有柱子时本来就是这个默认值）。
 */
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const data = [
  { name: 'Page A', uv: 590, pv: 800, amt: 1400 },
  { name: 'Page B', uv: 868, pv: 967, amt: 1506 },
  { name: 'Page C', uv: 1397, pv: 1098, amt: 989 },
  { name: 'Page D', uv: 1480, pv: 1200, amt: 1228 },
  { name: 'Page E', uv: 1520, pv: 1108, amt: 1100 },
  { name: 'Page F', uv: 1400, pv: 680, amt: 1700 },
];

export default function ResponsiveComposed() {
  return (
    <div style={{ width: '100%', height: 300 }}>
      <ResponsiveContainer>
        <ComposedChart
          width={500}
          height={400}
          data={data}
          margin={{
            top: 20,
            right: 20,
            bottom: 20,
            left: 20,
          }}
        >
          <CartesianGrid stroke="#f5f5f5" />
          <XAxis dataKey="name" scale="band" />
          <YAxis />
          <Tooltip />
          <Legend />
          <Area type="monotone" dataKey="amt" fill="#8884d8" stroke="#8884d8" />
          <Bar dataKey="pv" barSize={20} fill="#413ea0" />
          <Line type="monotone" dataKey="uv" stroke="#ff7300" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
