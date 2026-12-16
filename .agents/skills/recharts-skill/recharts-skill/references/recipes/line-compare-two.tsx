/**
 * # 两线对比图（悬停显示差值）
 * @family LineChart
 * @group 目标·阈值·进度
 * @scenarios 对比基准, 跑赢/跑输, 差值, 对标, 基准线
 * @source Compare Two Lines
 *
 * 悬停时用竖线段标出两条曲线之间的差距，例如组合收益 vs 基准。
 *
 * 要点：
 * - 三条线的 `dataKey` 都是函数（如 `(point: DataPoint) => point.close`）；函数返回 `undefined` 的点会被跳过，折线在那里断开。
 * - “只画到光标处”靠 `<defs>` 里的 `<linearGradient>`：两个 `<stop>` 落在同一个 `${百分比}%`，前一段不透明度 1、后一段 0.3，折线写 `stroke="url(#id)"` 引用。
 * - 百分比由图表 `onMouseMove` / `onMouseLeave` 读到的 `activeIndex` 算出；两条辅助线平时用 `opacity={0}` 隐藏，保持挂载，悬停时不会重放动画。
 * - 差距用 `<ReferenceLine segment={[…]} />` 画：`segment` 接两个数据坐标点（同一个 x、两个 y），可以画任意方向的线段。
 * - X 轴整条隐藏但必须保留，否则 Y 轴最下面的刻度不显示；Y 轴用 `tickCount={3}` + `tickFormatter` 只留三个刻度，金额取 3 位有效数字。
 * - 数据已精简：官方 99 个交易日，这里每 3 天取 1 天并保留最后一天（它缺 `reinvestClose`，用来演示缺失值的处理）。
 */
import { useMemo, useState } from 'react';
import {
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
  type MouseHandlerDataParam,
  type TooltipContentProps,
} from 'recharts';

const formatUsdCompressed = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumSignificantDigits: 3,
  })
    .format(n)
    .toUpperCase();

interface DataPoint {
  date: number;
  close: number;
  maxClose?: number;
  reinvestClose?: number;
  netDeposits?: number;
}

const getDataKeyClose = (point: DataPoint) => point.close;
const getDataKeyNetDeposits = (point: DataPoint) => point.netDeposits;
const getDataKeyReinvestClose = (point: DataPoint) => point.reinvestClose;

const formatDate = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10);

/** 只显示当前悬停点的日期。 */
const CustomTooltip = ({ active, payload }: TooltipContentProps) => {
  const point: DataPoint | undefined = payload?.[0]?.payload;
  if (!active || !point?.date) {
    return null;
  }
  return (
    <span style={{ display: 'flex', transform: 'translateX(-50%)', userSelect: 'none', color: '#52525b' }}>
      {formatDate(point.date)}
    </span>
  );
};

