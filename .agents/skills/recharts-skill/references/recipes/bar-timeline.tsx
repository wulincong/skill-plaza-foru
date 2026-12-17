/**
 * # 时间线 / 甘特图
 * @family BarChart
 * @group 时间轴与金融
 * @scenarios 甘特图, 时间线, 进度条, 任务排期, 起止时间
 * @source Timeline
 *
 * 用区间柱 `[start, end]` 表示任务或事件的时间跨度。
 *
 * 要点：
 * - 区间柱：`dataKey` 指向 `[start, end]` 元组字段（这里是 `firstCycle` / `secondCycle`），柱子从 start 画到 end，而不是从 0 画起（基础写法见 `bar-range`）。
 * - 两个系列共用 `stackId="a"`：Recharts 对区间数据不做真正的累加，效果只是让两个系列落在同一条行带里——这就是甘特图“一行多段”的写法；不写 `stackId` 两段会错位并排。
 * - `shape` 里通过 `props.payload` 读到原始数据行，按 `outcome` 决定颜色；`activeBar` 复用同一个 shape 并加橙色描边，标出悬停的是哪一段。
 * - `<Tooltip shared={false} />` 只提示悬停的那一段，而不是整行的所有段；`radius={25}` 把每段画成胶囊。
 * - `layout="vertical"`：数值轴是 `<XAxis type="number">`，类目轴是 `<YAxis type="category" dataKey="name">`。真实排期数据可以把起止时间转成时间戳数值组成 `[start, end]`，再给 X 轴加 `tickFormatter` 显示日期。
 */
import { Bar, BarChart, BarShapeProps, CartesianGrid, Rectangle, Tooltip, XAxis, YAxis } from 'recharts';

type Outcome = 'success' | 'error' | 'pending';

type TimelineDataType = {
  name: string;
  type: string;
  outcome: Outcome;
  firstCycle: [number, number];
  secondCycle: [number, number];
};

const data: ReadonlyArray<TimelineDataType> = [
  {
    name: 'TEST 1',
    type: 'TR',
    outcome: 'success',
    firstCycle: [0, 3],
    secondCycle: [4.11, 14.11],
  },
  {
    name: 'TEST 2',
    type: 'MT',
    outcome: 'error',
    firstCycle: [0, 1.5],
    secondCycle: [9.11, 12.11],
  },
  {
    name: 'TEST 3',
    type: 'MT',
    outcome: 'success',
    firstCycle: [3, 5.37],
    secondCycle: [8.74, 14.48],
  },
  {
    name: 'TEST 4',
    type: 'MT',
    outcome: 'error',
    firstCycle: [5.37, 7.87],
    secondCycle: [9.61, 16.98],
  },
  {
    name: 'TEST 5',
    type: 'MT',
    outcome: 'success',
    firstCycle: [4.87, 8.24],
    secondCycle: [10.74, 17.35],
  },
  {
    name: 'TEST 6',
    type: 'MT',
    outcome: 'success',
    firstCycle: [3.24, 5.74],
    secondCycle: [8.61, 17.85],
  },
  {
    name: 'TEST 7',
    type: 'MT',
    outcome: 'success',
    firstCycle: [2.74, 9.11],
    secondCycle: [9.74, 18.22],
  },
  {
    name: 'TEST 8',
    type: 'MT',
    outcome: 'pending',
    firstCycle: [9.11, 10.61],
    secondCycle: [12.11, 19.72],
  },
];

const getBarColor = (outcome: Outcome) => {
  switch (outcome) {
    case 'success':
      return '#0000ff';
    case 'error':
      return '#ff0000';
    default:
      return '#808080';
  }
};

const CustomFillRectangle = (props: BarShapeProps) => {
  // 数据行通过 props.payload 传入；Recharts 把它声明为 any，这里标明真实类型
  const { outcome } = props.payload as TimelineDataType;
  return <Rectangle {...props} fill={getBarColor(outcome)} />;
};

const ActiveRectangle = (props: BarShapeProps) => (
  <CustomFillRectangle {...props} stroke="#ffa500" strokeWidth={3} />
);

export default function BarTimeline() {
  return (
    <BarChart
      responsive
      layout="vertical"
      data={data}
      margin={{ bottom: 20 }}
      style={{ width: '100%', height: '100%' }}
    >
      <CartesianGrid strokeDasharray="2 2" stroke="#e7e5e4" />
      <Tooltip shared={false} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <XAxis
        type="number"
        height={50}
        stroke="#52525b"
        label={{ value: 'Time (s)', position: 'insideBottomRight' }}
      />
      <YAxis
        type="category"
        dataKey="name"
        width="auto"
        stroke="#52525b"
        label={{
          value: 'Test run',
          angle: -90,
          position: 'insideTopLeft',
          textAnchor: 'end',
        }}
      />
      <Bar
        dataKey="firstCycle"
        stackId="a"
        radius={25}
        shape={CustomFillRectangle}
        activeBar={ActiveRectangle}
      />
      <Bar
        dataKey="secondCycle"
        stackId="a"
        radius={25}
        shape={CustomFillRectangle}
        activeBar={ActiveRectangle}
      />
    </BarChart>
  );
}
