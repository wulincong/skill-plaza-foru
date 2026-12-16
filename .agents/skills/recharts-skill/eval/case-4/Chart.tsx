/**
 * DAU 与人均使用时长 · 双 Y 轴折线图
 *
 * 选型：两个指标的量级相差悬殊（几十万 vs 个位数），共用一根 Y 轴时时长会被压成贴底的直线，
 * 所以按配方 `line-biaxial` 给两个指标各配一根 Y 轴，并把轴染成对应折线的颜色，提示“哪条线读哪根轴”。
 *
 * 解读提醒：两根轴各自独立推算量程，两条线的交叉点和视觉上的“同涨同跌”都没有数值含义。
 */
import type { ReactNode } from 'react';
import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';

type Row = {
  /** 日期，MM-DD */
  date: string;
  weekday: string;
  /** 日活跃用户数（人） */
  dau: number;
  /** 人均使用时长（分钟） */
  avgDuration: number;
};

/** Mock 数据：最近 7 天。DAU 几十万量级，人均时长个位数分钟。 */
const data: Row[] = [
  { date: '11-24', weekday: '周二', dau: 412300, avgDuration: 6.8 },
  { date: '11-25', weekday: '周三', dau: 418600, avgDuration: 7.1 },
  { date: '11-26', weekday: '周四', dau: 395400, avgDuration: 7.6 },
  { date: '11-27', weekday: '周五', dau: 431500, avgDuration: 7.3 },
  { date: '11-28', weekday: '周六', dau: 456700, avgDuration: 8.2 },
  { date: '11-29', weekday: '周日', dau: 442100, avgDuration: 8.6 },
  { date: '11-30', weekday: '周一', dau: 398400, avgDuration: 7.0 },
];

const DAU_AXIS = 'dau';
const DURATION_AXIS = 'duration';

// 项目主题色（src/styles.css 的 --accent / --supplement / --muted / --border）
const DAU_COLOR = '#4f46c8';
const DURATION_COLOR = '#b4530a';
const TEXT_COLOR = '#6b6b7b';
const GRID_COLOR = '#e6e6ee';

const numberFormat = new Intl.NumberFormat('zh-CN');

/** Tooltip 里的数值：412300 → 412,300，小数原样显示。 */
const formatValue = (value: unknown) => (typeof value === 'number' ? numberFormat.format(value) : String(value));

/** 左轴刻度：100000 → 10万，避免一长串数字挤占绘图区宽度。 */
const formatDauTick = (value: number) => (value === 0 ? '0' : `${value / 10000}万`);

/** Tooltip 标题补上星期，方便对照周末效应。 */
const formatLabel = (label: ReactNode) => {
  const row = data.find(d => d.date === label);
  return row ? `${row.date} ${row.weekday}` : label;
};

export default function Chart() {
  return (
    <LineChart<Row>
      responsive
      data={data}
      margin={{ top: 16, right: 8, bottom: 8, left: 8 }}
      style={{ width: '100%', height: '100%' }}
    >
      {/* 横向网格线取自左轴的刻度，所以必须标上 yAxisId（默认按 0 号轴找，双轴图里并不存在） */}
      <CartesianGrid strokeDasharray="3 3" stroke={GRID_COLOR} yAxisId={DAU_AXIS} />
      <XAxis dataKey="date" padding={{ left: 20, right: 20 }} stroke={TEXT_COLOR} />
      {/* 两根轴都从 0 起；tickCount=6 让步长落在整数档（10万 / 2 分钟），量程不会为了凑整被撑得过高 */}
      <YAxis
        yAxisId={DAU_AXIS}
        width="auto"
        stroke={DAU_COLOR}
        tickFormatter={formatDauTick}
        niceTicks="snap125"
        tickCount={6}
      />
      <YAxis
        yAxisId={DURATION_AXIS}
        orientation="right"
        width="auto"
        stroke={DURATION_COLOR}
        niceTicks="snap125"
        tickCount={6}
      />
      <Tooltip
        cursor={{ stroke: '#a8a29e' }}
        formatter={formatValue}
        labelFormatter={formatLabel}
        contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }}
      />
      <Legend />
      <Line
        yAxisId={DAU_AXIS}
        type="monotone"
        dataKey="dau"
        name="DAU（人）"
        stroke={DAU_COLOR}
        dot={{ fill: '#fff' }}
        activeDot={{ r: 8, stroke: '#fff' }}
      />
      <Line
        yAxisId={DURATION_AXIS}
        type="monotone"
        dataKey="avgDuration"
        name="人均使用时长（分钟）"
        stroke={DURATION_COLOR}
        dot={{ fill: '#fff' }}
        activeDot={{ stroke: '#fff' }}
      />
    </LineChart>
  );
}
