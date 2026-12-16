/**
 * # 目标价 + 区间图
 * @family ComposedChart
 * @group 目标·阈值·进度
 * @scenarios 目标价, 价格区间, 活动标签, hover 标签, LabelList
 * @source Target Price Chart with active Label
 *
 * 面积表示价格区间，折线表示现价与目标价，悬停点显示活动标签。
 *
 * 要点：
 * - 悬停的行号来自图表级事件：`onMouseMove` 的第一个参数里 `activeTooltipIndex` 是当前行的下标（字符串，用 `Number()` 转换），`onMouseLeave` 时清空。
 * - 每个系列都带一个 `<LabelList position="center" content={labelProps => activeIndex === labelProps.index && <ActiveLabel {...labelProps} />} />`：只有被悬停的那一行返回标签，其余返回 `false`，什么都不画。
 * - `lowHigh: [low, high]` 元组让 `<Area />` 画成区间带；`low` 这条线 `stroke="none"` 不可见，只用来在区间下沿定位一个标签。
 * - 提示框用 `<Tooltip content={() => null} />` 关掉，数值改由活动标签就地显示。
 * - `timestamp` 是毫秒时间戳：`<XAxis type="number" scale="time" domain={['dataMin', 'dataMax']} />` 按真实时间间距排布，`interval="preserveStartEnd"` 保证首尾刻度一定显示，`tickFormatter` 负责格式化日期；Y 轴放在右侧（`orientation="right"`）是价格类图表的惯例。
 * - 数据已精简：官方示例 98 行，这里每隔几行取样保留 26 行，区间随时间抬升的整体走势不变。
 */
