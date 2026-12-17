/**
 * # 图例点击聚焦的径向柱图
 * @family RadialBarChart
 * @group 交互与探索
 * @scenarios 图例点击, 聚焦, 选中高亮
 * @source Radial Bar Chart with Click to Focus Legend
 *
 * 点击图例只突出显示对应的径向柱。
 *
 * 要点：
 * - 选中的标签放在 React Context 里：自定义的扇区 `shape` 和自定义的图例 `content` 都能读写它，两层互不依赖。再点一次已选中的标签会取消选中，恢复全部高亮。
 * - 扇区用 `shape` 自定义：在 `<Sector />` 上按 `props.index` 从调色板取色，按是否选中设置 `opacity`（1 或 0.2），
 *   `style={{ transition: ... }}` 让变化有过渡。`props.payload` 是原始数据项，点击扇区同样能选中。
 * - 径向柱的图例是“每个数据项一条”。`content` 收到的 `payload` 数组里，每一项的 `payload` 就是原始数据行。
 *   官方示例用 `@ts-expect-error` 读 `entry.payload.label`，这里改成类型守卫 `readLabel`，在 `strict` 下也能通过。
 * - 未选中时（`selectedLabel == null`）所有扇区都算选中。
 * - 图例每项的颜色和扇区取自同一个调色板（按索引），保证一致。没有给 `<RadialBar />` 设 `fill` 时，图例条目自带的 `entry.color` 是空的。
 * - `<Legend position="right">`（3.10+）把图例放到图表右侧并自动竖排，取代上游已废弃的 `layout="vertical" verticalAlign="middle" align="right"` 写法。
 * - 官方示例用带种子的 generateMockData(6, 134) 生成数据，这里是它的确定结果（只保留用到的两列）。
 */
import { createContext, useContext, useMemo, useState } from 'react';
import { Legend, RadialBar, RadialBarChart, RadialBarSectorProps, Sector } from 'recharts';
import type { DefaultLegendContentProps, LegendPayload } from 'recharts';

type Datum = { label: string; x: number };

const data: ReadonlyArray<Datum> = [
  { label: 'Iter: 0', x: 224 },
  { label: 'Iter: 1', x: 162 },
  { label: 'Iter: 2', x: 120 },
  { label: 'Iter: 3', x: 114 },
  { label: 'Iter: 4', x: 164 },
  { label: 'Iter: 5', x: 281 },
];

const COLORS = ['#8884d8', '#83a6ed', '#8dd1e1', '#82ca9d', '#a4de6c', '#d0ed57', '#ffc658'];

/** Recharts 把原始数据项挂在 payload 上，但类型只声明成 object；这里安全地取出 label。 */
const readLabel = (payload: unknown): string | undefined => {
  if (typeof payload === 'object' && payload !== null && 'label' in payload) {
    const { label } = payload;
    return typeof label === 'string' ? label : undefined;
  }
  return undefined;
};

type SelectedLabelState = {
  selectedLabel: string | undefined;
  setSelectedLabel: (label: string | undefined) => void;
};

const SelectedLabelContext = createContext<SelectedLabelState>({
  selectedLabel: undefined,
  setSelectedLabel: () => {},
});

const CustomSector = (props: RadialBarSectorProps) => {
  const { selectedLabel, setSelectedLabel } = useContext(SelectedLabelContext);
  const label = readLabel(props.payload);
  const isSelected = selectedLabel == null || selectedLabel === label;

  return (
    <Sector
      {...props}
      onClick={() => setSelectedLabel(label)}
      fill={COLORS[props.index % COLORS.length]}
      opacity={isSelected ? 1 : 0.2}
      style={{ transition: 'opacity 0.3s ease' }}
    />
  );
};

const LegendItem = ({ entry, index }: { entry: LegendPayload; index: number }) => {
  const { selectedLabel, setSelectedLabel } = useContext(SelectedLabelContext);
  const label = readLabel(entry.payload);
  const isSelected = selectedLabel == null || selectedLabel === label;

  return (
    <li
      onClick={() => setSelectedLabel(label)}
      style={{
        color: COLORS[index % COLORS.length],
        opacity: isSelected ? 1 : 0.2,
        transition: 'opacity 0.3s ease',
        cursor: 'pointer',
      }}
    >
      {label}
    </li>
  );
};

const LegendContent = ({ payload }: DefaultLegendContentProps) => (
  <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
    {payload?.map((entry, index) => (
      <LegendItem key={`item-${index}`} entry={entry} index={index} />
    ))}
  </ul>
);

export default function RadialBarFocusLegend() {
  const [selectedLabel, setSelectedLabel] = useState<string | undefined>(undefined);

  const providerValue = useMemo<SelectedLabelState>(
    () => ({
      selectedLabel,
      setSelectedLabel: (nextLabel: string | undefined) =>
        setSelectedLabel(current => (current === nextLabel ? undefined : nextLabel)),
    }),
    [selectedLabel],
  );

  return (
    <SelectedLabelContext.Provider value={providerValue}>
      <RadialBarChart responsive data={data} style={{ width: '100%', height: '100%' }}>
        <RadialBar background dataKey="x" shape={CustomSector} cornerRadius={10} />
        <Legend iconSize={10} width={120} height={140} position="right" content={LegendContent} />
      </RadialBarChart>
    </SelectedLabelContext.Provider>
  );
}