// date 是 UTC 零点的时间戳。close 是组合净值，reinvestClose 是对比基准，netDeposits 是累计净投入（阶梯线）；
// 最后一天故意缺 reinvestClose，用来演示缺失值的处理。
const data: DataPoint[] = [
  { date: 1754265600000, close: 200250.29, maxClose: 200329.4, reinvestClose: 200250.29, netDeposits: 200000 },
  { date: 1754524800000, close: 200841.07, maxClose: 200841.07, reinvestClose: 200841.07, netDeposits: 200000 },
  { date: 1754784000000, close: 202280.18, maxClose: 202819.12, reinvestClose: 202819.12, netDeposits: 200000 },
  { date: 1755043200000, close: 204683.86, maxClose: 205229.85, reinvestClose: 205229.85, netDeposits: 200000 },
  { date: 1755302400000, close: 203875.57, maxClose: 204419.99, reinvestClose: 204419.99, netDeposits: 200000 },
  { date: 1755561600000, close: 202693.85, maxClose: 203235.19, reinvestClose: 203235.19, netDeposits: 200000 },
  { date: 1755820800000, close: 204676.43, maxClose: 205222.82, reinvestClose: 205222.82, netDeposits: 200000 },
  { date: 1756080000000, close: 203829.67, maxClose: 204373.8, reinvestClose: 204373.8, netDeposits: 200000 },
  { date: 1756339200000, close: 205982.93, maxClose: 206531.64, reinvestClose: 206531.64, netDeposits: 200000 },
  { date: 1756598400000, close: 204771.31, maxClose: 205316.91, reinvestClose: 205316.91, netDeposits: 200000 },
  { date: 1756857600000, close: 204313.33, maxClose: 204857.62, reinvestClose: 204857.62, netDeposits: 200000 },
  { date: 1757116800000, close: 205694.24, maxClose: 206241.89, reinvestClose: 206241.89, netDeposits: 200000 },
  { date: 1757376000000, close: 206361.6, maxClose: 206911.9, reinvestClose: 206911.9, netDeposits: 200000 },
  { date: 1757635200000, close: 208367.31, maxClose: 209021.15, reinvestClose: 208923.34, netDeposits: 200000 },
  { date: 1757894400000, close: 209371.74, maxClose: 210020.92, reinvestClose: 209930.43, netDeposits: 200000 },
  { date: 1758153600000, close: 210068.2, maxClose: 210627.05, reinvestClose: 210627.05, netDeposits: 200000 },
  { date: 1758412800000, close: 210859.46, maxClose: 211513.1, reinvestClose: 211420.65, netDeposits: 200000 },
  { date: 1758672000000, close: 288803, maxClose: 289996.04, reinvestClose: 289996.04, netDeposits: 280000 },
  { date: 1758931200000, close: 289100.27, maxClose: 290294.63, reinvestClose: 290294.63, netDeposits: 280000 },
  { date: 1759190400000, close: 290927.67, maxClose: 292128.23, reinvestClose: 292128.23, netDeposits: 280000 },
  { date: 1759449600000, close: 291896.55, maxClose: 293103.65, reinvestClose: 293103.65, netDeposits: 280000 },
  { date: 1759708800000, close: 293116.54, maxClose: 294328.14, reinvestClose: 294328.14, netDeposits: 280000 },
  { date: 1759968000000, close: 293065.79, maxClose: 294275.59, reinvestClose: 294275.59, netDeposits: 280000 },
  { date: 1760227200000, close: 284915.97, maxClose: 286093.24, reinvestClose: 286093.24, netDeposits: 280000 },
  { date: 1760486400000, close: 290518.58, maxClose: 291718.22, reinvestClose: 291718.22, netDeposits: 280000 },
  { date: 1760745600000, close: 289565.88, maxClose: 290968.17, reinvestClose: 290968.17, netDeposits: 280000 },
  { date: 1761004800000, close: 292596.13, maxClose: 294278.67, reinvestClose: 294278.67, netDeposits: 280000 },
  { date: 1761264000000, close: 295334.08, maxClose: 297264.83, reinvestClose: 297264.83, netDeposits: 280000 },
  { date: 1761523200000, close: 298898.52, maxClose: 301027.2, reinvestClose: 301027.2, netDeposits: 280000 },
  { date: 1761782400000, close: 296838.93, maxClose: 299172.16, reinvestClose: 299172.16, netDeposits: 280000 },
  { date: 1762041600000, close: 297436.89, maxClose: 299778.51, reinvestClose: 299778.51, netDeposits: 280000 },
  { date: 1762300800000, close: 295344.54, maxClose: 298175.79, reinvestClose: 298175.79, netDeposits: 280000 },
  { date: 1762560000000, close: 293164.77, maxClose: 296001.38, reinvestClose: 296001.38, netDeposits: 280000 },
  { date: 1762992000000, close: 367372.44, maxClose: 367372.44, netDeposits: 355000 },
];

const color = '#ffc658';
const compareColor = '#ff7300';

const { yAxisMin, yAxisMax } = data.reduce(
  (acc, val) => {
    const mc = val.maxClose ?? 0;
    const nd = val.netDeposits ?? 0;

    return {
      yAxisMin: Math.min(acc.yAxisMin, mc, nd),
      yAxisMax: Math.max(acc.yAxisMax, mc, nd),
    };
  },
  { yAxisMin: Infinity, yAxisMax: 0 },
);

const yAxisDomain: [number, number] = [Math.max(0, 0.75 * yAxisMin), 1.25 * yAxisMax];

const compareHoverDenominator = data.filter(d => !!d.reinvestClose).length;

