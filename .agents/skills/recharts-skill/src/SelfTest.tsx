// Self-test modes, used by automation to prove every recipe really renders.
//
//   ?selftest=1     mounts every recipe on one page (same situation as the gallery, minus lazy loading)
//   ?selftest=iso   mounts recipes one at a time, so console output can be attributed exactly
//
// Results are published on window.__SELFTEST__ as they come in.
import { Suspense, lazy, memo, useEffect, useRef, useState, type ComponentType, type LazyExoticComponent } from 'react';
import { isNativeAnimationRunning } from './animation-frame';
import { attributeMessage } from './console-capture';
import { ChartErrorBoundary, renderErrors } from './ChartCard';
import { RECIPES, type Recipe } from './recipes';

const SHAPE_SELECTOR = 'path, rect, circle, ellipse, line, polyline, polygon, text, image';

/** A chart that draws nothing but its frame is not a working recipe; even the tiny charts draw more than this. */
const MIN_SHAPES = 3;

export type ConsoleNote = { level: string; message: string };

export type CellResult = {
  id: string;
  ok: boolean;
  /** Size of the rendered SVG area (union of all svgs in the cell). */
  w: number;
  h: number;
  /** Number of drawable elements or text nodes across all svgs. */
  shapes: number;
  svgs: number;
  error?: string;
  console: ConsoleNote[];
};

export type SelfTestReport = {
  mode: 'together' | 'isolated';
  done: boolean;
  total: number;
  index: number;
  results: CellResult[];
  /** Console errors/warnings that could not be attributed to a single recipe. */
  unattributed: ConsoleNote[];
  /** Whether the browser was painting the tab during the run (false = the rAF fallback carried the animations). */
  nativeAnimationRunning: boolean;
};

declare global {
  interface Window {
    __SELFTEST__?: SelfTestReport;
  }
}

const lazyComponents = new Map<string, LazyExoticComponent<ComponentType>>();

function componentFor(recipe: Recipe) {
  let component = lazyComponents.get(recipe.id);
  if (!component) {
    component = lazy(recipe.load);
    lazyComponents.set(recipe.id, component);
  }
  return component;
}

const Cell = memo(function Cell({ recipe }: { recipe: Recipe }) {
  const Chart = componentFor(recipe);
  return (
    <div className="selftest__cell" data-cell={recipe.id} style={{ height: recipe.height }}>
      <div className="selftest__label">{recipe.id}</div>
      <div className="selftest__stage" style={{ height: recipe.height - 22 }}>
        <ChartErrorBoundary id={recipe.id}>
          <Suspense fallback={<div className="chart-loading">loading</div>}>
            <Chart />
          </Suspense>
        </ChartErrorBoundary>
      </div>
    </div>
  );
});

function measure(recipe: Recipe): CellResult {
  const cell = document.querySelector<HTMLElement>(`[data-cell="${recipe.id}"]`);
  const svgs = cell ? [...cell.querySelectorAll('svg')] : [];
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const svg of svgs) {
    const rect = svg.getBoundingClientRect();
    left = Math.min(left, rect.left);
    top = Math.min(top, rect.top);
    right = Math.max(right, rect.right);
    bottom = Math.max(bottom, rect.bottom);
  }
  const w = svgs.length ? Math.round(right - left) : 0;
  const h = svgs.length ? Math.round(bottom - top) : 0;
  const shapes = svgs.reduce((sum, svg) => sum + svg.querySelectorAll(SHAPE_SELECTOR).length, 0);
  const error = renderErrors.find(entry => entry.id === recipe.id);
  return {
    id: recipe.id,
    ok: !error && svgs.length > 0 && shapes >= MIN_SHAPES && w > 20 && h > 20,
    w,
    h,
    shapes,
    svgs: svgs.length,
    error: error?.message.slice(0, 500),
    console: [],
  };
}

function consoleSince(start: number): ConsoleNote[] {
  return (window.__CONSOLE__ ?? []).slice(start).map(entry => ({ level: entry.level, message: entry.message.slice(0, 600) }));
}

function publish(recipes: Recipe[], report: Omit<SelfTestReport, 'total' | 'nativeAnimationRunning'>) {
  window.__SELFTEST__ = { ...report, total: recipes.length, nativeAnimationRunning: isNativeAnimationRunning() };
}

/** Count of svg elements and drawable elements in one cell: a cheap fingerprint of what is on screen. */
function cellFingerprint(id: string): () => string {
  return () => {
    const cell = document.querySelector(`[data-cell="${id}"]`);
    return `${cell?.querySelectorAll('svg').length ?? 0}/${cell?.querySelectorAll(SHAPE_SELECTOR).length ?? 0}`;
  };
}

/** Count of drawable elements per cell, keyed by recipe id: a cheap fingerprint of what is on screen. */
function shapeFingerprint(recipes: Recipe[]): string {
  return recipes.map(recipe => cellFingerprint(recipe.id)()).join('|');
}

/**
 * Resolves once the rendered content has stopped changing.
 *
 * Entrance animations are driven by requestAnimationFrame, which browsers pause in background
 * tabs; a pie measured too early shows no sectors at all. Waiting for a stable fingerprint
 * (rather than a fixed delay) keeps the measurement honest either way.
 */
