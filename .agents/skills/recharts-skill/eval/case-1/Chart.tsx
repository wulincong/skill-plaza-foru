/**
 * 月度成交额 vs 月度目标——一眼看出哪几个月没达标
 *
 * 配方：`line-reference-lines`（带参考线的折线图）。
 * 意图是“目标是否达成”，按 SKILL.md「意图 → 图表家族」里“目标、达标、阈值”一行选中；
 * 数据是有序轴（月份）+ 一个数值，1–12 月共 12 个点。
 *
 * 在配方之上叠加了两处增强，都是为了让“没达标”更醒目：
 * - `line-custom-dot`：低于目标的点画成放大的红色实心点（位置本身已在线下方，颜色只是冗余编码）。
 * - `tooltip-custom-content`：提示框里直接写出是否达标以及与目标的差额。
 *
 * 组件撑满父容器，父元素需要有明确尺寸（示例区域 600×360）。
 */
import type { CSSProperties } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
  type ActiveDotProps,
  type DefaultLegendContentProps,
  type DotItemDotProps,
  type TooltipContentProps,
} from 'recharts';

type Row = { month: string; gmv: number };

/** 月度成交额目标（万元）。目标值不在数据里，直接写成常量。 */
const TARGET = 80;

/** 今年 1–12 月成交额（万元） */
const data: Row[] = [
  { month: '1月', gmv: 65 },
  { month: '2月', gmv: 72 },
  { month: '3月', gmv: 91 },
  { month: '4月', gmv: 60 },
  { month: '5月', gmv: 88 },
  { month: '6月', gmv: 95 },
  { month: '7月', gmv: 70 },
  { month: '8月', gmv: 83 },
  { month: '9月', gmv: 110 },
  { month: '10月', gmv: 76 },
  { month: '11月', gmv: 102 },
  { month: '12月', gmv: 125 },
];

/** 配方用的是官方调色板，接入项目时换成主题色即可。 */
const COLOR = {
  line: '#8884d8',
  target: '#ff7300',
  miss: '#dc2626',
  axis: '#52525b',
  grid: '#e7e5e4',
  cursor: '#a8a29e',
  text: '#18181b',
  white: '#fff',
};

const isMiss = (value: unknown) => typeof value === 'number' && value < TARGET;

/** 低于目标的月份：放大的红色实心点；达标的月份：主题色空心点。 */
function TargetDot({ cx, cy, value }: DotItemDotProps) {
  if (cx == null || cy == null) {
    return <g />;
  }
  const miss = isMiss(value);
  return (
    <circle
      cx={cx}
      cy={cy}
      r={miss ? 5 : 3.5}
      fill={miss ? COLOR.miss : COLOR.white}
      stroke={miss ? COLOR.miss : COLOR.line}
      strokeWidth={2}
    />
  );
}

/** 悬停时放大的点沿用同一套颜色，避免红色的未达标点被盖成主题色。 */
function TargetActiveDot({ cx, cy, value }: ActiveDotProps) {
  if (cx == null || cy == null) {
    return <g />;
  }
  const miss = isMiss(value);
  return (
    <circle
      cx={cx}
      cy={cy}
      r={miss ? 7 : 6}
      fill={miss ? COLOR.miss : COLOR.line}
      stroke={COLOR.white}
      strokeWidth={2}
    />
  );
}

const tooltipTitleStyle: CSSProperties = { margin: 0, color: COLOR.text };
const tooltipDescStyle: CSSProperties = { margin: '4px 0 0' };

/** 提示框：当月成交额 + 是否达标 + 与目标的差额。 */
function StatusTooltip({ active, payload }: TooltipContentProps) {
  const row: Row | undefined = payload?.[0]?.payload;
  if (!active || !row) {
    return null;
  }
  const gap = TARGET - row.gmv;
  const miss = gap > 0;
  return (
    <div>
      <p style={tooltipTitleStyle}>
        {row.month}成交额：{row.gmv} 万
      </p>
      <p style={{ ...tooltipDescStyle, color: miss ? COLOR.miss : COLOR.axis }}>
        {miss ? `未达标，距目标还差 ${gap} 万` : `已达标，超出目标 ${-gap} 万`}
      </p>
    </div>
  );
}

const legendListStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: '4px 16px',
  margin: 0,
  padding: 0,
  listStyle: 'none',
  fontSize: 12,
  color: COLOR.text,
};
const legendItemStyle: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6 };
const lineSwatchStyle: CSSProperties = { display: 'inline-block', width: 18, borderTop: `3px solid ${COLOR.line}` };
const targetSwatchStyle: CSSProperties = { display: 'inline-block', width: 18, borderTop: `2px dashed ${COLOR.target}` };
const missSwatchStyle: CSSProperties = { display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: COLOR.miss };

/** 图例说明系列、目标线和红点的含义，“未达标”不只靠颜色传达。 */
function ChartLegend({ payload }: DefaultLegendContentProps) {
  const series = payload?.[0];
  return (
    <ul style={legendListStyle}>
      <li style={legendItemStyle}>
        <span style={{ ...lineSwatchStyle, borderTopColor: series?.color ?? COLOR.line }} />
        {series?.value}
      </li>
      <li style={legendItemStyle}>
        <span style={targetSwatchStyle} />
        月度目标 {TARGET} 万
      </li>
      <li style={legendItemStyle}>
        <span style={missSwatchStyle} />
        未达标
      </li>
    </ul>
  );
}

export default function Chart() {
  return (
    <LineChart<Row>
      responsive
      data={data}
      margin={{ top: 16, right: 8, left: 0, bottom: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke={COLOR.grid} />
      <XAxis dataKey="month" stroke={COLOR.axis} />
      <YAxis width="auto" stroke={COLOR.axis} />
      <Tooltip
        cursor={{ stroke: COLOR.cursor }}
        content={StatusTooltip}
        contentStyle={{ backgroundColor: COLOR.white, borderColor: '#d6d3d1' }}
      />
      <Legend content={ChartLegend} position="bottom" />
      <ReferenceLine
        y={TARGET}
        stroke={COLOR.target}
        strokeDasharray="6 4"
        ifOverflow="extendDomain"
        // 标签放在线的右端下方：右端 11–12 月远高于目标线，线下方没有曲线；
        // 右端上方的位置会被 10→11 月的上穿段压到。
        label={{ value: `目标 ${TARGET} 万`, position: 'insideTopRight', fill: COLOR.target, fontSize: 12 }}
      />
      <Line
        type="monotone"
        dataKey="gmv"
        name="成交额（万元）"
        stroke={COLOR.line}
        strokeWidth={2}
        dot={TargetDot}
        activeDot={TargetActiveDot}
      />
    </LineChart>
  );
}
