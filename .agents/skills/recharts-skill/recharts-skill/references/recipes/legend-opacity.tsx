/**
 * # 图例控制透明度
 * @family LineChart
 * @group 交互与探索
 * @scenarios 图例悬停, 高亮系列, 半透明, 其他系列淡化
 * @source Legend with Opacity
 *
 * 悬停图例让其他系列变半透明，突出当前系列。
 *
 * 要点：
 * - 做法：`<Legend>` 的 `onMouseEnter` / `onMouseLeave` 拿到悬停项的 `dataKey`，再把它写进各条线的 `strokeOpacity`。
 * - `onMouseEnter` 的第一个参数是 `LegendPayload`，`payload.dataKey` 就是该系列绑定的字段；`onMouseLeave` 在移出单个图例项时触发，把状态清空即可恢复。
 * - 透明度写在 `<Line strokeOpacity={...}>` 上；面积图换成 `<Area fillOpacity>` + `strokeOpacity`，柱状图用 `<Bar fillOpacity>`，散点图用 `<Scatter fillOpacity>`。
 * - 示例只有两条线，所以直接把“另一个”调成 0.5；系列多了改成通用写法：`strokeOpacity={hoveringDataKey === undefined || hoveringDataKey === 'pv' ? 1 : 0.5}`。
 * - 图例的点击默认不会隐藏系列；想要这个效果，同样在 `onClick` 里记下 `dataKey`，再给对应的 `<Line hide>`。
 * - `<YAxis width="auto" niceTicks="snap125" />` 让 Y 轴宽度自适应刻度文字，刻度步长取 1 / 2 / 2.5 / 5 × 10ⁿ；`activeDot={{ r: 8 }}` 把悬停的点画大一点。
 */
import { useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, type LegendPayload, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function LegendOpacity() {
  const [hoveringDataKey, setHoveringDataKey] = useState<LegendPayload['dataKey']>(undefined);

  let pvOpacity = 1;
  let uvOpacity = 1;

  if (hoveringDataKey === 'uv') {
    pvOpacity = 0.5;
  }

  if (hoveringDataKey === 'pv') {
    uvOpacity = 0.5;
  }

  const handleMouseEnter = (payload: LegendPayload) => {
    setHoveringDataKey(payload.dataKey);
  };

  const handleMouseLeave = () => {
    setHoveringDataKey(undefined);
  };

  return (
    <LineChart
      responsive
      data={data}
      margin={{
        top: 20,
        right: 0,
        left: 0,
        bottom: 0,
      }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="name" niceTicks="snap125" />
      <YAxis width="auto" niceTicks="snap125" />
      <Tooltip />
      <Legend onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave} />
      <Line type="monotone" dataKey="pv" strokeOpacity={pvOpacity} stroke="#8884d8" activeDot={{ r: 8 }} />
      <Line type="monotone" dataKey="uv" strokeOpacity={uvOpacity} stroke="#82ca9d" />
    </LineChart>
  );
}
