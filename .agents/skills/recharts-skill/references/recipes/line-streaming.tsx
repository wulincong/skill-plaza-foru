/**
 * # 流式时间序列（滑动窗口）
 * @family LineChart
 * @group 趋势与变化
 * @scenarios 实时, 流式, 滑动窗口, animationMatchBy, 数据追加
 * @source Animated Time Series
 *
 * 数据不断追加时的滑动窗口动画，用 `animationMatchBy` 让点保持身份。
 *
 * 要点：
 * - “流式”就是定时移动窗口：每 880ms（`animationDuration * 1.1`）把 `windowStart` 加 1，取连续 6 个点作为 `data`，到末尾后循环。
 * - 真实场景换成定时往数组尾部追加数据、再 `slice(-N)` 即可，动画部分不用改。
 * - 默认的 `matchByIndex` 按**数组下标**配对新旧点：窗口滑动后每个位置上的点从旧值渐变到新值，看起来是折线在原地扭动。
 * - `matchByDataKey('label')` 按**数据里的字段**配对：同一个点从右侧滑到左侧、值保持不变，这才是时间序列该有的滑动效果。
 * - `animationMatchBy` 也接受自定义函数 `(item, index) => key`；真实数据用时间戳这类稳定字段做 key 最合适。
 * - 工具条的下拉框可以切换两种策略对比；`matchByDataKey(...)` 每次调用都返回新函数，所以提到模块顶层只创建一次。
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, matchByDataKey, matchByIndex } from 'recharts';

const WINDOW = 6;
const DATA_LENGTH = 30;
const ANIMATION_DURATION = 800;

const allData = [
  { label: 'Iter: 0', y: 715 },
  { label: 'Iter: 1', y: 533 },
  { label: 'Iter: 2', y: 750 },
  { label: 'Iter: 3', y: 619 },
  { label: 'Iter: 4', y: 776 },
  { label: 'Iter: 5', y: 443 },
  { label: 'Iter: 6', y: 758 },
  { label: 'Iter: 7', y: 540 },
  { label: 'Iter: 8', y: 708 },
  { label: 'Iter: 9', y: 418 },
  { label: 'Iter: 10', y: 521 },
  { label: 'Iter: 11', y: 512 },
  { label: 'Iter: 12', y: 508 },
  { label: 'Iter: 13', y: 791 },
  { label: 'Iter: 14', y: 789 },
  { label: 'Iter: 15', y: 712 },
  { label: 'Iter: 16', y: 789 },
  { label: 'Iter: 17', y: 563 },
  { label: 'Iter: 18', y: 532 },
  { label: 'Iter: 19', y: 512 },
  { label: 'Iter: 20', y: 630 },
  { label: 'Iter: 21', y: 548 },
  { label: 'Iter: 22', y: 635 },
  { label: 'Iter: 23', y: 526 },
  { label: 'Iter: 24', y: 502 },
  { label: 'Iter: 25', y: 454 },
  { label: 'Iter: 26', y: 784 },
  { label: 'Iter: 27', y: 417 },
  { label: 'Iter: 28', y: 437 },
  { label: 'Iter: 29', y: 674 },
];

/** 从 windowStart 起取 WINDOW 个点，越过末尾时循环回开头。 */
function getCircularWindowData(windowStart: number) {
  return [...allData, ...allData].slice(windowStart, windowStart + WINDOW);
}

const matchByLabel = matchByDataKey('label');

type MatchStrategy = 'index' | 'dataKey';

const STRATEGIES: ReadonlyArray<{ value: MatchStrategy; label: string }> = [
  { value: 'index', label: 'matchByIndex（默认，按下标配对）' },
  { value: 'dataKey', label: "matchByDataKey('label')（按字段配对）" },
];

const toolbarStyle: CSSProperties = { display: 'flex', flexShrink: 0, gap: 8, alignItems: 'center' };

const buttonStyle: CSSProperties = {
  padding: '2px 10px',
  border: '1px solid #d6d3d1',
  borderRadius: 6,
  background: '#fff',
  color: '#18181b',
  fontSize: 12,
  cursor: 'pointer',
};

const selectStyle: CSSProperties = {
  padding: '2px 4px',
  border: '1px solid #d6d3d1',
  borderRadius: 6,
  background: '#fff',
  color: '#18181b',
  fontSize: 12,
};

export default function LineStreaming() {
  const [streaming, setStreaming] = useState(false);
  const [windowStart, setWindowStart] = useState(0);
  const [strategy, setStrategy] = useState<MatchStrategy>('dataKey');

  useEffect(() => {
    if (!streaming) {
      return undefined;
    }
    // 官方控件的节奏：每段动画结束后（时长 × 1.1）窗口前进一格
    const timer = window.setInterval(() => {
      setWindowStart(prev => (prev + 1) % DATA_LENGTH);
    }, ANIMATION_DURATION * 1.1);
    return () => window.clearInterval(timer);
  }, [streaming]);

  const data = getCircularWindowData(windowStart);
  const matchProp = strategy === 'dataKey' ? matchByLabel : matchByIndex;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <div style={toolbarStyle}>
        <button type="button" style={buttonStyle} onClick={() => setStreaming(prev => !prev)}>
          {streaming ? '停止' : '开始流式播放'}
        </button>
        <label style={{ fontSize: 12, color: '#52525b' }}>
          {'animationMatchBy '}
          <select
            value={strategy}
            style={selectStyle}
            onChange={event => {
              const next = event.target.value;
              if (next === 'index' || next === 'dataKey') {
                setStrategy(next);
              }
            }}
          >
            {STRATEGIES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <LineChart
          responsive
          data={data}
          margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
          style={{ width: '100%', height: '100%' }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="label" allowDataOverflow stroke="#52525b" />
          <YAxis stroke="#52525b" />
          <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
          <Line
            dataKey="y"
            stroke="#8884d8"
            strokeWidth={2}
            animationDuration={ANIMATION_DURATION}
            animationMatchBy={matchProp}
          />
        </LineChart>
      </div>
    </div>
  );
}
