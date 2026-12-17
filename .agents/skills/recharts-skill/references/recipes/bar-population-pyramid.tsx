/**
 * # 人口金字塔
 * @family BarChart
 * @group 分布与统计
 * @scenarios 金字塔, 两组对比分布, 年龄性别, 背靠背
 * @source Population Pyramid
 * @height 480
 *
 * 两组数据背靠背对称放置，对比它们的分布结构。
 *
 * 要点：
 * - 做法：两组共用同一个 `stackId`，让它们落在同一行；把其中一组的数值取负，再用 `stackOffset="sign"` 让正值向右、负值向左从 0 开始堆叠，就得到背靠背的效果。
 * - `layout="vertical"`：类目轴是 `<YAxis type="category" dataKey="age" />`，数值轴是 `<XAxis type="number" domain={[-10, 10]} />`；两边共用一个对称的 `domain`，比例才可比。
 * - 数据形状：`{ age, male, female }`，male 是负的百分比、female 是正的百分比；`barCategoryGap={1}` 让行与行几乎贴在一起。
 * - 刻度、柱标签、Tooltip 里的负值都用 `formatPercent` 取绝对值再加 `%`，所以看不到负号。
 * - `Legend itemSorter` 传函数可自定义图例顺序（默认按名称字母排序）；`verticalAlign="top"` 把图例放到顶部。上游还写了靠右的 `align="right"`，`align` 已废弃，这里去掉了；定位的更多选项见 `legend-position`。
 * - 21 个年龄段纵向排列，容器太矮时标签会挤在一起，需要比默认更高的盒子（见 `@height`）。
 */
import {
  Bar,
  BarChart,
  Legend,
  LegendPayload,
  RenderableText,
  Tooltip,
  TooltipValueType,
  XAxis,
  YAxis,
} from 'recharts';

type RawDatum = { age: string; male: number; female: number };

/** 2024 年全球人口，按年龄段。数据来源：https://www.populationpyramid.net/world/2024/ */
const rawData: ReadonlyArray<RawDatum> = [
  { age: '100+', male: 110838, female: 476160 },
  { age: '95-99', male: 1141691, female: 3389124 },
  { age: '90-94', male: 6038458, female: 13078242 },
  { age: '85-89', male: 18342182, female: 31348041 },
  { age: '80-84', male: 37166893, female: 53013079 },
  { age: '75-79', male: 65570812, female: 83217973 },
  { age: '70-74', male: 103998992, female: 124048996 },
  { age: '65-69', male: 138182244, female: 154357035 },
  { age: '60-64', male: 170525048, female: 180992721 },
  { age: '55-59', male: 206686596, female: 212285997 },
  { age: '50-54', male: 231342779, female: 232097236 },
  { age: '45-49', male: 240153677, female: 236696232 },
  { age: '40-44', male: 270991534, female: 263180352 },
  { age: '35-39', male: 301744799, female: 289424003 },
  { age: '30-34', male: 310384416, female: 294303405 },
  { age: '25-29', male: 308889349, female: 291429439 },
  { age: '20-24', male: 318912554, female: 300510028 },
  { age: '15-19', male: 335882343, female: 315258559 },
  { age: '10-14', male: 353666705, female: 331681954 },
  { age: '5-9', male: 351991008, female: 332121131 },
  { age: '0-4', male: 331889289, female: 315450649 },
];

const totalPopulation = rawData.reduce((sum, entry) => sum + entry.male + entry.female, 0);

const percentageData = rawData.map(entry => ({
  age: entry.age,
  male: (entry.male / totalPopulation) * -100, // Negative for left side
  female: (entry.female / totalPopulation) * 100,
}));

function formatPercent(val: RenderableText | TooltipValueType): string {
  return `${Math.abs(Number(val)).toFixed(1)}%`;
}

function itemSorter(item: LegendPayload): number {
  // 让图例顺序与柱子顺序一致
  return item.value === 'Male' ? 0 : 1;
}

export default function BarPopulationPyramid() {
  return (
    <BarChart
      responsive
      data={percentageData}
      layout="vertical"
      stackOffset="sign"
      barCategoryGap={1}
      style={{ width: '100%', height: '100%' }}
    >
      <XAxis
        type="number"
        domain={[-10, 10]}
        tickFormatter={formatPercent}
        height={50}
        stroke="#52525b"
        label={{
          value: '% of total population',
          position: 'insideBottom',
        }}
      />
      <YAxis
        width="auto"
        type="category"
        dataKey="age"
        name="Age group"
        stroke="#52525b"
        label={{
          value: 'Age group',
          angle: -90,
          position: 'insideLeft',
          offset: 10,
        }}
      />
      <Bar
        stackId="age"
        name="Female"
        dataKey="female"
        fill="#ed7485"
        radius={[0, 5, 5, 0]}
        label={{ position: 'right', formatter: formatPercent }}
      />
      <Bar
        stackId="age"
        name="Male"
        dataKey="male"
        fill="#6ea1c7"
        radius={[0, 5, 5, 0]}
        label={{ position: 'right', formatter: formatPercent }}
      />
      <Tooltip formatter={formatPercent} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
      <Legend itemSorter={itemSorter} verticalAlign="top" />
    </BarChart>
  );
}
