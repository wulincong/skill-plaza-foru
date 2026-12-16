// ?eval=1 renders the charts written by skill test runs (eval/case-*/Chart.tsx), so a
// selection made with the skill can be checked for actually working, not just looking right.
import { useEffect, Suspense, lazy, useMemo, type ComponentType } from 'react';
import { ChartErrorBoundary, renderErrors } from './ChartCard';

const SHAPE_SELECTOR = 'path, rect, circle, ellipse, line, polyline, polygon, text, image';

const cases = import.meta.glob<{ default: ComponentType }>('../eval/*/Chart.tsx');

declare global {
  interface Window {
    __EVAL__?: { done: boolean; total: number; results: { path: string; ok: boolean; w: number; h: number; shapes: number; error?: string }[]; console: { level: string; message: string }[] };
  }
}

/** Bounding box that covers both inputs. */
function union(a: DOMRect | null, b: DOMRect): DOMRect {
  if (!a) return b;
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  const right = Math.max(a.right, b.right);
  const bottom = Math.max(a.bottom, b.bottom);
  return new DOMRect(left, top, right - left, bottom - top);
}

function EvalCell({ path, load }: { path: string; load: () => Promise<{ default: ComponentType }> }) {
  const Chart = useMemo(() => lazy(load), [load]);
  return (
    <div className="selftest__cell" data-cell={path} style={{ height: 420 }}>
      <div className="selftest__label">{path}</div>
      <div className="selftest__stage" style={{ height: 398 }}>
        <ChartErrorBoundary id={path}>
          <Suspense fallback={<div className="chart-loading">loading</div>}>
            <Chart />
          </Suspense>
        </ChartErrorBoundary>
      </div>
    </div>
  );
}

export function EvalPage() {
  const entries = Object.entries(cases).sort(([a], [b]) => a.localeCompare(b));

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const results = entries.map(([path]) => {
        const cell = document.querySelector<HTMLElement>(`[data-cell="${path}"]`);
        // Measure across every svg in the cell: the first one may be a legend icon.
        const svgs = [...(cell?.querySelectorAll('svg') ?? [])];
        let box: DOMRect | null = null;
        for (const svg of svgs) box = union(box, svg.getBoundingClientRect());
        const error = renderErrors.find(entry => entry.id === path);
        const w = Math.round(box?.width ?? 0);
        const h = Math.round(box?.height ?? 0);
        return {
          path,
          ok: !error && svgs.length > 0 && w > 20 && h > 20,
          w,
          h,
          shapes: svgs.reduce((sum, svg) => sum + svg.querySelectorAll(SHAPE_SELECTOR).length, 0),
          error: error?.message.slice(0, 500),
        };
      });
      window.__EVAL__ = {
        done: true,
        total: entries.length,
        results,
        console: (window.__CONSOLE__ ?? []).map(entry => ({ level: entry.level, message: entry.message.slice(0, 600) })),
      };
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [entries]);

  return (
    <div className="selftest selftest--together">
      {entries.map(([path, load]) => (
        <EvalCell key={path} path={path} load={load} />
      ))}
    </div>
  );
}
