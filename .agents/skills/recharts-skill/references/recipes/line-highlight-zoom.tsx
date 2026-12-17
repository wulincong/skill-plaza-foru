/**
 * # 框选缩放折线图
 * @family LineChart
 * @group 交互与探索
 * @scenarios 缩放, 框选, 放大区间, zoom
 * @source Highlight And Zoom Line Chart
 *
 * 拖拽框选一段区间放大查看，并可一键还原。
 *
 * 要点：
 * - 三个图表事件配合一个状态对象：`onMouseDown` 记下起点，`onMouseMove` 在有起点时更新终点，`onMouseUp` 把选区换算成新的坐标轴量程。
 * - 起点和终点用的是 `e.activeLabel`，即当前类目在 X 轴上的值（这里是 `name`）。
 * - 拖拽过程中用 `<ReferenceArea x1 x2 />` 画出半透明选区，松手后清掉。
 * - 放大就是改 `domain`：X 轴 `domain={[left, right]}`，两个 Y 轴按选区内的最小 / 最大值加减留白。所有轴都加了 `allowDataOverflow`，否则量程会被数据自动撑开，等于没放大。
 * - “还原”按钮只是把状态重置回 `dataMin` / `dataMax`。
 * - `getAxisYDomain` 用 `name`（从 1 开始的序号）切片数据，空选区又是用真值判断的，所以 `name` 不能从 0 开始编号。
 */
import { useCallback, useState, type CSSProperties } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  Tooltip,
  XAxis,
  YAxis,
  type MouseHandlerDataParam,
} from 'recharts';

type Impressions = { name: number; cost: number; impression: number };

const impressionsData: Impressions[] = [
  { name: 1, cost: 4.11, impression: 100 },
  { name: 2, cost: 2.39, impression: 120 },
  { name: 3, cost: 1.37, impression: 150 },
  { name: 4, cost: 1.16, impression: 180 },
  { name: 5, cost: 2.29, impression: 200 },
  { name: 6, cost: 3, impression: 499 },
  { name: 7, cost: 0.53, impression: 50 },
  { name: 8, cost: 2.52, impression: 100 },
  { name: 9, cost: 1.79, impression: 200 },
  { name: 10, cost: 2.94, impression: 222 },
  { name: 11, cost: 4.3, impression: 210 },
  { name: 12, cost: 4.41, impression: 300 },
  { name: 13, cost: 2.1, impression: 50 },
  { name: 14, cost: 8, impression: 190 },
  { name: 15, cost: 0, impression: 300 },
  { name: 16, cost: 9, impression: 400 },
  { name: 17, cost: 3, impression: 200 },
  { name: 18, cost: 2, impression: 50 },
  { name: 19, cost: 3, impression: 100 },
  { name: 20, cost: 7, impression: 100 },
];

type ZoomAndHighlightState = {
  left: string | number;
  right: string | number;
  refAreaLeft: string | number | undefined;
  refAreaRight: string | number | undefined;
  top: string | number;
  bottom: string | number;
  top2: string | number;
  bottom2: string | number;
};

type AxisDomain = [string | number, string | number];

const initialState: ZoomAndHighlightState = {
  left: 'dataMin',
  right: 'dataMax',
  refAreaLeft: undefined,
  refAreaRight: undefined,
  top: 'dataMax+1',
  bottom: 'dataMin-1',
  top2: 'dataMax+20',
  bottom2: 'dataMin-20',
};

/** 选区（按下标 [from - 1, to) 切片）内某个字段的最小 / 最大值，各向外留 offset。 */
const getAxisYDomain = (
  from: string | number | undefined,
  to: string | number | undefined,
  ref: keyof Impressions,
  offset: number,
): AxisDomain => {
  if (from != null && to != null) {
    const refData = impressionsData.slice(Number(from) - 1, Number(to));
    const firstDatum = refData[0];
    if (firstDatum == null) {
      return [initialState.bottom, initialState.top];
    }
    let bottom = firstDatum[ref];
    let top = firstDatum[ref];
    refData.forEach(d => {
      if (d[ref] > top) top = d[ref];
      if (d[ref] < bottom) bottom = d[ref];
    });

    return [(bottom | 0) - offset, (top | 0) + offset];
  }
  return [initialState.bottom, initialState.top];
};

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

