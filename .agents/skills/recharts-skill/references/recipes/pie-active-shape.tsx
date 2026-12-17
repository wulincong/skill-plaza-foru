/**
 * # 悬停放大的饼图
 * @family PieChart
 * @group 交互与探索
 * @scenarios 悬停放大, 扇区突出, activeShape, 选中扇区
 * @source Custom Active Shape Pie Chart
 *
 * 悬停时扇区向外放大并显示占比。
 *
 * 要点：
 * - 悬停高亮用 `shape` 实现：`shape` 传函数后每个扇区都会调用它，`props.isActive` 为 true 的就是当前悬停的扇区。官方检出源码写的是 `activeShape={...}`，该 prop 在 3.11 已标记废弃（4.0 移除），这里改成等价的 `shape` + `isActive`。
 * - 激活扇区由三部分组成：扇区本体、一圈向外扩 6–10px 的同色外环（第二个 `<Sector>`，`innerRadius={outerRadius + 6}`），以及一条折线引导线加两行文字。`value`、`percent`、`payload` 都是 Recharts 算好放进 props 的。
 * - 引导线的几何：`midAngle` 是扇区中线的角度，由它算出的 `cos`、`sin` 决定引导线朝左还是朝右，以及文字用哪种对齐方式（`textAnchor`）。
 * - `<Tooltip content={() => null} />` 保留自官方示例：保留 Tooltip 组件，但把提示框内容换成空，页面上只看得到引导线旁边的文字。
 * - 引导线和文字在圆心左右各需要约 220–250px 的横向空间（半径 + 引导线 + 文字），所以 `margin` 左右各留了 130px（官方是 120px，按 500px 宽的画布设计），饼图本身则按剩余空间缩放。容器再窄一些文字就会被裁掉。
 */
import { Pie, PieChart, Sector, Tooltip } from 'recharts';
import type { PieSectorShapeProps } from 'recharts';

const data = [
  { name: 'Group A', value: 400 },
  { name: 'Group B', value: 300 },
  { name: 'Group C', value: 300 },
  { name: 'Group D', value: 200 },
];

const renderShape = (props: PieSectorShapeProps) => {
  if (!props.isActive) {
    return <Sector {...props} />;
  }

  const { cx, cy, midAngle, innerRadius, outerRadius, startAngle, endAngle, fill, payload, percent, value } = props;
  const RADIAN = Math.PI / 180;
  const sin = Math.sin(-RADIAN * (midAngle ?? 1));
  const cos = Math.cos(-RADIAN * (midAngle ?? 1));
  const sx = cx + (outerRadius + 10) * cos;
  const sy = cy + (outerRadius + 10) * sin;
  const mx = cx + (outerRadius + 30) * cos;
  const my = cy + (outerRadius + 30) * sin;
  const ex = mx + (cos >= 0 ? 1 : -1) * 22;
  const ey = my;
  const textAnchor = cos >= 0 ? 'start' : 'end';

  return (
    <g>
      <text x={cx} y={cy} dy={8} textAnchor="middle" fill={fill}>
        {payload.name}
      </text>
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius}
        outerRadius={outerRadius}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
      />
      <Sector
        cx={cx}
        cy={cy}
        startAngle={startAngle}
        endAngle={endAngle}
        innerRadius={outerRadius + 6}
        outerRadius={outerRadius + 10}
        fill={fill}
      />
      <path d={`M${sx},${sy}L${mx},${my}L${ex},${ey}`} stroke={fill} fill="none" />
      <circle cx={ex} cy={ey} r={2} fill={fill} stroke="none" />
      <text x={ex + (cos >= 0 ? 1 : -1) * 12} y={ey} textAnchor={textAnchor} fill="#333">
        {`PV ${value}`}
      </text>
      <text x={ex + (cos >= 0 ? 1 : -1) * 12} y={ey} dy={18} textAnchor={textAnchor} fill="#999">
        {`(Rate ${((percent ?? 1) * 100).toFixed(2)}%)`}
      </text>
    </g>
  );
};

export default function PieActiveShape({ isAnimationActive = true }: { isAnimationActive?: boolean }) {
  return (
    <PieChart
      responsive
      style={{ width: '100%', height: '100%' }}
      margin={{ top: 20, right: 130, bottom: 20, left: 130 }}
    >
      <Pie
        shape={renderShape}
        data={data}
        cx="50%"
        cy="50%"
        innerRadius="60%"
        outerRadius="80%"
        fill="#8884d8"
        dataKey="value"
        isAnimationActive={isAnimationActive}
      />
      <Tooltip content={() => null} />
    </PieChart>
  );
}
