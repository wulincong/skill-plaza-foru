/**
 * # 柱状时间序列动画
 * @family BarChart
 * @group 趋势与变化
 * @scenarios 实时柱状, 滑动窗口, 动画匹配, 流式
 * @source Animated Bar series
 *
 * 柱状图的滑动窗口动画，对比不同的匹配与插值策略。
 *
 * 要点：
 * - `animationMatchBy` 决定“旧柱子”和“新柱子”怎么配对（3.9+）：`matchByIndex` 按位置配对，柱子原地变高变矮；`matchByDataKey('label')` 按数据里的字段配对，同一根柱子滑到新位置——流式 / 滑动窗口数据应该用后者。
 * - `animationInterpolateFn` 收到带状态的条目数组：`matched`（前后都有，在 `prev` 与 `next` 之间插值）、`added`（新进入，这里从右侧 2 倍柱宽外滑入）、`removed`（移出，向左滑出）；`interpolate(start, end, t)` 的 `t` 是 0–1 的归一化时间。不传则用默认插值：新增 / 移除的柱子从基线长出、缩回。
 * - 插值函数的第三个参数是 `layout`，用来区分横向 / 纵向布局：下面的自定义函数在纵向布局里改为从下方滑入、向上方滑出。
 * - 流式播放：`setInterval` 每隔 `animationDuration * 1.1` 毫秒把窗口起点 +1（到末尾回绕）。Recharts 按引用判断数据是否变化，所以用 `useMemo` 保证只有窗口变化时 `data` 的引用才变，避免无关的重渲染触发动画。
 * - `<XAxis allowDataOverflow type="auto" />`：滑入 / 滑出的柱子在动画过程中会超出绘图区，`allowDataOverflow` 让超出部分被裁剪，不会画到坐标轴外面。
 * - 官方用随机生成器造 30 条数据，这里换成固定数组；上方的工具条对应官方示例的流式开关和三个下拉框。
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  AnimationInterpolateFn,
  AnimationItem,
  Bar,
  BarChart,
  BarRectangleItem,
  CartesianGrid,
  CartesianLayout,
  interpolate,
  matchByDataKey,
  matchByIndex,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const WINDOW = 6;
const ANIMATION_DURATION = 1200;
/** 官方示例的节奏：等上一段动画基本结束，窗口再前进一格 */
const STREAM_INTERVAL = ANIMATION_DURATION * 1.1;

type Datum = { label: string; y: number };

const allData: ReadonlyArray<Datum> = [
  { label: 'Iter: 0', y: 623 },
  { label: 'Iter: 1', y: 548 },
  { label: 'Iter: 2', y: 701 },
  { label: 'Iter: 3', y: 462 },
  { label: 'Iter: 4', y: 587 },
  { label: 'Iter: 5', y: 734 },
  { label: 'Iter: 6', y: 419 },
  { label: 'Iter: 7', y: 665 },
  { label: 'Iter: 8', y: 530 },
  { label: 'Iter: 9', y: 772 },
  { label: 'Iter: 10', y: 496 },
  { label: 'Iter: 11', y: 641 },
  { label: 'Iter: 12', y: 578 },
  { label: 'Iter: 13', y: 709 },
  { label: 'Iter: 14', y: 437 },
  { label: 'Iter: 15', y: 692 },
  { label: 'Iter: 16', y: 555 },
  { label: 'Iter: 17', y: 748 },
  { label: 'Iter: 18', y: 481 },
  { label: 'Iter: 19', y: 616 },
  { label: 'Iter: 20', y: 669 },
  { label: 'Iter: 21', y: 523 },
  { label: 'Iter: 22', y: 737 },
  { label: 'Iter: 23', y: 454 },
  { label: 'Iter: 24', y: 602 },
  { label: 'Iter: 25', y: 683 },
  { label: 'Iter: 26', y: 541 },
  { label: 'Iter: 27', y: 757 },
  { label: 'Iter: 28', y: 498 },
  { label: 'Iter: 29', y: 634 },
];

/** 从 windowStart 开始取 WINDOW 条，超出末尾时回到开头（环形窗口） */
function getWindow(windowStart: number): ReadonlyArray<Datum> {
  return Array.from({ length: WINDOW }, (_, index) => allData[(windowStart + index) % allData.length]).filter(
    (datum): datum is Datum => datum != null,
  );
}

