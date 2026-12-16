/**
 * # K 线图
 * @family BarChart
 * @group 时间轴与金融
 * @scenarios K 线, 蜡烛图, OHLC, 行情
 * @source Candlestick
 *
 * 用区间柱加 ErrorBar 画出开盘、收盘、最高、最低价。
 *
 * 要点：
 * - 实体：`<Bar dataKey={barDataKey}>` 的 `dataKey` 是函数，返回 `[min(open, close), max(open, close)]`，柱子就是开盘价到收盘价的区间（区间柱基础见 `bar-range`）；Tooltip 用自定义内容，从 `payload[0].payload` 读出整根 K 线的开、高、低、收。
 * - 影线：`<ErrorBar dataKey={whiskerDataKey} width={0}>`。区间柱的 ErrorBar 以区间上端为基准，返回的 `[下偏移, 上偏移]` 是相对基准的距离，所以这里返回 `[highEnd - low, high - highEnd]`，正好补到最低/最高价；`width={0}` 去掉须线两端的小横杠。
 * - `zIndex={DefaultZIndexes.bar - 1}` 让影线画在实体后面（柱子默认是 300）。
 * - 涨跌色在 `shape` 里决定：`props.payload` 是原始数据行，`open < close` 画绿、否则画红。官方用欧美习惯，A 股习惯正好相反，调换两个颜色即可。
 * - X 轴是类目轴（`dataKey="time"`），每根 K 线等宽等距，非交易时段不会留空，这是它与专业行情图的主要差别；Y 轴用 `domain={['dataMin - 1', 'dataMax + 1']}` 留出边距，`tickFormatter` 显示美元格式。
 * - 数据形状 `{ time, open, high, low, close }`，`time` 是毫秒时间戳。官方用随机生成器造 100 根，这里换成手写的一个交易日（09:30–16:00）的 39 根 10 分钟 K 线，走势为下跌、反弹、回调、再创新高。
 */
import {
  Bar,
  BarChart,
  BarShapeProps,
  CartesianGrid,
  DefaultZIndexes,
  ErrorBar,
  Rectangle,
  Tooltip,
  TooltipContentProps,
  XAxis,
  YAxis,
} from 'recharts';

type MarketCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

/** 第 n 根 K 线的开始时间：2026-01-05 09:30（UTC）起，每 10 分钟一根，共 39 根，覆盖 09:30–16:00 */
const candleTime = (index: number) => Date.UTC(2026, 0, 5, 9, 30) + index * 10 * 60 * 1000;

// 每根 K 线的 open 等于上一根的 close；low / high 包住实体
const data: ReadonlyArray<MarketCandle> = [
  { time: candleTime(0), open: 1337.0, high: 1337.45, low: 1335.9, close: 1336.2 },
  { time: candleTime(1), open: 1336.2, high: 1336.55, low: 1334.8, close: 1335.1 },
  { time: candleTime(2), open: 1335.1, high: 1335.4, low: 1333.2, close: 1333.65 },
  { time: candleTime(3), open: 1333.65, high: 1334.9, low: 1333.3, close: 1334.4 },
  { time: candleTime(4), open: 1334.4, high: 1334.6, low: 1332.35, close: 1332.9 },
  { time: candleTime(5), open: 1332.9, high: 1333.3, low: 1331.2, close: 1331.75 },
  { time: candleTime(6), open: 1331.75, high: 1332.1, low: 1329.85, close: 1330.4 },
  { time: candleTime(7), open: 1330.4, high: 1330.75, low: 1328.05, close: 1328.6 },
  { time: candleTime(8), open: 1328.6, high: 1329.95, low: 1328.2, close: 1329.5 },
  { time: candleTime(9), open: 1329.5, high: 1331.75, low: 1329.2, close: 1331.3 },
  { time: candleTime(10), open: 1331.3, high: 1333.3, low: 1330.95, close: 1332.85 },
  { time: candleTime(11), open: 1332.85, high: 1335.05, low: 1332.5, close: 1334.6 },
  { time: candleTime(12), open: 1334.6, high: 1336.9, low: 1334.3, close: 1336.4 },
  { time: candleTime(13), open: 1336.4, high: 1338.6, low: 1336.05, close: 1338.15 },
  { time: candleTime(14), open: 1338.15, high: 1340.25, low: 1337.8, close: 1339.8 },
  { time: candleTime(15), open: 1339.8, high: 1342.1, low: 1339.45, close: 1341.55 },
  { time: candleTime(16), open: 1341.55, high: 1343.65, low: 1341.2, close: 1343.2 },
  { time: candleTime(17), open: 1343.2, high: 1345.4, low: 1342.85, close: 1344.95 },
  { time: candleTime(18), open: 1344.95, high: 1347.2, low: 1344.6, close: 1346.7 },
  { time: candleTime(19), open: 1346.7, high: 1348.85, low: 1346.35, close: 1348.3 },
  { time: candleTime(20), open: 1348.3, high: 1348.7, low: 1346.8, close: 1347.15 },
  { time: candleTime(21), open: 1347.15, high: 1348.4, low: 1346.75, close: 1347.95 },
  { time: candleTime(22), open: 1347.95, high: 1348.25, low: 1346.25, close: 1346.6 },
  { time: candleTime(23), open: 1346.6, high: 1347.95, low: 1346.3, close: 1347.5 },
  { time: candleTime(24), open: 1347.5, high: 1347.8, low: 1345.5, close: 1345.85 },
  { time: candleTime(25), open: 1345.85, high: 1346.2, low: 1343.95, close: 1344.3 },
  { time: candleTime(26), open: 1344.3, high: 1344.65, low: 1342.3, close: 1342.7 },
  { time: candleTime(27), open: 1342.7, high: 1343.05, low: 1340.75, close: 1341.2 },
  { time: candleTime(28), open: 1341.2, high: 1342.75, low: 1340.9, close: 1342.35 },
  { time: candleTime(29), open: 1342.35, high: 1344.5, low: 1342.0, close: 1344.05 },
  { time: candleTime(30), open: 1344.05, high: 1346.25, low: 1343.7, close: 1345.8 },
  { time: candleTime(31), open: 1345.8, high: 1347.9, low: 1345.45, close: 1347.45 },
  { time: candleTime(32), open: 1347.45, high: 1349.65, low: 1347.1, close: 1349.2 },
  { time: candleTime(33), open: 1349.2, high: 1351.3, low: 1348.85, close: 1350.85 },
  { time: candleTime(34), open: 1350.85, high: 1351.2, low: 1349.35, close: 1349.7 },
  { time: candleTime(35), open: 1349.7, high: 1351.85, low: 1349.35, close: 1351.4 },
  { time: candleTime(36), open: 1351.4, high: 1353.5, low: 1351.05, close: 1353.05 },
  { time: candleTime(37), open: 1353.05, high: 1355.05, low: 1352.7, close: 1354.6 },
  { time: candleTime(38), open: 1354.6, high: 1355.7, low: 1354.2, close: 1355.2 },
];

