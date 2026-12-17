/**
 * # 区间带图
 * @family ComposedChart
 * @group 范围·区间
 * @scenarios 正常范围带, 区间带, 置信带, band, 落在范围内
 * @source Banded Chart
 *
 * 在折线后面铺一条区间带，看实际值是否落在范围内。
 *
 * 要点：
 * - 区间带是一个 `<Area />`，它的数据值是 `[low, high]` 元组，面积就画在 low 和 high 之间；实际值是另一条 `<Line />`，两者是独立的字段。
 * - 数据行可以缺字段（Page D 没有 `a`），`connectNulls` 让区间带跨过这个缺口继续连；Page A 的 `a: [0, 0]` 是宽度为 0 的带。
 * - 区间带默认会出现在 Tooltip 和图例里，通常不希望它出现：给 `<Tooltip content={...} />` 和 `<Legend content={...} />` 传函数，把 `dataKey === 'a'` 的项过滤掉，其余 props 原样交给 `<DefaultTooltipContent />` 和 `<DefaultLegendContent />`。
 * - 面积去掉描边、圆点和悬停点（`stroke="none" dot={false} activeDot={false}`）才像背景带；折线 `type="natural"` 是自然样条，比 `monotone` 更平滑但可能过冲。
 * - 要标出落在范围外的点，先把越界的点算出来放进一个新字段，再用 `<Scatter dataKey="outlier" fill="#ed7485" />` 叠加。
 */
import {
  Area,
  CartesianGrid,
  ComposedChart,
  DefaultLegendContent,
  DefaultLegendContentProps,
  DefaultTooltipContent,
  Legend,
  Line,
  Tooltip,
  TooltipContentProps,
  XAxis,
  YAxis,
} from 'recharts';

type DataPoint = { name: string; a?: [number, number]; b?: number };

// a 是正常范围 [low, high]，b 是实际值
const data: DataPoint[] = [
  { name: 'Page A', a: [0, 0], b: 0 },
  { name: 'Page B', a: [50, 300], b: 106 },
  { name: 'Page C', a: [150, 423], b: 229 },
  { name: 'Page D', b: 312 },
  { name: 'Page E', a: [367, 678], b: 451 },
  { name: 'Page F', a: [305, 821], b: 623 },
];

// 区间带不进 Tooltip：把 dataKey 为 a 的项过滤掉，其余 props 原样交给默认内容
const renderTooltipWithoutRange = ({ payload, content, ...rest }: TooltipContentProps) => {
  const newPayload = payload.filter(x => x.dataKey !== 'a');
  return <DefaultTooltipContent payload={newPayload} {...rest} />;
};

// 区间带不进图例
const renderLegendWithoutRange = ({ payload, ...rest }: DefaultLegendContentProps) => {
  const newPayload = payload?.filter(x => x.dataKey !== 'a');
  return <DefaultLegendContent payload={newPayload} {...rest} />;
};

export default function ComposedBanded() {
  return (
    <ComposedChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Legend content={renderLegendWithoutRange} />
      <Tooltip content={renderTooltipWithoutRange} />
      <Line type="natural" dataKey="b" stroke="#ff00ff" connectNulls />
      <Area
        type="monotone"
        dataKey="a"
        stroke="none"
        fill="#cccccc"
        connectNulls
        dot={false}
        activeDot={false}
      />
    </ComposedChart>
  );
}
