/**
 * # 滚动驱动动画
 * @family BarChart
 * @group 视觉与动画
 * @scenarios 滚动动画, scroll, 自定义动画控制器, AnimationControllerProvider
 * @source Animate by Scroll
 *
 * 用 `AnimationControllerProvider` 让柱状图随页面滚动进度展开。
 *
 * 要点：
 * - `<AnimationControllerProvider value={controller}>` 会替换其内部所有图表的“时钟”：Recharts 每段动画创建一个控制器，调用 `controller(timeoutController, animationHandle, listener)`，返回值是取消函数（卸载或动画重启时调用）。
 * - 默认控制器用 `requestAnimationFrame` 推进时间；这里忽略 `timeoutController`，在 `scroll` 事件里用滚动进度算出“当前时间”交给 `animationHandle.tick(ms)`，再调 `listener(animationHandle.getInterpolated())` 触发重绘。
 * - 进度 = `scrollY / (页面可滚动高度 / 2)`，并截断到 0–1：页面滚到一半时柱子完全展开，往回滚会跟着回缩；页面不滚动时柱子保持收起状态。
 * - 普通 `<BarChart>` 同样能配合这个 Provider；示例里的 `createHorizontalChart<Data>()` 是类型化图表工具（3.8+），让 `dataKey` 拼错在编译期报错，与动画无关。
 * - 想让动画只跟图表自身的位置挂钩（滚到图表附近才开始），把进度改成基于容器 `getBoundingClientRect().top` 计算即可。
 */
import {
  AnimationController,
  AnimationControllerProvider,
  AnimationHandle,
  Bar,
  CancelableTimeout,
  CartesianGrid,
  createHorizontalChart,
  Legend,
  OnAnimationStateUpdate,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

// 官方示例用 @recharts/devtools 的 generateMockData(6, 10)（带种子的伪随机数），这里是它生成的那 6 行
const data = [
  { label: 'Iter: 0', x: 124, y: 674 },
  { label: 'Iter: 1', x: 104, y: 587 },
  { label: 'Iter: 2', x: 177, y: 457 },
  { label: 'Iter: 3', x: 160, y: 480 },
  { label: 'Iter: 4', x: 162, y: 644 },
  { label: 'Iter: 5', x: 165, y: 636 },
];

const Typed = createHorizontalChart<(typeof data)[number]>()({ Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend });

// 自定义动画控制器：不用基于 requestAnimationFrame 的 timeoutController，
// 而是监听 window.scroll，把滚动位置当作时间，动画进度由滚动驱动而不是时钟。
const scrollAnimationController: AnimationController = (
  _timeoutController,
  animationHandle: AnimationHandle,
  listener: OnAnimationStateUpdate,
): CancelableTimeout => {
  const handleScroll = () => {
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const animationFinishesAt = docHeight / 2;
    const scrollFraction = Math.min(Math.max(scrollTop / animationFinishesAt, 0), 1);
    const animationDuration = animationHandle.getAnimationDuration();
    const currentTime = scrollFraction * animationDuration;
    animationHandle.tick(currentTime);
    listener(animationHandle.getInterpolated());
  };

  animationHandle.tick(0);

  window.addEventListener('scroll', handleScroll);

  return () => {
    window.removeEventListener('scroll', handleScroll);
  };
};

export default function BarScrollAnimation() {
  return (
    <AnimationControllerProvider value={scrollAnimationController}>
      <Typed.BarChart
        responsive
        data={data}
        margin={{ top: 5, right: 0, left: 0, bottom: 5 }}
        style={{ width: '100%', height: '100%' }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
        <Typed.XAxis dataKey="label" stroke="#52525b" />
        <Typed.YAxis width="auto" stroke="#52525b" />
        <Typed.Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
        <Legend />
        <Typed.Bar dataKey="y" fill="#8884d8" activeBar={{ fill: 'pink', stroke: 'blue' }} radius={[10, 10, 0, 0]} />
        <Typed.Bar dataKey="x" fill="#82ca9d" activeBar={{ fill: 'gold', stroke: 'purple' }} radius={[10, 10, 0, 0]} />
      </Typed.BarChart>
    </AnimationControllerProvider>
  );
}
