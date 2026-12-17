/**
 * # 堆叠柱 + 阈值线
 * @family BarChart
 * @group 目标·阈值·进度
 * @scenarios 堆叠柱阈值, 总量标签, 超标标注, ReferenceLine
 * @source Stacked Bar Chart with Horizontal Line
 *
 * 堆叠柱上方显示总量，并用 ReferenceLine 标出阈值。
 *
 * 要点：
 * - 三个 `<Bar stackId="a" />` 共享 `stackId` 即堆叠；`<LabelList>` 放在最后一个 Bar 里，`position="top"` 才会落在整根柱子的顶端。
 * - `valueAccessor={entry => ...}` 决定标签显示什么：`entry.payload` 是原始数据行，这里把三个字段相加得到总量；一旦设置了 `dataKey`，`valueAccessor` 会被忽略。
 * - `content` 自定义标签外观（这里是圆角底框加千分位文字），`offset={8}` 控制标签离柱顶的距离；`margin.top` 要留够（这里是 40），否则标签会顶到图表边缘。
 * - `<ReferenceLine y={THRESHOLD} label={{ value: 'Threshold', position: 'left' }} />` 画出阈值并把文字放在线的左端；阈值超出数据范围时加 `ifOverflow="extendDomain"`。
 * - 只在超标时标注：在 `StackTotalLabel` 里比较 `total` 与 `THRESHOLD`，未超标返回 `null`。
 */
import { Bar, BarChart, CartesianGrid, LabelList, LabelProps, Legend, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', data1: 4000, data2: 2400, data3: 1500, amt: 2400 },
  { name: 'Page B', data1: 9000, data2: 1398, data3: 2500, amt: 2210 },
  { name: 'Page C', data1: 2000, data2: 9800, data3: 4200, amt: 2290 },
  { name: 'Page D', data1: 2780, data2: 3908, data3: 1300, amt: 2000 },
  { name: 'Page E', data1: 1890, data2: 4800, data3: 5400, amt: 2181 },
  { name: 'Page F', data1: 2390, data2: 8800, data3: 1500, amt: 3000 },
  { name: 'Page G', data1: 3490, data2: 4300, data3: 2600, amt: 2100 },
];

const THRESHOLD = 18000;

type DataPoint = (typeof data)[number];

// 在整根柱子顶端画一个圆角底框，显示堆叠总量
const StackTotalLabel = (props: LabelProps) => {
  const { x, y, width, value } = props;
  const total = Number(value);
  if (x == null || y == null || width == null || Number.isNaN(total)) {
    return null;
  }

  const label = total.toLocaleString();
  const cx = Number(x) + Number(width) / 2;
  const cy = Number(y) - 18;
  const boxWidth = label.length * 8 + 16;
  const boxHeight = 22;
  const borderRadius = 6;

  return (
    <g>
      <rect
        x={cx - boxWidth / 2}
        y={cy - boxHeight / 2}
        width={boxWidth}
        height={boxHeight}
        rx={borderRadius}
        ry={borderRadius}
        fill="#fff"
        stroke="#E2F0CB"
        strokeWidth={1.5}
      />
      <text x={cx} y={cy} fill="#333" textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={400}>
        {label}
      </text>
    </g>
  );
};

export default function BarStackedWithLine() {
  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 40, right: 0, left: 30, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" niceTicks="snap125" stroke="#52525b" />
      <YAxis width="auto" niceTicks="snap125" stroke="#52525b" />
      <Tooltip cursor={false} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <ReferenceLine
        y={THRESHOLD}
        stroke="red"
        strokeWidth={2}
        label={{ value: 'Threshold', fill: 'red', position: 'left' }}
      />
      <Bar dataKey="data1" stackId="a" fill="#C7CEEA" />
      <Bar dataKey="data2" stackId="a" fill="#B5EAD7" />
      <Bar dataKey="data3" stackId="a" fill="#E2F0CB">
        <LabelList
          content={StackTotalLabel}
          position="top"
          offset={8}
          valueAccessor={entry => {
            const point = entry.payload as DataPoint;
            return point.data1 + point.data2 + point.data3;
          }}
        />
      </Bar>
    </BarChart>
  );
}
