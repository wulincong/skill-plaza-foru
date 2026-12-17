/**
 * # 连接空值的面积图
 * @family AreaChart
 * @group 数据缺失与性能
 * @scenarios 缺失值, null, 断点, 数据有洞, connectNulls
 * @source Area Chart Connect Nulls
 * @height 420
 *
 * 面积图遇到空值时，选择断开还是连接。
 *
 * 要点：
 * - 数据里的“缺失”就是某个类目上不写这个字段（或写成 `null`）。默认情况下面积在缺值处断开，留下一个缺口。
 * - 给 `<Area connectNulls />` 后，缺值的点被跳过，前后两个有值的点直接连起来，面积重新闭合。
 * - 堆叠面积里某一层的缺值按 0 计入堆叠，上面的层位置不变；默认只有缺值的那一层在缺口处断开，`connectNulls` 让它也连起来。
 *   整行所有系列都缺值时，所有层一起断开，`connectNulls` 同样逐层把缺口连上。
 * - 四张图共用同一份数据 `dataWithGaps`：Page C 整行没有值，Page F 只有 `uv` 缺失，正好对应上面两种情况。
 * - 官方示例共 6 张图，其中 4 张用的是不带缺失值的数据，开关 `connectNulls` 看不出差别。这里精简为最能说明问题的 4 张，全部使用带缺失值的数据。
 */
import type { ReactNode } from 'react';
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

const dataWithGaps = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C' }, // 所有系列都没有值
  { name: 'Page D', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', pv: 4300, amt: 2100 }, // 只有 uv 缺失
];

function DemoChart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
      <div style={{ fontSize: 12, color: '#52525b', textAlign: 'center' }}>{title}</div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <AreaChart
          responsive
          data={dataWithGaps}
          margin={{ top: 5, right: 30, left: 0, bottom: 0 }}
          style={{ width: '100%', height: '100%' }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="name" stroke="#52525b" />
          <YAxis width="auto" stroke="#52525b" />
          <Tooltip />
          {children}
        </AreaChart>
      </div>
    </div>
  );
}

const stackedAreas = (connectNulls: boolean) => (
  <>
    <Area connectNulls={connectNulls} type="monotone" dataKey="uv" stackId="1" stroke="#8884d8" fill="#8884d8" />
    <Area connectNulls={connectNulls} type="monotone" dataKey="pv" stackId="1" stroke="#82ca9d" fill="#82ca9d" />
    <Area connectNulls={connectNulls} type="monotone" dataKey="amt" stackId="1" stroke="#ffc658" fill="#ffc658" />
  </>
);

export default function AreaConnectNulls() {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gridTemplateRows: 'repeat(2, minmax(0, 1fr))',
      }}
    >
      <DemoChart title="单系列 · 默认：缺值处断开">
        <Area type="monotone" dataKey="uv" stroke="#8884d8" fill="#8884d8" />
      </DemoChart>
      <DemoChart title="单系列 · connectNulls：跳过缺值连起来">
        <Area connectNulls type="monotone" dataKey="uv" stroke="#8884d8" fill="#8884d8" />
      </DemoChart>
      <DemoChart title="堆叠 · 默认：缺值的那一层断开">{stackedAreas(false)}</DemoChart>
      <DemoChart title="堆叠 · connectNulls">{stackedAreas(true)}</DemoChart>
    </div>
  );
}
