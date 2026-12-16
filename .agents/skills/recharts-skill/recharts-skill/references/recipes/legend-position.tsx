/**
 * # 图例位置
 * @family LineChart
 * @group 坐标轴与刻度
 * @scenarios 图例位置, 上下左右, 居中, verticalAlign
 * @source Legend Position
 *
 * 用 `position` 把图例放在图表的上、下、左、右或贴边内侧，再用 `layout`、`offset` 微调。
 *
 * 要点：
 * - `position`（3.10+）共 13 种取值；旧的 `align` + `verticalAlign` 组合已被它取代。
 * - `position`（3.10+）：`top` / `left` / `right` / `bottom` 在绘图区外面，绘图区会自动缩小给图例让位；`center` 和 `insideXxx` 系列浮在绘图区上面、不改变绘图区大小，常配 `offset` 推开一点。
 * - `layout` 决定图例项横排还是竖排，默认 `auto`：位置在 `left` / `right` 时竖排，其余横排。示例按官方控件的默认值固定成 `horizontal`，把位置切到左右两侧时图例会横向撑开，改成 `vertical` 或 `auto` 更自然。
 * - 3.10 之前的写法是 `align`（`left` / `center` / `right`）+ `verticalAlign`（`top` / `middle` / `bottom`），现已废弃；同时写时 `position` 优先。
 * - `wrapperStyle` 作用于图例的外层 `div`；这里的黑色边框、白色底和图表的灰色描边都是为了看清图例占位，复制到项目时可以删。
 * - 图表上方的工具条（两个下拉框 + 一个数字输入）对应官方示例的三个控件，只是用来试位置；实际使用时删掉它，把三个值写成常量。
 */
import { useState, type CSSProperties } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
  type CartesianPosition,
  type LegendProps,
} from 'recharts';

type PositionOption = Extract<CartesianPosition, string>;
type LayoutOption = Exclude<LegendProps['layout'], null | undefined>;

// 官方示例控件的默认状态
const DEFAULT_POSITION: PositionOption = 'bottom';
const DEFAULT_LAYOUT: LayoutOption = 'horizontal';
const DEFAULT_OFFSET = 0;

const POSITION_OPTIONS: ReadonlyArray<PositionOption> = [
  'top',
  'left',
  'right',
  'bottom',
  'center',
  'insideLeft',
  'insideRight',
  'insideTop',
  'insideBottom',
  'insideTopLeft',
  'insideBottomLeft',
  'insideTopRight',
  'insideBottomRight',
];

const LAYOUT_OPTIONS: ReadonlyArray<LayoutOption> = ['horizontal', 'vertical', 'auto'];

// 与官方示例 generateMockData(4, 12) 的输出相同（种子固定，结果确定）
const data = [
  { label: 'Iter: 0', x: 274, y: 787 },
  { label: 'Iter: 1', x: 212, y: 734 },
  { label: 'Iter: 2', x: 241, y: 747 },
  { label: 'Iter: 3', x: 262, y: 623 },
];

const rootStyle: CSSProperties = { width: '100%', height: '100%', display: 'flex', flexDirection: 'column' };
const toolbarStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 8, fontSize: 13 };
const fieldStyle: CSSProperties = { display: 'flex', alignItems: 'center', gap: 4 };
const chartBoxStyle: CSSProperties = { flex: 1, minHeight: 0 };

export default function LegendPosition() {
  const [position, setPosition] = useState<PositionOption>(DEFAULT_POSITION);
  const [layout, setLayout] = useState<LayoutOption>(DEFAULT_LAYOUT);
  const [offset, setOffset] = useState(DEFAULT_OFFSET);

  return (
    <div style={rootStyle}>
      <div style={toolbarStyle}>
        <label style={fieldStyle}>
          Position
          <select value={position} onChange={event => setPosition(event.target.value as PositionOption)}>
            {POSITION_OPTIONS.map(option => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label style={fieldStyle}>
          Layout
          <select value={layout} onChange={event => setLayout(event.target.value as LayoutOption)}>
            {LAYOUT_OPTIONS.map(option => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label style={fieldStyle}>
          Offset
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            value={offset}
            onChange={event => setOffset(Number(event.target.value))}
          />
        </label>
      </div>
      <div style={chartBoxStyle}>
        <LineChart responsive data={data} style={{ width: '100%', height: '100%', outline: '2px solid gray' }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="label" />
          <YAxis />
          <Tooltip />
          <Legend
            layout={layout}
            position={position}
            offset={offset}
            wrapperStyle={{
              border: '2px solid black',
              borderRadius: 4,
              backgroundColor: 'white',
            }}
          />
          <Line name="Line 1" type="monotone" dataKey="x" stroke="#8884d8" />
          <Line name="Line 2" type="monotone" dataKey="y" stroke="#82ca9d" />
        </LineChart>
      </div>
    </div>
  );
}
