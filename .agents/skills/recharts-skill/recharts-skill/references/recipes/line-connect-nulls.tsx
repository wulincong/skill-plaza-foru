/**
 * # 连接空值的折线图
 * @family LineChart
 * @group 数据缺失与性能
 * @scenarios 缺失值, null, 断点, 数据有洞, connectNulls
 * @source Line Chart Connect Nulls
 * @height 420
 *
 * 数据有缺口时，选择断开还是跨过空值连起来。
 *
 * 要点：
 * - 上图是默认行为：字段缺失（`{ name: 'Page D' }` 没有 `uv`）或值为 `null` 时，折线在缺口处断开，变成前后两段。
 * - 下图只多了一个 `connectNulls`：折线跳过空值直接连到下一个有效点，缺口的位置不画数据点。
 * - `undefined` 和 `NaN` 同样被当作空值；`0` 是有效值，不会被当成缺失。
 * - 接口返回的稀疏数据常见这种形状：想保留“这里没有数据”的语义就用默认断开，只想看整体走势就用 `connectNulls`。
 */
import type { ReactNode } from 'react';
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000 },
  { name: 'Page B', uv: 3000 },
  { name: 'Page C', uv: 2000 },
  { name: 'Page D' },
  { name: 'Page E', uv: 1890 },
  { name: 'Page F', uv: 2390 },
  { name: 'Page G', uv: 3490 },
];

/** 一行说明文字，下面是撑满剩余高度的图表。 */
function Panel({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flexShrink: 0, fontSize: 12, lineHeight: '16px', color: '#52525b' }}>{caption}</div>
      <div style={{ flex: 1, minHeight: 0 }}>{children}</div>
    </div>
  );
}

export default function LineConnectNulls() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <Panel caption="默认：空值处断开">
        <LineChart
          responsive
          data={data}
          margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
          style={{ width: '100%', height: '100%' }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="name" stroke="#52525b" />
          <YAxis stroke="#52525b" />
          <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
          <Line type="monotone" dataKey="uv" stroke="#8884d8" fill="#8884d8" activeDot={{ stroke: '#fff' }} />
        </LineChart>
      </Panel>
      <Panel caption="connectNulls：跨过空值连起来">
        <LineChart
          responsive
          data={data}
          margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
          style={{ width: '100%', height: '100%' }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="name" stroke="#52525b" />
          <YAxis stroke="#52525b" />
          <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
          <Line
            connectNulls
            type="monotone"
            dataKey="uv"
            stroke="#8884d8"
            fill="#8884d8"
            activeDot={{ stroke: '#fff' }}
          />
        </LineChart>
      </Panel>
    </div>
  );
}