// 横向布局：柱子左右滑动
const swipeLeftAnimateItems: AnimationInterpolateFn<BarRectangleItem, CartesianLayout> = (
  items: ReadonlyArray<AnimationItem<BarRectangleItem>> | null,
  animationElapsedTime: number,
) => {
  if (items == null) return [];
  return items.flatMap((item): ReadonlyArray<BarRectangleItem> => {
    if (!item) return [];
    if (item.status === 'removed') {
      return [
        {
          ...item.prev,
          x: interpolate(item.prev.x, item.prev.x - item.prev.width * 2, animationElapsedTime),
        },
      ];
    }
    if (item.status === 'matched') {
      return [
        {
          ...item.next,
          x: interpolate(item.prev.x, item.next.x, animationElapsedTime),
          y: interpolate(item.prev.y, item.next.y, animationElapsedTime),
          width: interpolate(item.prev.width, item.next.width, animationElapsedTime),
          height: interpolate(item.prev.height, item.next.height, animationElapsedTime),
        },
      ];
    }
    const { next } = item;
    return [{ ...next, x: interpolate(item.next.x + item.next.width * 2, item.next.x, animationElapsedTime) }];
  });
};

// 纵向布局：柱子上下滑动
const swipeBottomAnimateItems: AnimationInterpolateFn<BarRectangleItem, CartesianLayout> = (
  items: ReadonlyArray<AnimationItem<BarRectangleItem>> | null,
  animationElapsedTime: number,
) => {
  if (items == null) return [];
  return items.flatMap((item): ReadonlyArray<BarRectangleItem> => {
    if (!item) return [];
    if (item.status === 'removed') {
      return [
        {
          ...item.prev,
          y: interpolate(item.prev.y, item.prev.y - item.prev.height * 2, animationElapsedTime),
        },
      ];
    }
    if (item.status === 'matched') {
      return [
        {
          ...item.next,
          y: interpolate(item.prev.y, item.next.y, animationElapsedTime),
        },
      ];
    }
    const { next } = item;
    return [{ ...next, y: interpolate(next.y + next.height * 2, next.y, animationElapsedTime) }];
  });
};

const swipeAnimateItems: AnimationInterpolateFn<BarRectangleItem, CartesianLayout> = (
  items,
  animationElapsedTime,
  layout,
) => {
  if (layout === 'horizontal') {
    return swipeLeftAnimateItems(items, animationElapsedTime, layout);
  }
  return swipeBottomAnimateItems(items, animationElapsedTime, layout);
};

type MatchBy = 'index' | 'dataKey';
type Interpolation = 'default' | 'custom';

const toolbarStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 12,
  fontSize: 12,
  color: '#3f3f46',
};
const controlStyle: CSSProperties = { display: 'flex', alignItems: 'center', gap: 4 };

export default function BarAnimatedSeries() {
  const [isStreaming, setIsStreaming] = useState(false);
  const [windowStart, setWindowStart] = useState(0);
  const [matchBy, setMatchBy] = useState<MatchBy>('dataKey');
  const [interpolation, setInterpolation] = useState<Interpolation>('default');
  const [layout, setLayout] = useState<CartesianLayout>('horizontal');

  useEffect(() => {
    if (!isStreaming) {
      return undefined;
    }
    const timer = setInterval(() => {
      setWindowStart(start => (start + 1) % allData.length);
    }, STREAM_INTERVAL);
    return () => clearInterval(timer);
  }, [isStreaming]);

  const data = useMemo(() => getWindow(windowStart), [windowStart]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <div style={toolbarStyle}>
        <button type="button" style={{ fontSize: 12 }} onClick={() => setIsStreaming(streaming => !streaming)}>
          {isStreaming ? '暂停流式播放' : '开始流式播放'}
        </button>
        <label style={controlStyle}>
          animationMatchBy
          <select
            value={matchBy}
            onChange={event => setMatchBy(event.target.value === 'dataKey' ? 'dataKey' : 'index')}
          >
            <option value="index">matchByIndex</option>
            <option value="dataKey">matchByDataKey('label')</option>
          </select>
        </label>
        <label style={controlStyle}>
          animationInterpolateFn
          <select
            value={interpolation}
            onChange={event => setInterpolation(event.target.value === 'custom' ? 'custom' : 'default')}
          >
            <option value="default">默认</option>
            <option value="custom">自定义（滑入滑出）</option>
          </select>
        </label>
        <label style={controlStyle}>
          layout
          <select
            value={layout}
            onChange={event => setLayout(event.target.value === 'vertical' ? 'vertical' : 'horizontal')}
          >
            <option value="horizontal">horizontal</option>
            <option value="vertical">vertical</option>
          </select>
        </label>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <BarChart
          responsive
          data={data}
          layout={layout}
          margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
          style={{ width: '100%', height: '100%' }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis allowDataOverflow type="auto" stroke="#52525b" />
          <YAxis type="auto" stroke="#52525b" />
          <Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
          <Bar
            dataKey="y"
            stroke="#8884d8"
            strokeWidth={2}
            fill="#9995e9"
            fillOpacity={0.6}
            animationDuration={ANIMATION_DURATION}
            animationMatchBy={matchBy === 'dataKey' ? matchByDataKey('label') : matchByIndex}
            animationInterpolateFn={interpolation === 'custom' ? swipeAnimateItems : undefined}
          />
        </BarChart>
      </div>
    </div>
  );
}