export default function LineCompareTwo() {
  const [hoverIndex, setHoverIndex] = useState(-1);

  const isHovering = hoverIndex !== -1;

  const invalidCompareValueLength = data.slice(0, hoverIndex).filter(d => !d.reinvestClose).length;
  const compareHoverNumerator = hoverIndex - invalidCompareValueLength;
  const compareHoverPercentage =
    // 分母是“有对比值的天数”，分子要扣掉悬停点之前缺失的天数；完全没有对比值时退化为 0 / 100
    compareHoverDenominator > 0
      ? hoverIndex >= 0
        ? (compareHoverNumerator / compareHoverDenominator) * 100
        : 100
      : compareHoverNumerator === 0
        ? 0
        : 100;
  const invalidNetDepositsLength = data.slice(0, hoverIndex).filter(d => !d.netDeposits).length;
  const netDepositHoverPercentage =
    hoverIndex >= 0
      ? ((hoverIndex - invalidNetDepositsLength) / (data.filter(d => !!d.netDeposits).length - 1)) * 100
      : 100;
  const compareValue = data[hoverIndex]?.reinvestClose;

  const handleMouseLeave = useMemo(() => () => setHoverIndex(-1), []);
  const handleMouseMove = useMemo(
    () =>
      ({ activeIndex }: MouseHandlerDataParam): void =>
        setHoverIndex(Number(activeIndex ?? -1)),
    [],
  );

  const referenceLineSegment = useMemo(
    () =>
      [
        {
          x: data[hoverIndex]?.date ?? '',
          y: compareValue ?? data[hoverIndex]?.close ?? 0,
        },
        {
          x: data[hoverIndex]?.date ?? '',
          y: data[hoverIndex]?.close ?? compareValue ?? 0,
        },
      ] as const,
    [hoverIndex, compareValue],
  );

  return (
    <LineChart
      responsive
      data={data}
      // 左右各留 6px，给 activeDot 留出空间
      margin={{ left: 6, right: 6 }}
      onMouseLeave={handleMouseLeave}
      onMouseMove={handleMouseMove}
      style={{ width: '100%', height: '100%' }}
    >
      <defs>
        <linearGradient id="netDepositsColor" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8c9699" stopOpacity={1} />
          <stop offset={`${netDepositHoverPercentage}%`} stopColor="#8c9699" stopOpacity={1} />
          <stop offset={`${netDepositHoverPercentage}%`} stopColor="#8c9699" stopOpacity={0.3} />
          <stop offset="100%" stopColor="#8c9699" stopOpacity={0.3} />
        </linearGradient>
        <linearGradient id="compareValueColor" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={compareColor} stopOpacity={1} />
          <stop offset={`${compareHoverPercentage}%`} stopColor={compareColor} stopOpacity={1} />
          <stop offset={`${compareHoverPercentage}%`} stopColor={compareColor} stopOpacity={0.3} />
          <stop offset="100%" stopColor={compareColor} stopOpacity={0.3} />
        </linearGradient>
      </defs>
      <YAxis
        style={{
          userSelect: 'none',
        }}
        dataKey={getDataKeyClose}
        tickCount={3} // 只留 3 个刻度：0、最大值的一半、最大值
        orientation="right"
        mirror
        type="number"
        name="Portfolio value"
        tickFormatter={formatUsdCompressed}
        tick={{ fill: '#52525b' }}
        domain={yAxisDomain}
        stroke="#52525b"
      />
      {/* XAxis 必须存在，Y 轴最下面的刻度才会显示 */}
      <XAxis dataKey="date" axisLine={false} tickLine={false} tick={false} tickSize={0} tickMargin={0} />
      <Tooltip
        offset={10}
        cursor={isHovering ? { stroke: '#a8a29e', strokeWidth: 1 } : false}
        allowEscapeViewBox={{ x: true, y: true }}
        wrapperStyle={{
          top: '-24px',
          outline: 'none',
          fontSize: '12px',
          zIndex: 1,
        }}
        content={CustomTooltip}
        position={{
          y: 30,
        }}
        animationDuration={0}
      />
      {/* 实际值与基准值之间的差距 */}
      <ReferenceLine
        stroke="#000AFF"
        strokeOpacity={0.4}
        strokeWidth={12}
        strokeLinecap="round"
        opacity={isHovering ? 1 : 0}
        segment={referenceLineSegment}
      />
      <Line
        type="linear"
        dataKey={getDataKeyNetDeposits}
        name="Net deposits"
        dot={false}
        activeDot={false}
        stroke="url(#netDepositsColor)"
        strokeWidth={2}
        opacity={isHovering ? 1 : 0}
        animationDuration={700}
      />
      <Line
        type="linear"
        dataKey={getDataKeyReinvestClose}
        name="Compare value"
        dot={false}
        activeDot={{ fill: compareColor, stroke: '#fff' }}
        stroke="url(#compareValueColor)"
        strokeDasharray="0.1 4"
        strokeLinecap="round"
        strokeWidth={2}
        strokeOpacity={isHovering ? 1 : 0}
        animationDuration={900}
      />
      <Line
        type="linear"
        dataKey={getDataKeyClose}
        name="Portfolio value"
        stroke="#8884d8"
        activeDot={{ fill: color, stroke: '#fff' }}
        dot={false}
        animationDuration={500}
      />
    </LineChart>
  );
}