function waitForStableContent(fingerprint: () => string, minWaitMs: number, maxWaitMs: number): Promise<void> {
  return new Promise(resolve => {
    const started = performance.now();
    let last = fingerprint();
    let stablePolls = 0;
    const poll = () => {
      const current = fingerprint();
      stablePolls = current === last ? stablePolls + 1 : 0;
      last = current;
      const elapsed = performance.now() - started;
      if ((stablePolls >= 3 && elapsed >= minWaitMs) || elapsed >= maxWaitMs) {
        resolve();
        return;
      }
      window.setTimeout(poll, 300);
    };
    window.setTimeout(poll, 300);
  });
}

/** All recipes at once, in a contact-sheet grid. */
function TogetherMode({ recipes }: { recipes: Recipe[] }) {
  const [mounted, setMounted] = useState(0);
  const [settled, setSettled] = useState(false);

  // Mount in small batches so 100+ charts do not block first paint.
  useEffect(() => {
    if (mounted >= recipes.length) return;
    const timer = window.setTimeout(() => setMounted(count => Math.min(count + 6, recipes.length)), 80);
    return () => window.clearTimeout(timer);
  }, [mounted, recipes]);

  // Once everything is in, wait for the entrance animations to finish before measuring.
  useEffect(() => {
    publish(recipes, { mode: 'together', done: false, index: mounted, results: [], unattributed: [] });
    if (mounted < recipes.length) return;
    let cancelled = false;
    waitForStableContent(() => shapeFingerprint(recipes), 4000, 20000).then(() => {
      if (!cancelled) setSettled(true);
    });
    return () => {
      cancelled = true;
    };
  }, [mounted, recipes]);

  useEffect(() => {
    if (!settled) return;
    const results = recipes.map(measure);
    const unattributed: ConsoleNote[] = [];
    for (const entry of consoleSince(0)) {
      const owners = attributeMessage(entry.message, recipes.map(recipe => recipe.id));
      if (owners.length === 0) unattributed.push({ level: entry.level, message: entry.message.slice(0, 600) });
      for (const owner of owners) {
        results.find(item => item.id === owner)?.console.push({ level: entry.level, message: entry.message.slice(0, 600) });
      }
    }
    publish(recipes, { mode: 'together', done: true, index: recipes.length, results, unattributed });
  }, [settled, recipes]);

  return (
    <div className="selftest selftest--together">
      {recipes.slice(0, mounted).map(recipe => (
        <Cell key={recipe.id} recipe={recipe} />
      ))}
    </div>
  );
}

type Pending = { recipe: Recipe; start: number; measured?: CellResult };

/** One recipe at a time: mount, settle, measure, unmount, attribute its console output. */
function IsolatedMode({ recipes }: { recipes: Recipe[] }) {
  const [index, setIndex] = useState(0);
  const pending = useRef<Pending | null>(null);
  const results = useRef<CellResult[]>([]);
  const firstStart = useRef<number | null>(null);

  useEffect(() => {
    // A recipe only has `measured` once it is done, right before the index advances. Reading it
    // here (after React unmounted the cell and ran its cleanups) attributes mount, effect and
    // cleanup output to that recipe. A StrictMode re-run of this effect finds no `measured`.
    const previous = pending.current;
    if (previous?.measured) {
      results.current.push({ ...previous.measured, console: consoleSince(previous.start) });
    }
    pending.current = null;

    const recipe = recipes[index];
    const unattributed = firstStart.current === null ? consoleSince(0) : [];
    if (!recipe) {
      publish(recipes, { mode: 'isolated', done: true, index, results: results.current, unattributed });
      return;
    }

    const start = (window.__CONSOLE__ ?? []).length;
    if (firstStart.current === null) firstStart.current = start;
    const current: Pending = { recipe, start };
    pending.current = current;
    publish(recipes, { mode: 'isolated', done: false, index, results: results.current, unattributed });

    let cancelled = false;
    let timer = 0;
    const tick = () => {
      const cell = document.querySelector(`[data-cell="${recipe.id}"]`);
      const ready = cell && (cell.querySelector('svg') || cell.querySelector('[role="alert"]'));
      if (!ready) {
        timer = window.setTimeout(tick, 60);
        return;
      }
      // Mounted: let its entrance animation play out, then measure while it is still on screen.
      waitForStableContent(cellFingerprint(recipe.id), 900, 5000).then(() => {
        if (cancelled) return;
        current.measured = measure(recipe);
        setIndex(value => value + 1);
      });
    };
    timer = window.setTimeout(tick, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [index, recipes]);

  const recipe = recipes[index];
  return <div className="selftest selftest--isolated">{recipe ? <Cell key={recipe.id} recipe={recipe} /> : null}</div>;
}

/**
 * @param only recipe ids to test; all recipes when omitted (`?only=a,b` re-tests a subset).
 */
export function SelfTest({ isolated, only }: { isolated: boolean; only: string[] }) {
  const recipes = only.length > 0 ? RECIPES.filter(recipe => only.includes(recipe.id)) : RECIPES;
  return isolated ? <IsolatedMode recipes={recipes} /> : <TogetherMode recipes={recipes} />;
}
