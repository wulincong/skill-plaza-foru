/**
 * # 含负值的参考线折线图
 * @family LineChart
 * @group 增减·盈亏
 * @scenarios 负值, 零线, 正负分界, 盈亏趋势
 * @source Line Chart Negative Values With Reference Lines
 *
 * 数据有正有负时，隐藏贴边的坐标轴线，改用 `ReferenceLine` 在零点画正负分界线。
 *
 * 要点：
 * - Recharts 的轴线和刻度线始终贴在绘图区边缘，不会跟着零点移动。
 * - 示例的做法：数据有负值时用 `strokeWidth={0}` 隐藏贴边的轴线，再用 `<ReferenceLine x={0} />` / `<ReferenceLine y={0} />` 在零点画线，模拟“坐标轴交于零点”。
 * - `minX` / `minY` 是事先用 `Math.min(...data.map(...))` 算好的，决定要不要隐藏轴线、要不要画零线；数据全为正时和普通图一样。
 * - 数据写在 `<Line data={data}>` 上而不是图表上，图表本身不传 `data`。
 * - `domain={['auto', 'auto']}` 让数值轴按“好看的刻度”取整，`interval={0}` 显示全部刻度；`tooltipType="none"` 让这条线不出现在悬停提示里。
 * - `label` 给两个轴加了标题（竖排的 y、底部的 x）。上游的 `margin` 没给标题留位置，这里调大了左、下、右边距，标题和最后一个刻度才不会被裁掉。
 */
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts';

const data = [
  { x: -50, y: -50 },
  { x: 0, y: 0 },
  { x: 50, y: 50 },
  { x: 100, y: 100 },
  { x: 150, y: 150 },
  { x: 200, y: 200 },
  { x: 250, y: 250 },
  { x: 350, y: 350 },
  { x: 400, y: 400 },
  { x: 450, y: 450 },
  { x: 500, y: 500 },
];

const minX = Math.min(...data.map(d => d.x));
const minY = Math.min(...data.map(d => d.y));

export default function LineNegativeReference() {
  return (
    <LineChart
      responsive
      margin={{ top: 5, right: 14, bottom: 24, left: 10 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />

      <YAxis
        dataKey="y"
        domain={['auto', 'auto']}
        type="number"
        interval={0}
        label={{
          value: 'y',
          style: { textAnchor: 'middle' },
          angle: -90,
          position: 'left',
          offset: 0,
          fill: '#52525b',
        }}
        allowDataOverflow
        strokeWidth={minX < 0 ? 0 : 1}
        width="auto"
        stroke="#52525b"
      />

      <XAxis
        dataKey="x"
        domain={['auto', 'auto']}
        interval={0}
        type="number"
        label={{
          key: 'xAxisLabel',
          value: 'x',
          position: 'bottom',
          fill: '#52525b',
        }}
        allowDataOverflow
        strokeWidth={minY < 0 ? 0 : 1}
        stroke="#52525b"
      />

      {minY < 0 && <ReferenceLine y={0} stroke="#52525b" strokeWidth={1.5} strokeOpacity={0.65} />}
      {minX < 0 && <ReferenceLine x={0} stroke="#52525b" strokeWidth={1.5} strokeOpacity={0.65} />}

      <Line
        strokeWidth={2}
        data={data}
        dot={false}
        activeDot={{ stroke: '#fff' }}
        type="monotone"
        dataKey="y"
        stroke="#27272a"
        tooltipType="none"
      />
    </LineChart>
  );
}
