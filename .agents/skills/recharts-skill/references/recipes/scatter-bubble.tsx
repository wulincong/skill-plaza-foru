/**
 * # 气泡图
 * @family ScatterChart
 * @group 关系与相关
 * @scenarios 气泡图, 三维数据, 大小映射, 数量级
 * @source Bubble Chart
 * @height 430
 *
 * 用气泡大小表示第三个数值维度。
 *
 * 要点：
 * - 气泡图 = 散点图 + `<ZAxis>`：`<ZAxis type="number" dataKey="value" domain={domain} range={[16, 225]} />` 把 `value`（0 到两组数据的最大值）映射成 16–225 的符号面积（px²，直径约 9–15px）。
 * - `domain` 先用两组数据的最大值算出来再传给 ZAxis，让七行气泡共用同一把尺度，大小才可以横向比较。
 * - 这是“多行条带”写法：每一天是一个 60px 高的小 `ScatterChart`，纵向堆叠。Y 轴用 `height={10}`、`tick={false}`、`axisLine={false}` 藏起来，只在 `label` 里显示星期。
 * - X 轴只在最后一行显示刻度文字（`showXTicks`）；其他行用 `tick={{ fontSize: 0 }}` 把文字藏起来但保留刻度线，并用 `tickLine={{ transform: 'translate(0, -6)' }}` 把刻度线往上提。
 * - `interval="preserveStartEnd"` 让刻度文字放不下时自动隔一个隐藏、始终保留首尾（官方示例是 `interval={0}` 全部显示，在 400 多像素宽的容器里会挤成一团）；`padding` 让首尾两个气泡不压在绘图区边缘上。
 * - `Tooltip` 的 `content` 是自定义函数：从 `payload[0].payload` 取出原始数据项，渲染成 HTML。
 */
import { Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import type { ReactNode } from 'react';
import type { TooltipContentProps } from 'recharts';

type BubbleData = { hour: string; index: number; value: number };

const data01: BubbleData[] = [
  { hour: '12a', index: 1, value: 170 }, { hour: '1a', index: 1, value: 180 }, { hour: '2a', index: 1, value: 150 },
  { hour: '3a', index: 1, value: 120 }, { hour: '4a', index: 1, value: 200 }, { hour: '5a', index: 1, value: 300 },
  { hour: '6a', index: 1, value: 400 }, { hour: '7a', index: 1, value: 200 }, { hour: '8a', index: 1, value: 100 },
  { hour: '9a', index: 1, value: 150 }, { hour: '10a', index: 1, value: 160 }, { hour: '11a', index: 1, value: 170 },
  { hour: '12a', index: 1, value: 180 }, { hour: '1p', index: 1, value: 144 }, { hour: '2p', index: 1, value: 166 },
  { hour: '3p', index: 1, value: 145 }, { hour: '4p', index: 1, value: 150 }, { hour: '5p', index: 1, value: 170 },
  { hour: '6p', index: 1, value: 180 }, { hour: '7p', index: 1, value: 165 }, { hour: '8p', index: 1, value: 130 },
  { hour: '9p', index: 1, value: 140 }, { hour: '10p', index: 1, value: 170 }, { hour: '11p', index: 1, value: 180 },
];

const data02: BubbleData[] = [
  { hour: '12a', index: 1, value: 160 }, { hour: '1a', index: 1, value: 180 }, { hour: '2a', index: 1, value: 150 },
  { hour: '3a', index: 1, value: 120 }, { hour: '4a', index: 1, value: 200 }, { hour: '5a', index: 1, value: 300 },
  { hour: '6a', index: 1, value: 100 }, { hour: '7a', index: 1, value: 200 }, { hour: '8a', index: 1, value: 100 },
  { hour: '9a', index: 1, value: 150 }, { hour: '10a', index: 1, value: 160 }, { hour: '11a', index: 1, value: 160 },
  { hour: '12a', index: 1, value: 180 }, { hour: '1p', index: 1, value: 144 }, { hour: '2p', index: 1, value: 166 },
  { hour: '3p', index: 1, value: 145 }, { hour: '4p', index: 1, value: 150 }, { hour: '5p', index: 1, value: 160 },
  { hour: '6p', index: 1, value: 180 }, { hour: '7p', index: 1, value: 165 }, { hour: '8p', index: 1, value: 130 },
  { hour: '9p', index: 1, value: 140 }, { hour: '10p', index: 1, value: 160 }, { hour: '11p', index: 1, value: 180 },
];

const parseDomain = () => [
  0,
  Math.max(Math.max(...data01.map(entry => entry.value)), Math.max(...data02.map(entry => entry.value))),
];

const domain = parseDomain();
const range: [number, number] = [16, 225];
const margin = { top: 10, right: 0, bottom: 0, left: 0 };

const renderTooltip = (props: TooltipContentProps) => {
  const { active, payload } = props;

  if (active && payload && payload.length) {
    const data: BubbleData | undefined = payload[0]?.payload;

    return (
      <div style={{ backgroundColor: '#fff', border: '1px solid #999', margin: 0, padding: 10 }}>
        <p>{data?.hour}</p>
        <p>
          <span>value: </span>
          {data?.value}
        </p>
      </div>
    );
  }

  return null;
};

const BubbleAxes = ({ day, showXTicks = false }: { day: string; showXTicks?: boolean }) => (
  <>
    <XAxis
      type="category"
      dataKey="hour"
      name="hour"
      interval="preserveStartEnd"
      padding={{ left: 10, right: 10 }}
      tick={showXTicks || { fontSize: 0 }}
      tickLine={{ transform: 'translate(0, -6)' }}
      stroke="#52525b"
    />
    <YAxis
      type="number"
      dataKey="index"
      name={day}
      height={10}
      width={80}
      tick={false}
      tickLine={false}
      axisLine={false}
      label={{ value: day, position: 'insideRight' }}
    />
    <ZAxis type="number" dataKey="value" domain={domain} range={range} />
  </>
);

const MyTooltip = () => (
  <Tooltip cursor={{ strokeDasharray: '3 3' }} wrapperStyle={{ zIndex: 100 }} content={renderTooltip} />
);

const Bubbles = ({ data }: { data: BubbleData[] }) => <Scatter data={data} fill="#8884d8" />;

const DayChart = ({ children }: { children: ReactNode }) => (
  <ScatterChart margin={margin} responsive style={{ width: '100%', height: 60 }}>
    {children}
  </ScatterChart>
);

export default function ScatterBubble() {
  return (
    <div style={{ width: '100%' }}>
      <DayChart>
        <BubbleAxes day="Sunday" />
        <Bubbles data={data01} />
        <MyTooltip />
      </DayChart>

      <DayChart>
        <BubbleAxes day="Monday" />
        <Bubbles data={data02} />
        <MyTooltip />
      </DayChart>

      <DayChart>
        <BubbleAxes day="Tuesday" />
        <Bubbles data={data01} />
        <MyTooltip />
      </DayChart>

      <DayChart>
        <BubbleAxes day="Wednesday" />
        <Bubbles data={data02} />
        <MyTooltip />
      </DayChart>

      <DayChart>
        <BubbleAxes day="Thursday" />
        <Bubbles data={data01} />
        <MyTooltip />
      </DayChart>

      <DayChart>
        <BubbleAxes day="Friday" />
        <Bubbles data={data02} />
        <MyTooltip />
      </DayChart>

      <DayChart>
        <BubbleAxes day="Saturday" showXTicks />
        <Bubbles data={data01} />
        <MyTooltip />
      </DayChart>
    </div>
  );
}