export default function LineHighlightZoom() {
  const [zoomGraph, setZoomGraph] = useState<ZoomAndHighlightState>(initialState);

  const zoom = useCallback(() => {
    setZoomGraph((prev: ZoomAndHighlightState): ZoomAndHighlightState => {
      let { refAreaLeft, refAreaRight } = prev;

      if (refAreaLeft === refAreaRight || !refAreaRight) {
        return {
          ...prev,
          refAreaLeft: undefined,
          refAreaRight: undefined,
        };
      }

      if (refAreaLeft && refAreaRight && refAreaLeft > refAreaRight)
        [refAreaLeft, refAreaRight] = [refAreaRight, refAreaLeft];

      const [bottom, top] = getAxisYDomain(refAreaLeft, refAreaRight, 'cost', 1);
      const [bottom2, top2] = getAxisYDomain(refAreaLeft, refAreaRight, 'impression', 50);

      return {
        ...prev,
        refAreaLeft: undefined,
        refAreaRight: undefined,
        left: refAreaLeft ?? initialState.left,
        right: refAreaRight ?? initialState.right,
        bottom,
        top,
        bottom2,
        top2,
      };
    });
  }, [setZoomGraph]);

  const zoomOut = useCallback(() => {
    setZoomGraph(initialState);
  }, [setZoomGraph]);

  const onMouseDown = useCallback(
    (e: MouseHandlerDataParam) => {
      setZoomGraph((prev: ZoomAndHighlightState): ZoomAndHighlightState => ({ ...prev, refAreaLeft: e.activeLabel }));
    },
    [setZoomGraph],
  );

  const onMouseMove = useCallback(
    (e: MouseHandlerDataParam) => {
      setZoomGraph(prev => {
        if (prev.refAreaLeft) {
          return { ...prev, refAreaRight: e.activeLabel };
        }
        return prev;
      });
    },
    [setZoomGraph],
  );

  const { refAreaLeft, refAreaRight, left, right, top, bottom, top2, bottom2 } = zoomGraph;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <div style={toolbarStyle}>
        <button type="button" style={buttonStyle} onClick={zoomOut}>
          还原
        </button>
      </div>
      <div style={{ flex: 1, minHeight: 0, userSelect: 'none' }}>
        <LineChart
          responsive
          data={impressionsData}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={zoom}
          style={{ width: '100%', height: '100%' }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis allowDataOverflow dataKey="name" domain={[left, right]} type="number" stroke="#52525b" />
          <YAxis allowDataOverflow domain={[bottom, top]} type="number" yAxisId="1" width="auto" stroke="#52525b" />
          <YAxis
            orientation="right"
            allowDataOverflow
            domain={[bottom2, top2]}
            type="number"
            yAxisId="2"
            width="auto"
            stroke="#52525b"
          />
          <Tooltip cursor={{ stroke: '#a8a29e' }} contentStyle={{ backgroundColor: '#fff', borderColor: '#d6d3d1' }} />
          <Line
            yAxisId="1"
            type="natural"
            dataKey="cost"
            stroke="#8884d8"
            animationDuration={300}
            dot={{ fill: '#fff' }}
            activeDot={{ stroke: '#fff' }}
          />
          <Line
            yAxisId="2"
            type="natural"
            dataKey="impression"
            stroke="#82ca9d"
            animationDuration={300}
            dot={{ fill: '#fff' }}
            activeDot={{ stroke: '#fff' }}
          />

          {refAreaLeft && refAreaRight ? (
            <ReferenceArea
              yAxisId="1"
              x1={refAreaLeft}
              x2={refAreaRight}
              strokeOpacity={0.3}
              stroke="#a8a29e"
              fill="#e7e5e4"
              fillOpacity={0.8}
            />
          ) : null}
        </LineChart>
      </div>
    </div>
  );
}
