/**
 * # 动态层级的折线图
 * @family LineChart
 * @group 交互与探索
 * @scenarios 悬停置顶, 图例悬停高亮, zIndex, 系列高亮
 * @source Dynamic Z-Index Line Chart
 *
 * 悬停图例项时把对应折线置顶（`zIndex`）并调成半透明以示区分，移开后恢复。
 *
 * 要点：
 * - `<Legend onMouseEnter onMouseLeave />` 的回调收到被悬停的图例项，`data.dataKey` 就是该系列的 `dataKey`；参数类型是 `LegendPayload`。
 * - `<Line zIndex={10} />` 把该系列提到最上层；不传或传 0 时按默认层级渲染。多条线交叉时，想突出哪条就临时给它更高的 `zIndex`（Recharts ≥ 3.4）。
 * - 官方写法是悬停项自己变成半透明（`strokeOpacity: 0.5`）并置顶。更常见的“悬停高亮、其余变淡”只需反过来：把 `0.5` 写到**其他** key 上，悬停项保持 1。
 * - 三条线由 `Object.entries(LINE_COLORS)` 循环渲染，新增系列只需在 `LINE_COLORS` 和 `DEFAULT_OPACITY` 里各加一行。
 */
import { useCallback, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis, type LegendPayload } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

const LINE_COLORS: Record<string, string> = {
  uv: '#8884d8',
  pv: '#82ca9d',
  amt: '#ffc658',
};

const DEFAULT_OPACITY: Record<string, number> = {
  uv: 1,
  pv: 1,
  amt: 1,
};

export default function LineDynamicZindex() {
  const [opacity, setOpacity] = useState(DEFAULT_OPACITY);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const handleMouseEnter = useCallback(({ dataKey }: LegendPayload) => {
    if (typeof dataKey === 'string') {
      setOpacity(prev => ({ ...prev, [dataKey]: 0.5 }));
      setActiveKey(dataKey);
    }
  }, []);

  const handleMouseLeave = useCallback(({ dataKey }: LegendPayload) => {
    if (typeof dataKey === 'string') {
      setOpacity(prev => ({ ...prev, [dataKey]: 1 }));
      setActiveKey(null);
    }
  }, []);

  return (
    <LineChart
      responsive
      data={data}
      margin={{ top: 5, right: 0, left: 0, bottom: 5 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
      <XAxis dataKey="name" stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave} />
      {Object.entries(LINE_COLORS).map(([key, color]) => (
        <Line
          key={key}
          type="monotone"
          dataKey={key}
          stroke={color}
          strokeOpacity={opacity[key]}
          zIndex={activeKey === key ? 10 : undefined}
        />
      ))}
    </LineChart>
  );
}
