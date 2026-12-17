/**
 * # 箱线图
 * @family BarChart
 * @group 分布与统计
 * @scenarios 箱线图, 分位数, 离群值, 分布统计, 四分位
 * @source Box Plot
 *
 * 自定义 shape 画出中位数、四分位与须线的箱线图。
 *
 * 要点：
 * - 三层叠加：箱体是区间柱 `[q1, q3]`（见 `bar-range`）；须线是 `<ErrorBar>`（以箱体上沿 q3 为基准，返回 `[q3 - min, max - q3]`，与 `bar-candlestick` 是同一手法）；离群点是单独传 `data` 的 `<Scatter dataKey="value">`。
 * - 中位数靠 `shape` 画：箱体高度按四分位距换算，`medianY = y + (q3 - median) / (q3 - q1) * height`，在那里画一条 `<line>`；原始数据行从 `props.payload` 读取。
 * - `width={0}` 去掉须线两端的端帽，`zIndex={DefaultZIndexes.bar - 1}` 让须线画在箱体后面。
 * - 离群点的 x 由 `<XAxis dataKey="category">` 决定，所以离群点数据要带同一个 `category` 字段；它是独立的数据数组，不混进箱体数据。
 * - 坑：悬停离群点时 `payload[0].payload` 是离群点 `{ category, value }` 本身，这里的 Tooltip 会读不到分位数；需要区分时按 `payload[0].dataKey` 判断是箱体还是离群点。
 * - Recharts 不做统计：`min / q1 / median / q3 / max` 和离群值都要先在数据里算好（离群值常用“超出 1.5 倍四分位距”的规则；示例数据是手写的示意值）。
 */
import {
  Bar,
  BarChart,
  BarShapeProps,
  CartesianGrid,
  DefaultZIndexes,
  ErrorBar,
  Rectangle,
  Scatter,
  Tooltip,
  TooltipContentProps,
  XAxis,
  YAxis,
} from 'recharts';

type BoxPlotDatum = {
  category: string;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
};

const data: ReadonlyArray<BoxPlotDatum> = [
  { category: 'A', min: 16, q1: 20, median: 24, q3: 29, max: 35 },
  { category: 'B', min: 12, q1: 15, median: 18, q3: 21, max: 27 },
  { category: 'C', min: 22, q1: 26, median: 30, q3: 34, max: 49 },
  { category: 'D', min: 9, q1: 13, median: 17, q3: 20, max: 26 },
  { category: 'E', min: 18, q1: 22, median: 25, q3: 28, max: 32 },
];

type OutlierDatum = {
  category: string;
  value: number;
};

const outliers: ReadonlyArray<OutlierDatum> = [
  { category: 'A', value: 10 },
  { category: 'A', value: 11 },
  { category: 'A', value: 12 },
  { category: 'A', value: 5 },
  { category: 'B', value: 0 },
  { category: 'A', value: 40 },
  { category: 'D', value: 8 },
  { category: 'E', value: 33 },
];

const boxDataKey: (entry: BoxPlotDatum) => [number, number] = entry => [entry.q1, entry.q3];

const whiskerDataKey: (entry: BoxPlotDatum) => [number, number] = entry => [entry.q3 - entry.min, entry.max - entry.q3];

const BoxShape = (props: BarShapeProps) => {
  // 数据行通过 props.payload 传入；Recharts 把它声明为 any，这里标明真实类型
  const entry = props.payload as BoxPlotDatum;
  const quartileRange = entry.q3 - entry.q1;
  const medianOffset =
    quartileRange === 0 ? props.height / 2 : ((entry.q3 - entry.median) / quartileRange) * props.height;
  const medianY = props.y + medianOffset;

  return (
    <g>
      <Rectangle {...props} fill="#8884d8" />
      <line x1={props.x} x2={props.x + props.width} y1={medianY} y2={medianY} stroke="#1f2937" strokeWidth={2} />
    </g>
  );
};

const TooltipContent = (props: TooltipContentProps) => {
  const { active, payload } = props;
  if (active && payload && payload.length) {
    const firstPayload = payload[0];
    if (firstPayload == null) {
      return null;
    }
    const entry: BoxPlotDatum = firstPayload.payload;
    return (
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #cccccc',
          padding: '0 1em',
        }}
      >
        <p style={{ margin: 0 }}>{`Category: ${entry.category}`}</p>
        <p style={{ margin: 0 }}>{`Min: ${entry.min}`}</p>
        <p style={{ margin: 0 }}>{`Q1: ${entry.q1}`}</p>
        <p style={{ margin: 0 }}>{`Median: ${entry.median}`}</p>
        <p style={{ margin: 0 }}>{`Q3: ${entry.q3}`}</p>
        <p style={{ margin: 0 }}>{`Max: ${entry.max}`}</p>
      </div>
    );
  }
  return null;
};

export default function BarBoxplot() {
  return (
    <BarChart responsive data={data} style={{ width: '100%', height: '100%' }}>
      <XAxis dataKey="category" allowDuplicatedCategory={false} stroke="#52525b" />
      <YAxis width="auto" stroke="#52525b" />
      <CartesianGrid vertical={false} stroke="#e7e5e4" />
      <Bar dataKey={boxDataKey} shape={BoxShape}>
        <ErrorBar dataKey={whiskerDataKey} width={0} zIndex={DefaultZIndexes.bar - 1} />
      </Bar>
      <Scatter data={outliers} dataKey="value" fill="#e11d48" />
      <Tooltip content={TooltipContent} />
    </BarChart>
  );
}
