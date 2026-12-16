/**
 * # 联动折线图
 * @family LineChart
 * @group 交互与探索
 * @scenarios 联动, 同步, 多图共享光标, 对齐对比, syncId
 * @source Synchronized Line Chart
 * @height 540
 *
 * 多张图共享 `syncId`，悬停时同步光标，并用 Brush 联动选择区间。
 *
 * 要点：
 * - 给每张图写同一个 `syncId`（任意字符串），任何一张图上的悬停都会同步到其他图：tooltip 和光标竖线一起出现。
 * - `syncMethod`（默认 `"index"`）决定同步方式：`"index"` 按数据下标对齐，`"value"` 按类目值对齐；两张图的数据长度或顺序不一样时用 `"value"`。
 * - `<Brush>` 写在其中一张图里就够了，拖动选区后所有同 `syncId` 的图都会缩放到这个区间。
 * - 联动不限于 LineChart：AreaChart、BarChart 也可以加入同一个 `syncId`，这个示例就混用了折线图和面积图。
 */
import type { ReactNode } from 'react';
import { Area, AreaChart, Brush, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

/** 三张图共用的坐标轴、网格和 tooltip。 */
const common = (
  <>
    <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
    <XAxis dataKey="name" stroke="#52525b" />
    <YAxis stroke="#52525b" />
    <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
  </>
);

/** 一行说明文字，下面是撑满剩余高度的图表。 */
function Panel({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flexShrink: 0, fontSize: 12, lineHeight: '16px', color: '#52525b' }}>{caption}</div>
      <div style={{ flex: 1, minHeight: 0 }}>{children}</div>
    </div>
  );
}

export default function LineSynchronized() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <Panel caption="LineChart · uv">
        <LineChart
          responsive
          data={data}
          syncId="anyId"
          margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
          style={{ width: '100%', height: '100%' }}
        >
          {common}
          <Line type="monotone" dataKey="uv" stroke="#8884d8" fill="#8884d8" activeDot={{ stroke: '#fff' }} />
        </LineChart>
      </Panel>
      <Panel caption="LineChart · pv + Brush">
        <LineChart
          responsive
          data={data}
          syncId="anyId"
          margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
          style={{ width: '100%', height: '100%' }}
        >
          {common}
          <Line type="monotone" dataKey="pv" stroke="#82ca9d" fill="#82ca9d" activeDot={{ stroke: '#fff' }} />
          <Brush stroke="#78716c" fill="#ffffff" />
        </LineChart>
      </Panel>
      <Panel caption="AreaChart · pv">
        <AreaChart
          responsive
          data={data}
          syncId="anyId"
          margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
          style={{ width: '100%', height: '100%' }}
        >
          {common}
          <Area type="monotone" dataKey="pv" stroke="#ffc658" fill="#ffc658" activeDot={{ stroke: '#fff' }} />
        </AreaChart>
      </Panel>
    </div>
  );
}
