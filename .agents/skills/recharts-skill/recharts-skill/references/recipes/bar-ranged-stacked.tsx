/**
 * # 范围堆叠柱状图
 * @family BarChart
 * @group 范围·区间
 * @scenarios 区间堆叠, 范围柱堆叠
 * @source Ranged Stacked Bar Chart
 *
 * 用区间数据做堆叠柱，表示每段的起止范围。
 *
 * 要点：
 * - 数据值是 `[low, high]` 元组，每一段都画在 low 到 high 之间的绝对位置上，堆叠时不会把数值累加；所以各段要写成真实坐标（首尾相接如 `[100, 200]`、`[200, 250]`，也可以重叠）。
 * - `<BarStack>` 把若干 `<Bar />` 归为一组：不用给每个 Bar 写 `stackId`，并且 `radius={25}` 只圆整根柱子的四个外角，中间的分界处保持直角。
 * - `maxBarSize={50}` 限制柱宽；`activeBar` 单独设置悬停时那一段的颜色。
 * - 不需要整组圆角时，给每个 `<Bar />` 写相同的 `stackId` 也能把它们归为一组；单独一根范围柱见 `bar-range`。`<BarStack>` 自 3.6 起可用。
 */
import { Bar, BarChart, BarStack, Tooltip, XAxis, YAxis } from 'recharts';

type DataPoint = {
  name: string;
  value1: [number, number];
  value2: [number, number];
  value3: [number, number];
};

const rangedStackedBarData: DataPoint[] = [
  { name: 'A', value1: [100, 200], value2: [200, 250], value3: [250, 300] },
  { name: 'B', value1: [120, 180], value2: [130, 230], value3: [170, 270] },
  { name: 'C', value1: [90, 160], value2: [210, 310], value3: [340, 440] },
  { name: 'D', value1: [80, 140], value2: [140, 200], value3: [200, 220] },
];

export default function BarRangedStacked() {
  return (
    <BarChart
      responsive
      data={rangedStackedBarData}
      margin={{ top: 20, right: 20, bottom: 20, left: 20 }}
      style={{ width: '100%', height: '100%' }}
    >
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <BarStack radius={25}>
        <Bar
          dataKey="value1"
          maxBarSize={50}
          fill="#8884d8"
          activeBar={{ fill: '#5550bd' }}
        />
        <Bar
          dataKey="value2"
          maxBarSize={50}
          fill="#82ca9d"
          activeBar={{ fill: '#55bd50' }}
        />
        <Bar
          dataKey="value3"
          maxBarSize={50}
          fill="#ffc658"
          activeBar={{ fill: '#ffc658' }}
        />
      </BarStack>
    </BarChart>
  );
}
