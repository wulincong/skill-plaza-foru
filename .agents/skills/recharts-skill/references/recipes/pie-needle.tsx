/**
 * # 带指针的饼图
 * @family PieChart
 * @group 目标·阈值·进度
 * @scenarios 仪表盘, 指针, 比率, 得分
 * @source Pie Chart With Needle
 *
 * 用扇区加自定义指针做简易仪表盘。
 *
 * 要点：
 * - 仪表盘 = 半圆环 + 指针：`startAngle={180} endAngle={0}` 画上半圆，`innerRadius="60%"` 掏空成环；`stroke="none"` 去掉扇区之间的白色描边，几段颜色首尾相接。
 * - 指针画在 `shape` 里：先照常渲染 `<Sector />`，当前扇区激活（`props.isActive`）时再叠加一个 `<Needle />`。指针是从圆心向右画的一条线段（`M cx,cy l len,0`），再用 CSS `transform: rotate(-midAngle deg)` 以圆心为原点旋转。`midAngle` 是扇区中线的角度，所以指针指向激活扇区的中心。
 * - `<Tooltip defaultIndex={0} content={() => null} active />` 保留自官方示例：`defaultIndex={0}` 让第 0 个扇区一开始就是激活态，所以一打开指针就指向 A；`content` 返回 `null`，不弹默认提示框。鼠标悬停到哪个扇区，指针就转到哪个扇区，移开后停在最后悬停的那个。
 * - 指针只会停在几个扇区的中线上，是“分档”的指示。要让它指向精确数值，用 `180 - 180 * value / total` 算出角度去替换 `midAngle`。
 * - 官方示例叠加了两个 `<Pie>`（第二个的激活扇区被换成指针，用的是已废弃的 `activeShape`）。这里合并成一个 `Pie` + `shape`，效果相同；尺寸也从固定的 `width={210} height={120}` 换成百分比，`cy="85%"` 给底部留出空隙。
 */
import { Pie, PieChart, Sector, Tooltip } from 'recharts';
import type { PieSectorShapeProps } from 'recharts';

const chartData = [
  { name: 'A', value: 80, fill: '#ff0000' },
  { name: 'B', value: 45, fill: '#00ff00' },
  { name: 'C', value: 25, fill: '#0000ff' },
];

const NEEDLE_BASE_RADIUS_PX = 5;
const NEEDLE_COLOR = '#d0d000';

const Needle = ({ cx, cy, midAngle, innerRadius, outerRadius }: PieSectorShapeProps) => {
  const needleBaseCenterX = cx;
  const needleBaseCenterY = cy;
  const needleLength = innerRadius + (outerRadius - innerRadius) / 2;

  return (
    <g>
      <circle cx={needleBaseCenterX} cy={needleBaseCenterY} r={NEEDLE_BASE_RADIUS_PX} fill={NEEDLE_COLOR} stroke="none" />
      <path
        d={`M${needleBaseCenterX},${needleBaseCenterY}l${needleLength},0`}
        strokeWidth={2}
        stroke={NEEDLE_COLOR}
        fill={NEEDLE_COLOR}
        style={{
          transform: `rotate(-${midAngle ?? 0}deg)`,
          transformOrigin: `${needleBaseCenterX}px ${needleBaseCenterY}px`,
        }}
      />
    </g>
  );
};

const SectorWithNeedle = (props: PieSectorShapeProps) => (
  <>
    <Sector {...props} />
    {props.isActive && <Needle {...props} />}
  </>
);

export default function PieNeedle({ isAnimationActive = true }: { isAnimationActive?: boolean }) {
  return (
    <PieChart responsive style={{ width: '100%', height: '100%' }}>
      <Pie
        data={chartData}
        dataKey="value"
        stroke="none"
        startAngle={180}
        endAngle={0}
        cx="50%"
        cy="85%"
        innerRadius="60%"
        outerRadius="120%"
        shape={SectorWithNeedle}
        isAnimationActive={isAnimationActive}
      />
      <Tooltip defaultIndex={0} content={() => null} active />
    </PieChart>
  );
}