const barDataKey: (entry: MarketCandle) => [number, number] = entry => [
  Math.min(entry.close, entry.open),
  Math.max(entry.close, entry.open),
];

const whiskerDataKey: (entry: MarketCandle) => [number, number] = entry => {
  const highEnd = Math.max(entry.close, entry.open);
  return [highEnd - entry.low, entry.high - highEnd];
};

const timestampToMinutes = (timestamp: number) => {
  const date = new Date(timestamp);
  return `${date.getUTCHours()}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
};

const formatDollars = (value: number) => `$${value.toFixed(2)}`;

const Candlestick = (props: BarShapeProps) => {
  // 数据行通过 props.payload 传入；Recharts 把它声明为 any，这里标明真实类型
  const { open, close } = props.payload as MarketCandle;
  const color = open < close ? '#008000' : '#ff0000';
  return <Rectangle {...props} fill={color} />;
};

const TooltipContent = (props: TooltipContentProps) => {
  const { active, payload } = props;
  if (active && payload && payload.length) {
    const firstPayload = payload[0];
    if (firstPayload == null) {
      return null;
    }
    const entry: MarketCandle = firstPayload.payload;
    return (
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #cccccc',
          padding: '0 1em',
        }}
      >
        <p style={{ margin: 0 }}>{`Time: ${timestampToMinutes(entry.time)}`}</p>
        <p style={{ margin: 0 }}>{`Open: ${formatDollars(entry.open)}`}</p>
        <p style={{ margin: 0 }}>{`Close: ${formatDollars(entry.close)}`}</p>
        <p style={{ margin: 0 }}>{`Low: ${formatDollars(entry.low)}`}</p>
        <p style={{ margin: 0 }}>{`High: ${formatDollars(entry.high)}`}</p>
      </div>
    );
  }
  return null;
};

export default function BarCandlestick() {
  return (
    <BarChart responsive data={data} style={{ width: '100%', height: '100%' }}>
      <XAxis dataKey="time" tickFormatter={timestampToMinutes} stroke="#52525b" />
      <YAxis domain={['dataMin - 1', 'dataMax + 1']} tickFormatter={formatDollars} stroke="#52525b" />
      <CartesianGrid vertical={false} stroke="#e7e5e4" />
      <Bar dataKey={barDataKey} shape={Candlestick}>
        <ErrorBar dataKey={whiskerDataKey} width={0} zIndex={DefaultZIndexes.bar - 1} />
      </Bar>
      <Tooltip content={TooltipContent} />
    </BarChart>
  );
}
