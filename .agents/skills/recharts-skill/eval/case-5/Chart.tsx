/**
 * 利润桥（瀑布图）：从营业收入出发，逐项扣减成本费用、加上其他收益，
 * 看累计值怎么一步一步落到净利润。金额单位：万元。
 * 基于配方 `bar-waterfall`，用区间柱实现。
 */
import {
  Bar,
  BarChart,
  BarShapeProps,
  CartesianGrid,
  Rectangle,
  Tooltip,
  TooltipContentProps,
  XAxis,
  YAxis,
  type BaseTickContentProps,
} from 'recharts';

type RawEntry = { name: string; value: number; isTotal?: boolean };

interface WaterfallDatum {
  name: string;
  value: number;
  /** 区间柱的 [下沿, 上沿] */
  waterfallRange: [number, number];
  /** 合计项：从 0 画到自身数值，不改变累计值 */
  isTotal: boolean;
  /** 起点项：第一根柱子，从 0 画起，是后面各项累计的基数 */
  isStart: boolean;
}

/**
 * 把“增减”换算成区间：
 * - 增减项的区间是 [累计前, 累计后]，负值自然向下；
 * - `isTotal` 的合计项从 0 画到自身数值，且不改变累计值。
 */
function computeWaterfallData(raw: ReadonlyArray<RawEntry>): WaterfallDatum[] {
  let runningTotal = 0;

  return raw.map((entry, index) => {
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
      isStart: !isTotal && index === 0,
    };
  });
}

/**
 * 财务给的数（万元）：正数是收益，负数是成本费用，净利润是合计项。
 * 营业收入是累计的起点，不能标 `isTotal`——合计项不进入累计值，
 * 标了之后面每一根柱子都会错位。
 */
const rawData: ReadonlyArray<RawEntry> = [
  { name: '营业收入', value: 520 },
  { name: '营业成本', value: -210 },
  { name: '销售费用', value: -80 },
  { name: '管理费用', value: -45 },
  { name: '研发费用', value: -60 },
  { name: '其他收益', value: 12 },
  { name: '净利润', value: 137, isTotal: true },
];

const waterfallData = computeWaterfallData(rawData);

const TOTAL_COLOR = '#1565C0'; // 起点、合计
const INCREASE_COLOR = '#4CAF50'; // 增加
const DECREASE_COLOR = '#F44336'; // 减少

function getBarColor(entry: WaterfallDatum): string {
  if (entry.isTotal || entry.isStart) return TOTAL_COLOR;
  return entry.value >= 0 ? INCREASE_COLOR : DECREASE_COLOR;
}

const WaterfallBar = (props: BarShapeProps) => {
  // 数据行通过 props.payload 传入；Recharts 把它声明为 any，这里标明真实类型
  const color = getBarColor(props.payload as WaterfallDatum);
  return <Rectangle {...props} fill={color} />;
};

/**
 * X 轴科目名：超过 3 个字的折成两行，7 个科目在较窄的容器里也能全部显示。
 * `className` 要透传：Recharts 靠这个类名测量刻度文字，配合 `height="auto"` 给两行文字留出高度。
 */
const CategoryTick = ({ x, y, payload, fill, className }: BaseTickContentProps) => {
  const label = String(payload.value);
  const half = Math.ceil(label.length / 2);
  const lines = label.length > 3 ? [label.slice(0, half), label.slice(half)] : [label];
  return (
    <text x={x} y={y} className={className} fill={fill} fontSize={12} textAnchor="middle">
      {lines.map((line, index) => (
        <tspan key={index} x={x} dy={index === 0 ? '0.71em' : '1.2em'}>
          {line}
        </tspan>
      ))}
    </text>
  );
};

/** 增减项带符号（+12 / -210）；起点和合计是余额，不带符号。 */
const formatAmount = (entry: WaterfallDatum) =>
  `${entry.isTotal || entry.isStart || entry.value < 0 ? '' : '+'}${entry.value} 万元`;

const WaterfallTooltip = ({ active, payload }: TooltipContentProps) => {
  if (active && payload && payload.length) {
    const firstPayload = payload[0];
    if (firstPayload == null) {
      return null;
    }
    // payload[0].payload 就是原始数据行
    const entry: WaterfallDatum = firstPayload.payload;
    const role = entry.isTotal ? '合计' : entry.isStart ? '起点' : null;
    return (
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #cccccc', padding: '0.5em 1em' }}>
        <p style={{ margin: 0, fontWeight: 'bold' }}>{entry.name}</p>
        <p style={{ margin: 0 }}>{`金额：${formatAmount(entry)}`}</p>
        {role && <p style={{ margin: 0, fontStyle: 'italic' }}>{role}</p>}
      </div>
    );
  }
  return null;
};

export default function Chart() {
  return (
    <BarChart
      responsive
      data={waterfallData}
      margin={{ top: 20, right: 30, bottom: 5, left: 20 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" vertical={false} />
      <XAxis dataKey="name" stroke="#52525b" interval={0} height="auto" tick={CategoryTick} />
      <YAxis stroke="#52525b" />
      <Tooltip content={WaterfallTooltip} />
      <Bar dataKey="waterfallRange" shape={WaterfallBar} isAnimationActive={false} />
    </BarChart>
  );
}
