import { Component, Suspense, lazy, memo, useState, type ComponentType, type ErrorInfo, type LazyExoticComponent, type ReactNode } from 'react';
import { MarkdownLite, splitSummary } from './markdown-lite';
import type { Recipe } from './recipes';

const lazyCache = new Map<string, LazyExoticComponent<ComponentType>>();

function recipeComponent(recipe: Recipe) {
  let component = lazyCache.get(recipe.id);
  if (!component) {
    component = lazy(recipe.load);
    lazyCache.set(recipe.id, component);
  }
  return component;
}

/** Render failures, kept in a module registry so the self-test page can report them. */
export const renderErrors: { id: string; message: string }[] = [];

/** One failing recipe must not take the whole gallery down. */
export class ChartErrorBoundary extends Component<{ id: string; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    renderErrors.push({ id: this.props.id, message: `${error.message}\n${info.componentStack ?? ''}`.slice(0, 2000) });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="chart-error" role="alert">
          渲染失败：{this.state.error.message}
        </div>
      );
    }
    return this.props.children;
  }
}

export const ChartStage = memo(function ChartStage({ recipe }: { recipe: Recipe }) {
  const Chart = recipeComponent(recipe);
  return (
    <ChartErrorBoundary id={recipe.id}>
      <Suspense fallback={<div className="chart-loading">加载中…</div>}>
        <Chart />
      </Suspense>
    </ChartErrorBoundary>
  );
});

type Props = {
  recipe: Recipe;
  /** Whether the card is close enough to the viewport to mount its chart. */
  active: boolean;
  /** Expanded cards span the whole grid row and get a taller chart box. */
  expanded: boolean;
  onToggleExpanded: () => void;
  onPickScenario: (scenario: string) => void;
};

export function ChartCard({ recipe, active, expanded, onToggleExpanded, onPickScenario }: Props) {
  const [copied, setCopied] = useState(false);
  const { rest } = splitSummary(recipe.header.description);
  const supplementary = recipe.header.source.includes('补充');

  const copySource = async () => {
    try {
      await navigator.clipboard.writeText(recipe.source);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className={`card${expanded ? ' card--expanded' : ''}`} id={`recipe-${recipe.id}`} data-recipe={recipe.id}>
      <header className="card__head">
        <div className="card__title">
          <h3>{recipe.header.title}</h3>
          <code className="card__id">{recipe.id}</code>
        </div>
        <p className="card__source">
          {supplementary ? <span className="badge badge--supplement">补充配方</span> : <span className="badge">官方示例</span>}
          <span>{recipe.header.source}</span>
          <span className="card__family">{recipe.header.family}</span>
        </p>
      </header>

      <ul className="chips" aria-label="场景关键词">
        {recipe.header.scenarios.map(scenario => (
          <li key={scenario}>
            <button type="button" className="chip" onClick={() => onPickScenario(scenario)} title={`按「${scenario}」筛选`}>
              {scenario}
            </button>
          </li>
        ))}
      </ul>

      <div className="chart-box" style={{ height: expanded ? Math.round(recipe.height * 1.6) : recipe.height }}>
        {active ? <ChartStage recipe={recipe} /> : <div className="chart-loading">滚动到附近后加载</div>}
      </div>

      <div className="card__summary">
        <MarkdownLite text={recipe.header.summary} />
      </div>

      {rest && (
        <details className="card__details">
          <summary>要点</summary>
          <div className="prose">
            <MarkdownLite text={rest} />
          </div>
        </details>
      )}

      <details className="card__details">
        <summary>代码</summary>
        <div className="code">
          <div className="code__bar">
            <span>{recipe.source.split('\n').length} 行</span>
            <button type="button" onClick={copySource}>
              {copied ? '已复制' : '复制'}
            </button>
          </div>
          <pre>
            <code>{recipe.source}</code>
          </pre>
        </div>
      </details>

      <div className="card__actions">
        <button type="button" className="link-button" onClick={onToggleExpanded}>
          {expanded ? '还原大小' : '放大'}
        </button>
      </div>
    </article>
  );
}
