/**
 * # 联动面积图
 * @family AreaChart
 * @group 交互与探索
 * @scenarios 联动, 同步, 多图共享光标, syncId
 * @source Synchronized Area Chart
 * @height 420
 *
 * 多张面积图共享 `syncId`，悬停时同步光标。
 *
 * 要点：
 * - `syncId` 相同的图表会同步 Tooltip 和光标：在任意一张上悬停，其他图在同一位置出现光标和提示。页面里不相干的图表不要用同一个 `syncId`，不写则不联动。
 * - 默认按数据下标同步（`syncMethod="index"`），要求各图的数据长度一致；各图数据不同时用 `syncMethod="value"` 按类目值匹配。
 * - 光标由 `<Tooltip />` 渲染，所以每张图都要有它；只想同步提示、不想画光标线，就给那张图写 `<Tooltip cursor={false} />`。
 * - 多张图用 CSS Grid 布局，第三张靠 `style={{ gridColumn: '1 / -1' }}` 跨满两列。行高要写成 `minmax(0, 1fr)` 而不是 `auto`：
 *   图表是 `height: 100%`，需要一个确定的行高作参照，否则容易塌成 0 高度。
 * - 三张图共用同一份数据；`strokeDasharray`、`strokeWidth` 只是为了让第三张看起来不同。
 */
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

const data = [
  { name: 'Page A', uv: 4000, pv: 2400, amt: 2400 },
  { name: 'Page B', uv: 3000, pv: 1398, amt: 2210 },
  { name: 'Page C', uv: 2000, pv: 9800, amt: 2290 },
  { name: 'Page D', uv: 2780, pv: 3908, amt: 2000 },
  { name: 'Page E', uv: 1890, pv: 4800, amt: 2181 },
  { name: 'Page F', uv: 2390, pv: 3800, amt: 2500 },
  { name: 'Page G', uv: 3490, pv: 4300, amt: 2100 },
];

export default function AreaSynchronized() {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 30%) minmax(0, 70%)',
        gridTemplateRows: 'repeat(2, minmax(0, 1fr))',
      }}
    >
      <AreaChart
        responsive
        data={data}
        syncId="anyId"
        margin={{ top: 10, right: 0, left: 0, bottom: 0 }}
        style={{ width: '100%', height: '100%' }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
        <XAxis dataKey="name" stroke="#52525b" />
        <YAxis width="auto" stroke="#52525b" />
        <Tooltip />
        <Area type="monotone" dataKey="uv" stroke="#8884d8" fill="#8884d8" />
      </AreaChart>

      <AreaChart
        responsive
        data={data}
        syncId="anyId"
        margin={{ top: 10, right: 0, left: 0, bottom: 0 }}
        style={{ width: '100%', height: '100%' }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
        <XAxis dataKey="name" stroke="#52525b" />
        <YAxis width="auto" stroke="#52525b" />
        <Tooltip />
        <Area
          type="monotone"
          dataKey="pv"
          stroke="#82ca9d"
          fill="#82ca9d"
          animationBegin={200}
          animationDuration={1300}
        />
      </AreaChart>

      <AreaChart
        responsive
        data={data}
        syncId="anyId"
        margin={{ top: 10, right: 0, left: 0, bottom: 0 }}
        style={{ gridColumn: '1 / -1', width: '100%', height: '100%' }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
        <XAxis dataKey="name" stroke="#52525b" />
        <YAxis width="auto" stroke="#52525b" />
        <Tooltip />
        <Area
          type="monotone"
          dataKey="pv"
          stroke="#82ca9d"
          strokeWidth={4}
          strokeDasharray="16 16"
          fill="#82ca9d"
          animationBegin={400}
          animationDuration={1100}
        />
      </AreaChart>
    </div>
  );
}
