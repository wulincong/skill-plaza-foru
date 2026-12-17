/**
 * # 堆叠 + 并列混合柱状图
 * @family BarChart
 * @group 类别比较与排名
 * @scenarios 部分堆叠, 混合柱, 图例悬停高亮
 * @source Mix Bar Chart
 *
 * 同一张图里既有堆叠柱又有独立柱，并带图例悬停高亮。
 *
 * 要点：
 * - `pv`、`amt` 共用 `stackId="a"` 堆成一根柱，`uv` 不写 `stackId`，单独成组与堆叠柱并排——同一张图里“部分堆叠”只取决于 `stackId` 是否相同。
 * - 图例当筛选器用：`<Legend onMouseEnter onMouseOut onClick>`，回调里的 `payload.dataKey` 标识系列（类型是 `DataKey`，用 `String()` 转成字符串再比较）。
 * - 高亮靠改 `fill`：未聚焦的系列填成 `#eee`，聚焦的保持原色；`focusedDataKey == null` 表示没有聚焦，全部保持原色。
 * - 点击锁定：`locked` 为 `true` 时忽略悬停事件，高亮不会因鼠标移开而消失；再点一次同一个图例项解锁。
 * - `<YAxis niceTicks="snap125" />` 让刻度吸附到 1 / 2 / 2.5 / 5 × 10ⁿ，标签更整齐。
 */
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, LegendPayload, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function BarMixedSizes() {
  const [focusedDataKey, setFocusedDataKey] = useState<string | null>(null);
  const [locked, setLocked] = useState<boolean>(false);

  const onLegendMouseEnter = (payload: LegendPayload) => {
    if (!locked) {
      setFocusedDataKey(String(payload.dataKey));
    }
  };

  const onLegendMouseOut = () => {
    if (!locked) {
      setFocusedDataKey(null);
    }
  };

  const onLegendClick = (payload: LegendPayload) => {
    if (focusedDataKey === String(payload.dataKey)) {
      if (locked) {
        setFocusedDataKey(null);
        setLocked(false);
      } else {
        setLocked(true);
      }
    } else {
      setFocusedDataKey(String(payload.dataKey));
      setLocked(true);
    }
  };

  return (
    <BarChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" niceTicks="snap125" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend onMouseEnter={onLegendMouseEnter} onMouseOut={onLegendMouseOut} onClick={onLegendClick} />
      <Bar
        dataKey="pv"
        stackId="a"
        fill={focusedDataKey == null || focusedDataKey === 'pv' ? '#8884d8' : '#eee'}
      />
      <Bar
        dataKey="amt"
        stackId="a"
        fill={focusedDataKey == null || focusedDataKey === 'amt' ? '#82ca9d' : '#eee'}
      />
      <Bar
        dataKey="uv"
        fill={focusedDataKey == null || focusedDataKey === 'uv' ? '#ffc658' : '#eee'}
      />
    </BarChart>
  );
}