import { useCallback, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  LabelList,
  LabelProps,
  Line,
  MouseHandlerDataParam,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type DataPoint = {
  timestamp: number;
  price: number;
  targetPrice: number;
  low: number;
  lowHigh: [number, number];
};

// 数据已精简：官方示例 98 行，这里每隔几行取样保留 26 行（去掉了 lowHigh 为 [320, 700] 的单行异常值）
const chartData: DataPoint[] = [
  { timestamp: 1695333600000, price: 317.01, targetPrice: 396.556098, low: 298.1, lowHigh: [298.1, 440] },
  { timestamp: 1698184800000, price: 340.67, targetPrice: 404.897674, low: 298.1, lowHigh: [298.1, 450] },
  { timestamp: 1699052400000, price: 352.8, targetPrice: 407.034884, low: 350, lowHigh: [350, 450] },
  { timestamp: 1701385200000, price: 374.51, targetPrice: 410.465909, low: 350, lowHigh: [350, 466] },
  { timestamp: 1702335600000, price: 374.38, targetPrice: 416.537778, low: 350, lowHigh: [350, 600] },
  { timestamp: 1705014000000, price: 388.47, targetPrice: 425.934884, low: 370, lowHigh: [370, 600] },
  { timestamp: 1706828400000, price: 411.22, targetPrice: 460.733333, low: 370, lowHigh: [370, 600] },
  { timestamp: 1707606000000, price: 420.55, targetPrice: 469.987556, low: 420, lowHigh: [420, 600] },
  { timestamp: 1714082400000, price: 406.32, targetPrice: 479.035098, low: 420, lowHigh: [420, 600] },
  { timestamp: 1715292000000, price: 414.74, targetPrice: 480.4078, low: 425, lowHigh: [425, 600] },
  { timestamp: 1719093600000, price: 449.78, targetPrice: 488.142292, low: 436, lowHigh: [436, 600] },
  { timestamp: 1719784800000, price: 456.73, targetPrice: 489.892292, low: 436, lowHigh: [436, 600] },
  { timestamp: 1722376800000, price: 418.35, targetPrice: 498.914894, low: 448, lowHigh: [448, 600] },
  { timestamp: 1727560800000, price: 428.02, targetPrice: 497.431739, low: 448, lowHigh: [448, 600] },
  { timestamp: 1731366000000, price: 423.03, targetPrice: 501.477111, low: 425, lowHigh: [425, 600] },
  { timestamp: 1733266800000, price: 437.42, targetPrice: 510.358043, low: 425, lowHigh: [425, 650] },
  { timestamp: 1738796400000, price: 415.82, targetPrice: 509.326735, low: 425, lowHigh: [425, 650] },
  { timestamp: 1741734000000, price: 383.27, targetPrice: 504.891522, low: 440, lowHigh: [440, 600] },
  { timestamp: 1744754400000, price: 371.61, targetPrice: 489.739348, low: 415, lowHigh: [415, 600] },
  { timestamp: 1745791200000, price: 391.16, targetPrice: 502.301667, low: 432, lowHigh: [432, 650] },
  { timestamp: 1747864800000, price: 454.86, targetPrice: 510.530833, low: 432, lowHigh: [432, 650] },
  { timestamp: 1751493600000, price: 498.84, targetPrice: 525.772857, low: 432, lowHigh: [432, 700] },
  { timestamp: 1754431200000, price: 524.94, targetPrice: 615.747059, low: 470, lowHigh: [470, 700] },
  { timestamp: 1754690400000, price: 522.04, targetPrice: 618.662, low: 480, lowHigh: [480, 700] },
  { timestamp: 1754776800000, price: 522.04, targetPrice: 621.491837, low: 485, lowHigh: [485, 700] },
  { timestamp: 1757628000000, price: 509.9, targetPrice: 624.362, low: 485, lowHigh: [485, 700] },
];

// 只在悬停行显示的标签：画在该系列数据点的右侧
function ActiveLabel(props: LabelProps) {
  if (props.x == null || props.y == null || props.value == null) {
    return null;
  }
  return (
    <text x={Number(props.x) + 10} y={Number(props.y) + 5}>
      {props.value}
    </text>
  );
}

const tickFormatter = (value: number): string => {
  const date = new Date(value);
  return `${date.getDate()}-${date.getMonth() + 1}-${date.getFullYear()}`;
};

const showNothing = () => null;

export default function ComposedTargetPrice() {
  const [activeIndex, setActiveIndex] = useState<number | undefined>(undefined);

  const handleMouseMove = useCallback((nextState: MouseHandlerDataParam) => {
    const { activeTooltipIndex } = nextState;
    setActiveIndex(activeTooltipIndex == null ? undefined : Number(activeTooltipIndex));
  }, []);

  const handleMouseLeave = useCallback(() => {
    setActiveIndex(undefined);
  }, []);

  return (
    <ComposedChart
      responsive
      data={chartData}
      margin={{ top: 0, right: 0, left: 0, bottom: 0 }}
      style={{ width: '100%', height: '100%' }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <CartesianGrid vertical />
      <XAxis
        type="number"
        scale="time"
        dataKey="timestamp"
        interval="preserveStartEnd"
        domain={['dataMin', 'dataMax']}
        tickFormatter={tickFormatter}
        stroke="#52525b"
      />
      <YAxis interval="preserveStartEnd" orientation="right" stroke="#52525b" />
      <Area connectNulls dataKey="lowHigh" fill="orange" stroke="orange" fillOpacity={0.12}>
        <LabelList
          position="center"
          content={labelProps => activeIndex === labelProps.index && <ActiveLabel {...labelProps} />}
        />
      </Area>
      <Line dataKey="low" stroke="none" dot={false}>
        <LabelList
          position="center"
          content={labelProps => activeIndex === labelProps.index && <ActiveLabel {...labelProps} />}
        />
      </Line>
      <Line dataKey="price" stroke="darkslateblue" dot={false}>
        <LabelList
          position="center"
          content={labelProps => activeIndex === labelProps.index && <ActiveLabel {...labelProps} />}
        />
      </Line>
      <Line dataKey="targetPrice" stroke="darkorange" dot={false}>
        <LabelList
          position="center"
          content={labelProps => activeIndex === labelProps.index && <ActiveLabel {...labelProps} />}
        />
      </Line>
      <Tooltip content={showNothing} />
    </ComposedChart>
  );
}
