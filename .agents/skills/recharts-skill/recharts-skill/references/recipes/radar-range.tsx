/**
 * # 范围雷达图
 * @family RadarChart
 * @group 范围·区间
 * @scenarios 区间雷达, 范围, 最低–最高
 * @source Range Radar Custom Animation
 *
 * 用 `[low, high]` 数据画出具上下界的雷达区域。
 *
 * 要点：
 * - `dataKey` 指向的字段是 `[下界, 上界]` 元组（`range: [30, 110]`），`<Radar />` 会画成一条“环形”多边形带：外圈是上界，
 *   内圈（基线）是下界，中间填充。和区间面积一样，不需要额外的 prop。
 * - 量程用 `<PolarRadiusAxis domain={[0, 150]} />` 固定，切换数据集时两套数据才在同一个尺度下可比。
 * - 官方示例的重点是对比两种动画，工具条里可以切换：默认是“点到点”，Recharts 在新旧位置之间插值；
 *   自定义 `animationInterpolateFn`（从中心展开）则让每个顶点的 `x`、`y` 从中心点 `cx` / `cy` 出发插值到目标位置，`radius` 从 0 长到位。
 *   函数在进度等于 1 时直接返回 `next`，并丢掉 `status === 'removed'` 的点。
 * - 「切换数据集」触发的是更新动画；「重播」靠给 `<RadarChart />` 加 `key` 整体重新挂载，切换动画策略后也会自动重播一次。
 *   官方示例还有 `animationDuration` 滑块，这里固定为默认的 1600ms。
 */
import { useState } from 'react';
import {
  interpolate,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  Tooltip,
} from 'recharts';
import type { AnimationInterpolateFn, PolarLayout, RadarPoint } from 'recharts';

const animationOptions = {
  pointToPoint: { label: '点到点（默认）' },
  centerOut: { label: '从中心展开（自定义）' },
} as const;

type AnimationStyle = keyof typeof animationOptions;

const isAnimationStyle = (value: string): value is AnimationStyle => value in animationOptions;

type RangeData = { subject: string; range: [number, number] };

const dataA: ReadonlyArray<RangeData> = [
  { subject: 'Math', range: [30, 110] },
  { subject: 'Art', range: [55, 120] },
  { subject: 'Music', range: [40, 95] },
  { subject: 'Physics', range: [65, 135] },
  { subject: 'History', range: [50, 105] },
  { subject: 'Sports', range: [70, 125] },
];

const dataB: ReadonlyArray<RangeData> = [
  { subject: 'Math', range: [20, 80] },
  { subject: 'Art', range: [70, 140] },
  { subject: 'Music', range: [35, 75] },
  { subject: 'Physics', range: [80, 145] },
  { subject: 'History', range: [45, 90] },
  { subject: 'Sports', range: [95, 150] },
];

/** 自定义插值：每个顶点从中心点出发，长到目标位置。 */
const animateFromCenter: AnimationInterpolateFn<RadarPoint, PolarLayout> = (items, animationElapsedTime) => {
  if (items == null) {
    return [];
  }
  if (animationElapsedTime === 1) {
    return items.flatMap(item => (item.status === 'removed' ? [] : [item.next]));
  }

  return items.flatMap(item => {
    if (item.status === 'removed') {
      return [];
    }
    return [
      {
        ...item.next,
        x: interpolate(item.next.cx, item.next.x, animationElapsedTime),
        y: interpolate(item.next.cy, item.next.y, animationElapsedTime),
        radius: interpolate(0, item.next.radius, animationElapsedTime),
      },
    ];
  });
};

const toolbarStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 12,
  fontSize: 13,
  paddingBottom: 8,
} as const;

export default function RadarRange() {
  const [animationStyle, setAnimationStyle] = useState<AnimationStyle>('centerOut');
  const [dataSet, setDataSet] = useState<'a' | 'b'>('a');
  const [replayKey, setReplayKey] = useState(0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <div style={toolbarStyle}>
        <button type="button" onClick={() => setReplayKey(key => key + 1)}>
          ▶ 重播动画
        </button>
        <button type="button" onClick={() => setDataSet(current => (current === 'a' ? 'b' : 'a'))}>
          ⇄ 切换数据集（{dataSet === 'a' ? 'A → B' : 'B → A'}）
        </button>
        <label>
          animationInterpolateFn{' '}
          <select
            value={animationStyle}
            onChange={event => {
              const next = event.target.value;
              if (isAnimationStyle(next)) {
                setAnimationStyle(next);
                setReplayKey(key => key + 1);
              }
            }}
          >
            {Object.entries(animationOptions).map(([value, option]) => (
              <option key={value} value={value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <RadarChart
          key={replayKey}
          responsive
          data={dataSet === 'a' ? dataA : dataB}
          style={{ width: '100%', height: '100%' }}
        >
          <PolarGrid />
          <PolarAngleAxis dataKey="subject" />
          <PolarRadiusAxis domain={[0, 150]} />
          <Tooltip />
          <Legend />
          <Radar
            name="Range"
            dataKey="range"
            stroke="#82ca9d"
            fill="#82ca9d"
            fillOpacity={0.35}
            isAnimationActive
            animationDuration={1600}
            animationInterpolateFn={animationStyle === 'centerOut' ? animateFromCenter : undefined}
          />
        </RadarChart>
      </div>
    </div>
  );
}
