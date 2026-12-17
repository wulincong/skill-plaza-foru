/**
 * # 悬停柱宽动画
 * @family BarChart
 * @group 视觉与动画
 * @scenarios 悬停动画, 柱子缩放, CSS 过渡, activeBar
 * @source Animated Bar Width
 *
 * 悬停时用 CSS transition 平滑改变柱子宽度（同一 shape 处理激活与非激活态）。
 *
 * 要点：
 * - `shape` 和 `activeBar` 传同一个组件：激活与非激活态由同一个渲染函数处理，只靠 `isActive` 区分，CSS `transition` 才能在两个状态之间过渡（3.x 会等柱子在激活层里以非激活态画出一帧后才切换 `isActive`，离开时等过渡结束再移出激活层）。
 * - 两层矩形：底层 `fill="transparent"` 是全宽命中区（透明填充仍然响应鼠标事件，`fill="none"` 则不行），避免柱子缩窄后鼠标落在留白里就触发 mouseleave；上层是可见柱，`pointerEvents: 'none'` 把事件让给底层。
 * - 非激活态 `transform: scaleX(20%)`，`transformOrigin` 钉在柱子左缘（`${props.x}px center`），`transition: 'all 0.2s ease-out'` 负责平滑。
 * - `BottomTooltip` 用 `usePlotArea()` 取绘图区位置，把 Tooltip 固定在底部上方 100px（`position={{ y }}` 只指定 y，x 仍跟随鼠标）；`cursor={false}` 去掉悬停时的背景高亮。
 * - 镜像轴：`<XAxis mirror>` 把类目标签放到顶部，`<YAxis mirror orientation="right" tick={{ angle: 90 }}>` 把数值刻度竖着放在右侧；柱内数值标签 `<Bar label={{ position: 'insideTopRight', angle: 90 }}>` 同样旋转 90°。
 * - 官方用随机生成器造数据，这里换成固定的 `{ label, y }` 数组。
 */
import { Bar, BarChart, BarShapeProps, Rectangle, Tooltip, usePlotArea, XAxis, YAxis } from 'recharts';

const data = [
  { label: 'Iter: 0', y: 534 },
  { label: 'Iter: 1', y: 612 },
  { label: 'Iter: 2', y: 468 },
  { label: 'Iter: 3', y: 703 },
  { label: 'Iter: 4', y: 589 },
  { label: 'Iter: 5', y: 441 },
  { label: 'Iter: 6', y: 662 },
  { label: 'Iter: 7', y: 527 },
  { label: 'Iter: 8', y: 748 },
  { label: 'Iter: 9', y: 615 },
  { label: 'Iter: 10', y: 496 },
  { label: 'Iter: 11', y: 571 },
  { label: 'Iter: 12', y: 684 },
  { label: 'Iter: 13', y: 452 },
  { label: 'Iter: 14', y: 638 },
];

// A single shape component that handles both active and inactive states.
// It keeps the DOM element mounted, allowing CSS to transition the properties.
const AnimatedShape = (props: BarShapeProps) => {
  return (
    <>
      {/*
       * 命中层：始终按整条柱位宽渲染（透明）。
       * 可见柱缩窄后会留出空白，这一层保证鼠标移到空白处时不会触发 mouseleave，
       * 同时让整条柱位（而不只是窄柱）都能触发鼠标事件和悬停态。
       */}
      <Rectangle {...props} fill="transparent" />

      {/*
       * 可见层：用 CSS transition 平滑地改变宽度和位置。
       * pointerEvents: 'none' 让交互全部交给下面的命中层。
       */}
      <Rectangle
        {...props}
        fill="#000000"
        style={{
          transform: props.isActive ? undefined : `scaleX(20%)`,
          transformOrigin: `${props.x}px center`,
          transition: 'all 0.2s ease-out',
          pointerEvents: 'none',
        }}
      />
    </>
  );
};

/** 把 Tooltip 固定在绘图区底部上方 100px 处，避开顶部和右侧的镜像刻度 */
const BottomTooltip = () => {
  const plotArea = usePlotArea();
  if (plotArea == null) {
    return null;
  }
  return <Tooltip cursor={false} position={{ y: plotArea.y + plotArea.height - 100 }} />;
};

export default function BarAnimatedWidth({ isAnimationActive = true }: { isAnimationActive?: boolean } = {}) {
  return (
    <BarChart
      responsive
      data={data}
      barCategoryGap={4}
      style={{ width: '100%', height: '100%' }}
    >
      <XAxis dataKey="label" mirror padding={{ right: 30 }} interval={1} stroke="#52525b" />
      <YAxis
        mirror
        orientation="right"
        tickLine={false}
        tick={{ angle: 90, textAnchor: 'start' }}
        padding={{ bottom: 30 }}
        stroke="#52525b"
      />
      <Bar
        dataKey="y"
        isAnimationActive={isAnimationActive}
        activeBar={AnimatedShape}
        shape={AnimatedShape}
        label={{ fill: '#ffffff', position: 'insideTopRight', angle: 90, textAnchor: 'start' }}
      />
      <BottomTooltip />
    </BarChart>
  );
}
