/**
 * # 禁用右键菜单
 * @family AreaChart
 * @group 交互与探索
 * @scenarios 右键, contextmenu, 禁止默认菜单
 * @source Prevent right click menu
 *
 * 阻止在图表上右键弹出浏览器菜单。
 *
 * 要点：
 * - 给图表加 `onContextMenu={(_, e) => e.preventDefault()}`：第一个参数是图表状态（这里用不到），第二个是 React 事件，调用 `preventDefault()` 即可。
 *   写法对所有图表（`LineChart`、`BarChart`、`PieChart`…）以及 `<Area />` 这类子元素都通用。
 * - 只阻止图表范围内的右键菜单，页面其他地方不受影响。
 * - `contextmenu` 不在默认的节流事件列表里，所以这里的 `preventDefault()` 是同步生效的；节流的事件（如 `mousemove`）里则来不及。
 * - 想让右键做别的事（弹自定义菜单、标记异常点），就在同一个回调里接上你的逻辑。事件参数的含义见 `area-custom-events`。
 */
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function AreaPreventContextMenu() {
  return (
    <AreaChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 0 }}
      onContextMenu={(_, event) => event.preventDefault()}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" niceTicks="snap125" stroke="#52525b" />
      <YAxis width="auto" niceTicks="snap125" stroke="#52525b" />
      <Tooltip />
      <Area type="monotone" dataKey="uv" stroke="#8884d8" fill="#8884d8" />
    </AreaChart>
  );
}
