/**
 * # 散点 + 拟合线
 * @family ComposedChart
 * @group 关系与相关
 * @scenarios 相关性, 拟合线, 回归线, 趋势线, best fit
 * @source Scatter And Line Of Best Fit
 *
 * 散点图上叠加一条最佳拟合直线。
 *
 * 要点：
 * - 拟合线不是 Recharts 算的：每条线是数据数组里额外的两行（只填 `index` 和对应的 `xxxLine` 字段，即起点和终点），用 `<Line dataKey="redLine" />` 连起来；其他系列缺字段的数据点会被自动跳过。
 * - `<XAxis dataKey="index" type="number" />` 必须是数值轴，点才按真实数值分布；默认的类目轴会把 625 和 10000 排成等距。
 * - 拟合线上 `dot={false} activeDot={false}` 去掉圆点和悬停点，`legendType="none"` 让它不出现在图例里；散点用 `name` 指定图例文字。
 * - 自己算拟合线：对散点做最小二乘得到斜率和截距，再往数据里追加两行，`index` 取定义域两端即可。
 */
import { CartesianGrid, ComposedChart, Legend, Line, Scatter, Tooltip, XAxis, YAxis } from 'recharts';

type DataPoint = {
  index: number;
  red?: number;
  blue?: number;
  redLine?: number;
  blueLine?: number;
};

// 拟合线的计算不在示例里：每条线是额外的两行（起点和终点），只填 index 和 xxxLine 字段
const data: DataPoint[] = [
  { index: 10000, red: 1643, blue: 790 },
  { index: 1666, red: 182, blue: 42 },
  { index: 625, red: 56, blue: 11 },
  { index: 300, redLine: 0 },
  { index: 10000, redLine: 1522 },
  { index: 600, blueLine: 0 },
  { index: 10000, blueLine: 678 },
];

export default function ComposedScatterBestFit() {
  return (
    <ComposedChart
      responsive
      data={data}
      margin={{ top: 20, right: 0, bottom: 0, left: 0 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid stroke="#f5f5f5" />
      <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend />
      <XAxis
        dataKey="index"
        type="number"
        label={{ value: 'Index', position: 'insideBottomRight', offset: 0 }}
        niceTicks="snap125"
        stroke="#52525b"
      />
      <YAxis
        unit="ms"
        type="number"
        label={{ value: 'Time', angle: -90, position: 'insideLeft' }}
        width="auto"
        niceTicks="snap125"
        stroke="#52525b"
      />
      <Scatter name="red" dataKey="red" fill="red" />
      <Scatter name="blue" dataKey="blue" fill="blue" />
      <Line dataKey="blueLine" stroke="blue" dot={false} activeDot={false} legendType="none" />
      <Line dataKey="redLine" stroke="red" dot={false} activeDot={false} legendType="none" />
    </ComposedChart>
  );
}
