// Captures console.error / console.warn plus uncaught errors so the self-test page can
// report them. Installed before anything renders; harmless in normal use.

type Level = 'error' | 'warn';

export type ConsoleLog = { level: Level; message: string; time: number };

declare global {
  interface Window {
    __CONSOLE__: ConsoleLog[];
  }
}

function describe(value: unknown): string {
  if (value instanceof Error) return `${value.message}\n${value.stack ?? ''}`;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

export function installConsoleCapture() {
  const log: ConsoleLog[] = [];
  window.__CONSOLE__ = log;

  for (const level of ['error', 'warn'] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      log.push({ level, message: args.map(describe).join(' '), time: performance.now() });
      original(...args);
    };
  }

  window.addEventListener('error', event => {
    log.push({ level: 'error', message: `window error: ${event.message} (${event.filename}:${event.lineno})`, time: performance.now() });
  });
  window.addEventListener('unhandledrejection', event => {
    log.push({ level: 'error', message: `unhandled rejection: ${describe(event.reason)}`, time: performance.now() });
  });
}

/** Maps a recipe id to the component name its file must export (PascalCase of the id). */
export function componentNameOf(id: string): string {
  return id
    .split('-')
    .map(part => (part ? part.charAt(0).toUpperCase() + part.slice(1) : part))
    .join('');
}

/**
 * Best-effort attribution of a console message to recipes.
 * React's own warnings carry a component stack ("at LineSimple (…)"), which names the
 * recipe component; other messages stay unattributed.
 */
export function attributeMessage(message: string, recipeIds: string[]): string[] {
  const names = new Map(recipeIds.map(id => [componentNameOf(id), id]));
  const found = new Set<string>();
  for (const match of message.matchAll(/\bat ([A-Z][A-Za-z0-9]*)/g)) {
    const id = names.get(match[1] ?? '');
    if (id) found.add(id);
  }
  return [...found];
}
