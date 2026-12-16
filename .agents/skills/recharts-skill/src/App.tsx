import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChartCard } from './ChartCard';
import { GROUPS, RECIPES, SECTIONS, matchesQuery, type Recipe } from './recipes';
import { useInView } from './useInView';

type SectionBlock = { id: string; name: string; label: string; blurb: string; recipes: Recipe[] };

/** Grid item: mounts the chart only when it approaches the viewport. */
function CardSlot({ recipe, onPickScenario }: { recipe: Recipe; onPickScenario: (scenario: string) => void }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const [expanded, setExpanded] = useState(false);
  return (
    <div ref={ref} className={`card-slot${expanded ? ' card-slot--expanded' : ''}`}>
      <ChartCard
        recipe={recipe}
        active={inView}
        onPickScenario={onPickScenario}
        expanded={expanded}
        onToggleExpanded={() => setExpanded(value => !value)}
      />
    </div>
  );
}

export function Gallery() {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const visible = useMemo(
    () => RECIPES.filter(recipe => (!group || recipe.header.group === group) && matchesQuery(recipe, query)),
    [group, query],
  );

  const blocks: SectionBlock[] = SECTIONS.map(section => ({
    id: `section-${section.prefix}`,
    name: section.name,
    label: section.label,
    blurb: section.blurb,
    recipes: visible.filter(recipe => recipe.section === section),
  })).filter(block => block.recipes.length > 0);

  const officialCount = useMemo(() => RECIPES.filter(r => !r.header.source.includes('补充')).length, []);

  // Scroll-spy: the current section is the last one whose heading has passed a line 30% down
  // the viewport. (An intersection band would also catch the tail of the previous section.)
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-section]'));
    if (targets.length === 0) return;
    const update = () => {
      const anchor = window.innerHeight * 0.3;
      let current: string | null = null;
      for (const target of targets) {
        if (target.getBoundingClientRect().top > anchor) break;
        current = target.id;
      }
      setActiveSection(current ?? targets[0]?.id ?? null);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [blocks.map(block => block.id).join('|')]);

  // "/" focuses the search box, Escape clears it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (event.key === '/' && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === 'Escape' && typing) {
        setQuery('');
        searchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const pickScenario = useCallback((scenario: string) => {
    setQuery(scenario);
    setGroup(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const jumpTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToTop = () => {
    setQuery('');
    setGroup(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filtered = query.trim() !== '' || group !== null;

  return (
    <>
      <header className="topbar">
        <button type="button" className="brand" onClick={scrollToTop} title="清除筛选并回到顶部">
          <span className="brand__mark" aria-hidden="true">
            ▤
          </span>
          <span className="brand__text">
            <strong>Recharts 图表选型手册</strong>
            <small>recharts-skill · 全部配方可运行效果</small>
          </span>
        </button>
        <div className="search">
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="搜索场景关键词、配方名、官方示例名…（按 / 聚焦）"
            aria-label="搜索配方"
          />
          {query && (
            <button type="button" className="search__clear" onClick={() => setQuery('')} aria-label="清除搜索">
              ×
            </button>
          )}
        </div>
        <div className="topbar__count">
          <strong>{visible.length}</strong> / {RECIPES.length} 个配方
        </div>
      </header>

      <div className="layout">
        <nav className="sidenav" aria-label="图表家族">
          <div className="sidenav__title">图表家族</div>
          <ul>
            {blocks.map(block => (
              <li key={block.id}>
                <button
                  type="button"
                  className={`sidenav__item${activeSection === block.id ? ' is-active' : ''}`}
                  onClick={() => jumpTo(block.id)}
                >
                  <span>{block.label}</span>
                  <small>{block.name}</small>
                  <b>{block.recipes.length}</b>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className="content">
          <section className="intro">
            <h1>把 Recharts 官方示例蒸馏成 {RECIPES.length} 个按场景检索的配方</h1>
            <p>
              每张卡片就是 skill 里一个配方文件（<code>recharts-skill/references/recipes/*.tsx</code>），卡片上的关键词正是 skill
              用来做选型的场景关键词。其中 {officialCount} 个蒸馏自 Recharts 官方示例，{RECIPES.length - officialCount}{' '}
              个是为常见场景补齐的基础配方（标有「补充配方」）。
            </p>
            <p className="intro__hint">
              点场景关键词或下面的分组即可筛选；卡片里的「要点」是智能体读到的使用说明，「代码」是可直接复制的完整文件。
              要脱离 Vite、在纯 HTML 页面里用这些配方时，见技能的 <code>references/standalone-html.md</code>：一条命令打包成双击即开的单文件，或使用免构建模板。
            </p>
          </section>

          <section className="groups" aria-label="按场景分组筛选">
            <div className="groups__title">场景分组</div>
            <div className="groups__chips">
              <button
                type="button"
                className={`group${group === null ? ' is-active' : ''}`}
                onClick={() => setGroup(null)}
                aria-pressed={group === null}
              >
                全部 <b>{RECIPES.length}</b>
              </button>
              {GROUPS.map(name => {
                const count = RECIPES.filter(recipe => recipe.header.group === name).length;
                return (
                  <button
                    key={name}
                    type="button"
                    className={`group${group === name ? ' is-active' : ''}`}
                    onClick={() => setGroup(current => (current === name ? null : name))}
                    aria-pressed={group === name}
                  >
                    {name} <b>{count}</b>
                  </button>
                );
              })}
            </div>
          </section>

          {blocks.length === 0 && (
            <div className="empty">
              <p>没有匹配「{query}」的配方。</p>
              <button type="button" onClick={scrollToTop}>
                清除筛选
              </button>
            </div>
          )}

          {filtered && blocks.length > 0 && (
            <p className="result-note">
              筛选结果 {visible.length} 个，分布在 {blocks.length} 个家族：
              {blocks.map(block => `${block.label} ${block.recipes.length}`).join(' · ')}
            </p>
          )}

          {blocks.map(block => (
            <section key={block.id} id={block.id} className="family" data-section>
              <h2>
                {block.name}
                <small>{block.label}</small>
                <span className="family__count">{block.recipes.length}</span>
              </h2>
              <p className="family__blurb">{block.blurb}</p>
              <div className="grid">
                {block.recipes.map(recipe => (
                  <CardSlot key={recipe.id} recipe={recipe} onPickScenario={pickScenario} />
                ))}
              </div>
            </section>
          ))}
        </main>
      </div>
    </>
  );
}
