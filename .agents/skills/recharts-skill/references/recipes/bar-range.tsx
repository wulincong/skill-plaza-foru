/**
 * # 范围柱状图
 * @family BarChart
 * @group 范围·区间
 * @scenarios 区间, 范围, 最低–最高, 浮动柱
 * @source Ranged Bar Chart
 *
 * 用 `[low, high]` 画出只占一段区间的浮动柱。
 *
 * 要点：
 * - 数据值写成 `[low, high]` 元组，柱子从 low 画到 high，而不是从 0 画起；两端可以一正一负（如 `[-3, 5]`），Y 轴范围自动覆盖所有端点。
 * - Tooltip 默认把区间显示成 `low ~ high`；需要单位或别的格式时用 `formatter`，注意此时拿到的 `value` 是数组。
 * - 数据里只有 `min` / `max` 两个字段时，用函数形式的 `dataKey` 现场拼元组：`<Bar dataKey={entry => [entry.min, entry.max]} />`。
 * - 多段区间画在同一根柱子上见 `bar-ranged-stacked`；随时间变化的区间更适合用 `Area` 画成带状（见 `composed-banded`）。
 */
import { Bar, BarChart, Tooltip, XAxis, YAxis } from 'recharts';

type DataPoint = { day: string; temperature: [number, number] };

const rangeData: DataPoint[] = [
  { day: '05-01', temperature: [-1, 10] },
  { day: '05-02', temperature: [2, 15] },
  { day: '05-03', temperature: [3, 12] },
  { day: '05-04', temperature: [4, 12] },
  { day: '05-05', temperature: [12, 16] },
  { day: '05-06', temperature: [5, 16] },
  { day: '05-07', temperature: [3, 12] },
  { day: '05-08', temperature: [0, 8] },
  { day: '05-09', temperature: [-3, 5] },
];

export default function BarRange() {
  return (
    <BarChart
      responsive
      data={rangeData}
      margin={{ top: 20, right: 20, bottom: 20, left: 20 }}
      style={{ width: '100%', height: '100%' }}
    >
      <XAxis dataKey="day" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Bar dataKey="temperature" fill="#8884d8" />
    </BarChart>
  );
}
