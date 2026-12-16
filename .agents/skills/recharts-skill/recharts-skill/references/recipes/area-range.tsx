/**
 * # 范围面积图
 * @family AreaChart
 * @group 范围·区间
 * @scenarios 区间, 范围, 最低–最高, 置信区间, 上下界
 * @source Ranged Area Chart
 *
 * 用 `[low, high]` 数据画出上下界之间的面积带。
 *
 * 要点：
 * - 数据形状：`dataKey` 指向的字段是 `[下界, 上界]` 元组，如 `temperature: [-1, 10]`。Recharts 见到元组就自动画成区间面积，
 *   不需要额外的 prop；普通面积和区间面积可以在同一张图里混用。
 * - 区间面积的下边是数据里的下界，不是 0，所以数据可以是负数，也适合“最小值–最大值”“置信区间”“价格带宽”这类上下都很重要的场景。
 * - 默认 Tooltip 把区间显示成 `下界 ~ 上界`。想分开显示“最低 / 最高”或加单位，用 `<Tooltip content={...} />` 自定义，写法见 `area-percent`。
 * - 想让普通字段也按区间画，可以让 `dataKey` 返回元组：`dataKey={d => [d.min, d.max]}`。
 * - 区间面积有一条独立的“基线”，它的动画可以单独定制，见 `area-range-custom-animation`。
 */
import { Area, AreaChart, Tooltip, XAxis, YAxis } from 'recharts';

type RangePoint = { day: string; temperature: [number, number] };

const rangeData: ReadonlyArray<RangePoint> = [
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

export default function AreaRange() {
  return (
    <AreaChart
      responsive
      data={rangeData}
      margin={{ top: 20, right: 0, bottom: 20, left: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <XAxis dataKey="day" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Area dataKey="temperature" stroke="#8884d8" fill="#8884d8" />
      <Tooltip />
    </AreaChart>
  );
}
