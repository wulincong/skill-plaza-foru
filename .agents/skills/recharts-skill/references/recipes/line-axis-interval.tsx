/**
 * # 刻度间隔对比图
 * @family LineChart
 * @group 坐标轴与刻度
 * @scenarios 刻度太密, 刻度重叠, interval, 稀疏刻度
 * @source Line Chart Axis Interval
 * @height 560
 *
 * 用 `interval` 控制 X 轴刻度显示密度（五种策略并排对比）。
 *
 * 要点：
 * - `interval` 接数字或字符串。数字 `n` 表示每隔 `n` 个刻度显示一个（`0` 表示全部显示）；字符串是“刻度挤不下时保留哪一端”的策略，只在空间不够时才起作用。
 * - `preserveStart` 保证第一个刻度可见，`preserveEnd`（默认值）保证最后一个，`preserveStartEnd` 两端都保留。
 * - `equidistantPreserveStart` 会挑一个等间距的子集，看起来最规整。
 * - 官方示例把同一个 `interval` 同时传给了 XAxis 和 YAxis；只想调 X 轴的刻度密度，YAxis 不写即可。
 * - 类目标签挤不下时才看得出差别：四种策略会丢掉不同的刻度（窄容器下 `preserveStart` 少了最后一个，`equidistantPreserveStart` 只剩 Page A / Page E）。
 * - 容器足够宽、标签全放得下时前四张图一模一样；可以拖窄浏览器窗口观察变化。
 */
import type { ReactNode } from 'react';
import { CartesianGrid, Line, LineChart, XAxis, YAxis, type AxisInterval } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

const INTERVALS: ReadonlyArray<{ value: AxisInterval; label: string }> = [
  { value: 'preserveStart', label: 'interval="preserveStart"' },
  { value: 'preserveEnd', label: 'interval="preserveEnd"' },
  { value: 'preserveStartEnd', label: 'interval="preserveStartEnd"' },
  { value: 'equidistantPreserveStart', label: 'interval="equidistantPreserveStart"' },
  { value: 1, label: 'interval={1}' },
];

function IntervalChart({ interval }: { interval: AxisInterval }) {
  return (
    <LineChart responsive data={data} margin={{ left: 0, right: 0, top: 10 }} style={{ width: '100%', height: '100%' }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" interval={interval} stroke="#52525b" />
      <YAxis interval={interval} width="auto" stroke="#52525b" />
      <Line type="monotone" dataKey="pv" stroke="#8884d8" dot={{ fill: '#fff' }} activeDot={{ r: 8, stroke: '#fff' }} />
      <Line type="monotone" dataKey="uv" stroke="#82ca9d" dot={{ fill: '#fff' }} activeDot={{ stroke: '#fff' }} />
    </LineChart>
  );
}

/** 一行说明文字，下面是撑满剩余高度的图表。 */
function Panel({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flexShrink: 0, fontSize: 12, lineHeight: '16px', color: '#52525b' }}>{caption}</div>
      <div style={{ flex: 1, minHeight: 0 }}>{children}</div>
    </div>
  );
}

export default function LineAxisInterval() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      {INTERVALS.map(({ value, label }) => (
        <Panel key={label} caption={label}>
          <IntervalChart interval={value} />
        </Panel>
      ))}
    </div>
  );
}
