/**
 * # 多 X 轴柱状图
 * @family BarChart
 * @group 坐标轴与刻度
 * @scenarios 多 X 轴, 分组刻度, 月 + 季度, 层级刻度
 * @source Bar Chart With Multi X Axis
 *
 * 两条 X 轴叠加显示“月份 + 季度”这样的层级刻度。
 *
 * 要点：
 * - 两条 `<XAxis dataKey="date" />` 读同一个字段，刻度位置天然对齐；柱子默认挂在第一条轴（`xAxisId` 默认 `0`）上，第二条轴用 `xAxisId="quarter"` 只负责画标签。
 * - 第二条轴用 `axisLine={false} tickLine={false} height={1}` 把自己藏成一条缝，再靠 `interval={0}` 保证每个月都调用到 `tick` 函数（否则 Recharts 会自动抽稀刻度）。
 * - `tick` 函数收到 `x` / `y`（刻度位置）、`width`（整条轴的宽度，除以 `visibleTicksCount` 就是一个刻度带的宽度）和 `payload.offset`（刻度中心到带左缘的距离）；季度名画在带中央，分隔线画在带边缘，不需要内容的月份返回 `null`。
 * - `'2000-01'` 这类只到月的字符串按 UTC 解析，所以用 `getUTCMonth()`，避免负时区下月份错位。
 * - 换成“周 + 月”“日 + 星期”等层级时，只需改两个刻度函数里的分组规则（这里是 `month % 3`）。
 */
import { ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, XAxisTickContentProps, YAxis } from 'recharts';

const data = [
  { date: '2000-01', uv: 4000, pv: 2400, amt: 2400 },
  { date: '2000-02', uv: 3000, pv: 1398, amt: 2210 },
  { date: '2000-03', uv: 2000, pv: 9800, amt: 2290 },
  { date: '2000-04', uv: 2780, pv: 3908, amt: 2000 },
  { date: '2000-05', uv: 1890, pv: 4800, amt: 2181 },
  { date: '2000-06', uv: 2390, pv: 3800, amt: 2500 },
  { date: '2000-07', uv: 3490, pv: 4300, amt: 2100 },
  { date: '2000-08', uv: 4000, pv: 2400, amt: 2400 },
  { date: '2000-09', uv: 3000, pv: 1398, amt: 2210 },
  { date: '2000-10', uv: 2000, pv: 9800, amt: 2290 },
  { date: '2000-11', uv: 2780, pv: 3908, amt: 2000 },
  { date: '2000-12', uv: 1890, pv: 4800, amt: 2181 },
];

// 第一条轴：只显示月份数字
const monthTickFormatter = (tick: string): string => {
  const date = new Date(tick);

  return String(date.getUTCMonth() + 1);
};

// 第二条轴：每个季度的中间一个月显示 Qn，季度边界画一条红色竖线
const renderQuarterTick = (tickProps: XAxisTickContentProps): ReactNode => {
  const { x: xProp, y: yProp, payload, width: widthProp, visibleTicksCount } = tickProps;
  const x = Number(xProp);
  const y = Number(yProp);
  const width = Number(widthProp);
  const { value, offset = 0 } = payload;
  const month = new Date(value).getUTCMonth();
  const quarterNo = Math.floor(month / 3) + 1;

  if (month % 3 === 1) {
    return (
      <text x={x + width / visibleTicksCount / 2 - offset} y={y - 4} textAnchor="middle">
        {`Q${quarterNo}`}
      </text>
    );
  }

  const isLast = month === 11;

  if (month % 3 === 0 || isLast) {
    const pathX = Math.floor(isLast ? x - offset + width / visibleTicksCount : x - offset) + 0.5;

    return <path d={`M${pathX},${y - 4}v${-35}`} stroke="red" />;
  }
  return null;
};

export default function BarMultiXAxis() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 25, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="date" tickFormatter={monthTickFormatter} stroke="#52525b" />
      <XAxis
        dataKey="date"
        axisLine={false}
        tickLine={false}
        interval={0}
        tick={renderQuarterTick}
        height={1}
        scale="band"
        xAxisId="quarter"
      />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend wrapperStyle={{ paddingTop: '1em' }} />
      <Bar dataKey="pv" fill="#8884d8" />
      <Bar dataKey="uv" fill="#82ca9d" />
    </BarChart>
  );
}
