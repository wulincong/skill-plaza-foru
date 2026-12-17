/**
 * # 自定义标签的饼图
 * @family PieChart
 * @group 视觉与动画
 * @scenarios 饼图标签, 百分比标签, 自定义 label
 * @source Pie Chart With Customized Label
 *
 * 在每个扇区里显示百分比标签，悬停时其他扇区变淡以突出当前扇区。
 *
 * 要点：
 * - `label` 传函数时，Recharts 把每个扇区的几何信息（`cx`、`cy`、`midAngle`、`innerRadius`、`outerRadius`、`percent` 等）传进来。用极坐标算出中线中点的位置，就把文字画在了扇区里；`percent` 是 0–1 的小数。
 * - `labelLine={false}` 关掉默认的引导线，因为文字已经落在扇区上。
 * - 悬停变淡的效果在 `shape` 里做：`useIsTooltipActive()` 判断是否有扇区被悬停，`useActiveTooltipDataPoints()` 拿到被悬停扇区的原始数据项；它和当前扇区的 `props.payload` 不是同一个对象时，就把 `fillOpacity` 设成 0.5，配合 CSS `transition` 得到淡入淡出。
 * - 这两个 hook 依赖图表上下文，只在 `shape`、`label`、tooltip 内容这类“图表内部”的组件里才有意义，在 `PieChart` 外面调用只会得到 `false` / `undefined`。
 * - 扇区颜色由 `shape` 按 `props.index` 从 `COLORS` 里取；`Pie` 上的 `fill` 只是没被 `shape` 覆盖时的兜底色。
 */
import { Pie, PieChart, Sector, useActiveTooltipDataPoints, useIsTooltipActive } from 'recharts';
import type { PieLabelRenderProps, PieSectorShapeProps } from 'recharts';

const data = [
  { name: 'Group A', value: 400 },
  { name: 'Group B', value: 300 },
  { name: 'Group C', value: 300 },
  { name: 'Group D', value: 200 },
];

const RADIAN = Math.PI / 180;
const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: PieLabelRenderProps) => {
  if (cx == null || cy == null || innerRadius == null || outerRadius == null) {
    return null;
  }
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const ncx = Number(cx);
  const x = ncx + radius * Math.cos(-(midAngle ?? 0) * RADIAN);
  const ncy = Number(cy);
  const y = ncy + radius * Math.sin(-(midAngle ?? 0) * RADIAN);

  return (
    <text x={x} y={y} fill="white" textAnchor={x > ncx ? 'start' : 'end'} dominantBaseline="central">
      {`${((percent ?? 1) * 100).toFixed(0)}%`}
    </text>
  );
};

const MyCustomPie = (props: PieSectorShapeProps) => {
  const activeDataPoints = useActiveTooltipDataPoints();
  const isAnyPieActive = useIsTooltipActive();
  const isThisPieActive = isAnyPieActive && props.payload === activeDataPoints?.[0];
  let fillOpacity: number;
  if (isAnyPieActive && !isThisPieActive) {
    fillOpacity = 0.5;
  } else {
    fillOpacity = 1;
  }
  return (
    <Sector
      {...props}
      fill={COLORS[props.index % COLORS.length]}
      fillOpacity={fillOpacity}
      style={{ transition: 'fill-opacity 0.3s ease' }}
    />
  );
};

export default function PieCustomLabel({ isAnimationActive = true }: { isAnimationActive?: boolean }) {
  return (
    <PieChart responsive style={{ width: '100%', height: '100%' }}>
      <Pie
        data={data}
        labelLine={false}
        label={renderCustomizedLabel}
        fill="#8884d8"
        dataKey="value"
        isAnimationActive={isAnimationActive}
        shape={MyCustomPie}
      />
    </PieChart>
  );
}
