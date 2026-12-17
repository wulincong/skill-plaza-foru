/**
 * # 百分比堆叠面积图
 * @family AreaChart
 * @group 构成与占比
 * @scenarios 百分比堆叠, 占比变化, 100% 堆叠, 归一化
 * @source Percent Area Chart
 *
 * 各系列归一化为百分比堆叠，看占比随时间的变化。
 *
 * 要点：
 * - `<AreaChart stackOffset="expand" />` 加上各 `<Area stackId="1" />`：每个类目上的各系列被归一化成总和的 1，所以最外层的顶边永远贴着 100%。
 * - 此时数值轴上的值是 0–1 的小数，要用 `tickFormatter={toPercent}` 显示成百分比。
 * - `stackOffset="expand"` 只改变绘图用的堆叠值，Tooltip 拿到的 `payload[].value` 仍是原始数据，
 *   所以自定义 Tooltip 里要自己用 `value / total` 算百分比（见 `getPercent`）。
 * - `<Tooltip content={...} />` 可以传一个函数（这里）或一个 React 元素。函数能拿到 `label`（类目）、`payload`（各系列的条目）等当前悬停的数据，
 *   返回的是 HTML 元素，不是 SVG。
 * - Tooltip 的 `value` 类型是 `number | string | ReadonlyArray<number | string>`：普通面积是数字，区间面积是 `[下界, 上界]`，
 *   所以 `toNumber` 里对数组取的是上界。
 */
import { Area, AreaChart, CartesianGrid, Tooltip, TooltipContentProps, TooltipValueType, XAxis, YAxis } from 'recharts';

const data = [
  { month: '2015.01', a: 4000, b: 2400, c: 2400 },
  { month: '2015.02', a: 3000, b: 1398, c: 2210 },
  { month: '2015.03', a: 2000, b: 9800, c: 2290 },
  { month: '2015.04', a: 2780, b: 3908, c: 2000 },
  { month: '2015.05', a: 1890, b: 4800, c: 2181 },
  { month: '2015.06', a: 2390, b: 3800, c: 2500 },
  { month: '2015.07', a: 3490, b: 4300, c: 2100 },
];

const toPercent = (decimal: number): string => `${(decimal * 100).toFixed(0)}%`;

/** Tooltip 的 value 可能是数字、字符串或 `[下界, 上界]` 数组；统一转成数字。 */
const toNumber = (value: TooltipValueType | undefined): number => {
  const raw = Array.isArray(value) ? value[1] : value;
  const parsed = parseFloat(String(raw));
  return Number.isNaN(parsed) ? 0 : parsed;
};

const getPercent = (value: TooltipValueType | undefined, total: number): string => {
  const ratio = total > 0 ? toNumber(value) / total : 0;
  return toPercent(ratio);
};

const renderTooltipContent = (o: TooltipContentProps) => {
  const { payload, label } = o;
  const total = payload.reduce((result, entry) => result + Number(entry.value), 0);

  return (
    <div
      style={{
        backgroundColor: 'white',
        border: '1px solid #ccc',
        padding: 10,
        borderRadius: 10,
        boxShadow: '0 0 10px rgba(0,0,0,0.2)',
      }}
    >
      <h3 style={{ margin: 0 }}>{`${label} (Total: ${total})`}</h3>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {payload.map((entry, index) => (
          <li key={`item-${index}`} style={{ color: entry.color }}>
            {`${entry.name}: ${entry.value}(${getPercent(entry.value, total)})`}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default function AreaPercent() {
  return (
    <AreaChart
      responsive
      data={data}
      stackOffset="expand"
      margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="month" stroke="#52525b" />
      <YAxis tickFormatter={toPercent} width="auto" stroke="#52525b" />
      <Tooltip content={renderTooltipContent} />
      <Area type="monotone" dataKey="a" stackId="1" stroke="#8884d8" fill="#8884d8" />
      <Area type="monotone" dataKey="b" stackId="1" stroke="#82ca9d" fill="#82ca9d" />
      <Area type="monotone" dataKey="c" stackId="1" stroke="#ffc658" fill="#ffc658" />
    </AreaChart>
  );
}
