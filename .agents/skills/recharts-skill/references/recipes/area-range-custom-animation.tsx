/**
 * # 范围面积自定义动画
 * @family AreaChart
 * @group 视觉与动画
 * @scenarios 自定义动画, 区间面积动画, animationInterpolateFn
 * @source Range Area Custom Animation
 *
 * 范围面积的自定义动画：切换数据集时对比点的动画与基线的动画。
 *
 * 要点：
 * - 区间数据（`range: [下界, 上界]`）画出的面积有一条“内部基线”：上边是每个点，下边是下界。`animationInterpolateFn` 只接管上边的点，
 *   基线始终由 Recharts 自己做线性插值。所以用自定义动画切换数据集时，上下两条边的运动方式不一样，这正是官方示例要对比的效果。
 * - 自定义函数把每个点的 `y` 从绘图区顶边（`usePlotArea().y`）插值到目标位置，并且刻意不用 `item.prev`（上一帧的位置）：
 *   每次都当作全新的入场，没有连续性。想要“从旧位置滑到新位置”，就改成 `interpolate(prev.y, next.y, 进度)`。
 * - 自定义 `shape` 是 `<AreaRevealShape {...props} isEntrance={false} />`：保留默认外形，但不做入场的裁剪揭示，否则会遮住自上而下的动画。
 *   选默认策略（从左到右）时直接用 `AreaRevealShape`，即 Recharts 内置的裁剪揭示。
 * - 第二个 `<Area dataKey={p => p.range[1] * 2} baseValue="dataMax" />`：`dataKey` 用函数取上界的两倍，`baseValue="dataMax"` 让面积从数值轴顶端倒挂下来，
 *   和第一个面积上下呼应。`<YAxis domain={[0, 5200]} />` 固定数值轴从 0 起、至少到 5200；数据超出时轴会自动扩展（除非设 `allowDataOverflow`）。
 * - 渐变的 `id` 用 `useId()` 生成，同一页面放多个实例也不会冲突。切换动画策略后自动重播一次；`animationDuration` 取官方默认的 1600ms。
 */
import { useId, useState } from 'react';
import {
  Area,
  AreaChart,
  AreaProps,
  AreaRevealShape,
  CartesianGrid,
  interpolate,
  Tooltip,
  usePlotArea,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnimationInterpolateFn, AreaPointItem, AreaRevealShapeProps, CartesianLayout } from 'recharts';

const animationOptions = {
  leftToRight: { label: '从左到右（默认）' },
  topToBottom: { label: '从上到下（自定义）' },
} as const;

type AnimationStyle = keyof typeof animationOptions;

const isAnimationStyle = (value: string): value is AnimationStyle => value in animationOptions;

type RangeData = { name: string; range: [number, number] };

const dataA: ReadonlyArray<RangeData> = [
  { name: 'Jan', range: [800, 2600] },
  { name: 'Feb', range: [1100, 3300] },
  { name: 'Mar', range: [900, 2800] },
  { name: 'Apr', range: [1400, 3900] },
  { name: 'May', range: [1200, 3500] },
  { name: 'Jun', range: [1600, 5000] },
];

const dataB: ReadonlyArray<RangeData> = [
  { name: 'Jan', range: [400, 1800] },
  { name: 'Feb', range: [1500, 4200] },
  { name: 'Mar', range: [700, 2100] },
  { name: 'Apr', range: [1800, 4700] },
  { name: 'May', range: [1000, 2400] },
  { name: 'Jun', range: [2200, 5000] },
];

/**
 * 自定义插值：每个点从绘图区顶边落到目标位置。
 * 必须在图表内部调用（usePlotArea 依赖图表上下文）。
 */
function useAnimateFromPlotBottom(): AnimationInterpolateFn<AreaPointItem, CartesianLayout> {
  const plotArea = usePlotArea();
  const top = plotArea?.y ?? 0;

  return (items, animationElapsedTime) => {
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
      // 这里刻意忽略 item.prev.y：每次都从顶部重新落下，不保留和上一帧的连续性。
      return [{ ...item.next, y: interpolate(top, item.next.y, animationElapsedTime) }];
    });
  };
}

/** 保留默认外形，但关掉入场的裁剪揭示动画。 */
function CurveWithoutEntranceAnimation(props: AreaRevealShapeProps) {
  return <AreaRevealShape {...props} isEntrance={false} />;
}

function CustomAnimationArea({
  animationStyle,
  ...areaProps
}: AreaProps<RangeData, number | [number, number]> & { animationStyle: AnimationStyle }) {
  const topToBottomAnimation = useAnimateFromPlotBottom();
  const animationInterpolateFn = animationStyle === 'topToBottom' ? topToBottomAnimation : undefined;
  const shape = animationStyle === 'topToBottom' ? CurveWithoutEntranceAnimation : AreaRevealShape;

  return <Area animationInterpolateFn={animationInterpolateFn} shape={shape} {...areaProps} />;
}

const toolbarStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 12,
  fontSize: 13,
  paddingBottom: 8,
} as const;

export default function AreaRangeCustomAnimation() {
  const [animationStyle, setAnimationStyle] = useState<AnimationStyle>('topToBottom');
  const [dataSet, setDataSet] = useState<'a' | 'b'>('a');
  const [replayKey, setReplayKey] = useState(0);

  const gradientId1 = useId();
  const gradientId2 = useId();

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
        <AreaChart<RangeData>
          key={replayKey}
          responsive
          data={dataSet === 'a' ? dataA : dataB}
          margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
          style={{ width: '100%', height: '100%' }}
        >
          <defs>
            <linearGradient id={gradientId1} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#8884d8" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#8884d8" stopOpacity={0.1} />
            </linearGradient>
            <linearGradient id={gradientId2} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#84d888" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#84d888" stopOpacity={0.1} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="name" stroke="#52525b" />
          <YAxis width="auto" domain={[0, 5200]} stroke="#52525b" />
          <Tooltip />
          <CustomAnimationArea
            type="linear"
            dataKey="range"
            stroke="#8884d8"
            strokeWidth={2}
            fill={`url(#${gradientId1})`}
            fillOpacity={1}
            isAnimationActive
            animationDuration={1600}
            animationStyle={animationStyle}
          />
          <CustomAnimationArea
            type="linear"
            dataKey={p => p.range[1] * 2}
            baseValue="dataMax"
            stroke="#84d888"
            strokeWidth={2}
            fill={`url(#${gradientId2})`}
            fillOpacity={1}
            isAnimationActive
            animationDuration={1600}
            animationStyle={animationStyle}
          />
        </AreaChart>
      </div>
    </div>
  );
}
