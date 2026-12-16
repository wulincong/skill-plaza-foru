/**
 * # 瀑布图
 * @family BarChart
 * @group 增减·盈亏
 * @scenarios 瀑布图, 累计增减, 利润桥, 收支拆解, 逐步累加
 * @source Waterfall
 *
 * 展示一系列正负值如何累积成总额（用区间柱实现）。
 *
 * 要点：
 * - 核心是把“增减”换算成区间：`computeWaterfallData` 维护累计值，增减项的区间是 `[累计前, 累计后]`；`isTotal: true` 的合计项从 0 画到自身数值，且不改变累计值。
 * - `<Bar dataKey="waterfallRange">` 画的是区间柱（见 `bar-range`）：从元组第一个数画到第二个数，负值自然向下。
 * - 数据形状：原始数据只要 `{ name, value, isTotal? }`，`waterfallRange` 由辅助函数算出，改数据时不需要手算位置。
 * - `shape` 里通过 `props.payload` 读回原始数据行（`isTotal`、`value`）决定颜色：合计蓝、增加绿、减少红。
 * - Tooltip 用自定义内容：`payload[0].payload` 就是原始数据行，这里给正数加 `+` 号、合计项标注 Total。
 * - 上游关闭了柱子动画（`isAnimationActive={false}`），需要时删掉这个 prop 即可。
 */
import { Bar, BarChart, BarShapeProps, CartesianGrid, Rectangle, Tooltip, TooltipContentProps, XAxis, YAxis } from 'recharts';

type RawEntry = { name: string; value: number; isTotal?: boolean };

interface WaterfallDatum {
  name: string;
  value: number;
  waterfallRange: [number, number];
  isTotal: boolean;
}

/**
 * Waterfall charts show how sequential positive or negative values contribute
 * to a running total. Each bar starts where the previous one ended, and
 * optional "total" bars always start from zero.
 *
 * Since Recharts `<Bar>` supports range values (`[low, high]` arrays),
 * this helper transforms raw data into range values that produce correct
 * waterfall bar positions.
 */
function computeWaterfallData(raw: ReadonlyArray<RawEntry>): WaterfallDatum[] {
  let runningTotal = 0;

  return raw.map(entry => {
    const { value, isTotal = false } = entry;
    let barBottom: number, barTop: number;

    if (isTotal) {
      barBottom = Math.min(0, value);
      barTop = Math.max(0, value);
    } else if (value >= 0) {
      barBottom = runningTotal;
      barTop = runningTotal + value;
    } else {
      barBottom = runningTotal + value;
      barTop = runningTotal;
    }

    if (!isTotal) {
      runningTotal += value;
    }

    return {
      name: entry.name,
      value,
      waterfallRange: [barBottom, barTop],
      isTotal,
    };
  });
}

const rawData: ReadonlyArray<RawEntry> = [
  { name: 'Revenue', value: 420 },
  { name: 'Services', value: 210 },
  { name: 'Fixed costs', value: -170 },
  { name: 'Variable costs', value: -120 },
  { name: 'Taxes', value: -60 },
  { name: 'Profit', value: 280, isTotal: true },
];

const waterfallData = computeWaterfallData(rawData);

function getBarColor(entry: WaterfallDatum): string {
  if (entry.isTotal) return '#1565C0';
  return entry.value >= 0 ? '#4CAF50' : '#F44336';
}

const WaterfallBar = (props: BarShapeProps) => {
  // 数据行通过 props.payload 传入；Recharts 把它声明为 any，这里标明真实类型
  const color = getBarColor(props.payload as WaterfallDatum);
  return <Rectangle {...props} fill={color} />;
};

const WaterfallTooltip = ({ active, payload }: TooltipContentProps) => {
  if (active && payload && payload.length) {
    const firstPayload = payload[0];
    if (firstPayload == null) {
      return null;
    }
    const entry: WaterfallDatum = firstPayload.payload;
    return (
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #cccccc', padding: '0.5em 1em' }}>
        <p style={{ margin: 0, fontWeight: 'bold' }}>{entry.name}</p>
        <p style={{ margin: 0 }}>{`Value: ${entry.value >= 0 ? '+' : ''}${entry.value}`}</p>
        {entry.isTotal && <p style={{ margin: 0, fontStyle: 'italic' }}>Total</p>}
      </div>
    );
  }
  return null;
};

export default function BarWaterfall() {
  return (
    <BarChart
      responsive
      data={waterfallData}
      margin={{ top: 20, right: 30, bottom: 5, left: 20 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" vertical={false} />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis stroke="#52525b" />
      <Tooltip content={WaterfallTooltip} />
      <Bar dataKey="waterfallRange" shape={WaterfallBar} isAnimationActive={false} />
    </BarChart>
  );
}
