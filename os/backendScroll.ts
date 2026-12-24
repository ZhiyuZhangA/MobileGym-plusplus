/** Scroll positions belong to history entries, including repeated visits to the same route. */
type Positions = Record<string, { x: number; y: number }>;
export type ScrollState = { scroll: Positions; back_scroll: Record<string, Positions> };
type Entry = { path: string; positions: Positions };
type History = { entries: Entry[]; pending?: Promise<void>; error?: Error };
const histories = new Map<string, History>();
const prefix = 'activity-container-';
let timer: number | undefined;
let lastScroll = -Infinity;

function root(id: string) {
  return document.getElementById(prefix + id);
}

// Named regions survive layout changes. Other scrollable elements use a path within the activity.
function keyOf(el: HTMLElement, host: HTMLElement) {
  const name = el.dataset.scrollContainer;
  if (name) return name;
  const path = [];
  for (let node = el; node !== host && node.parentElement; node = node.parentElement) {
    path.unshift(Array.prototype.indexOf.call(node.parentElement.children, node));
  }
  return '@' + path.join('.');
}

function regions(host: HTMLElement) {
  const result = new Map<string, HTMLElement>();
  for (const el of host.querySelectorAll<HTMLElement>('[data-scroll-container], [class*="overflow-"], [style*="overflow"]')) {
    // Wheel pickers restore their offsets from the selected value, including the wrap prefix.
    if (el.dataset.scrollManaged === 'value') continue;
    // Persistent tab layouts keep several "main" containers mounted, only one is visible.
    if ((el.dataset.scrollContainer || el.scrollLeft || el.scrollTop) && el.getClientRects().length) {
      result.set(keyOf(el, host), el);
    }
  }
  return result;
}

function findRegion(host: HTMLElement, key: string, named: Map<string, HTMLElement>) {
  if (!key.startsWith('@')) return named.get(key);
  let node: Element | undefined = host;
  for (const index of key.slice(1).split('.')) node = node?.children[Number(index)];
  return node instanceof HTMLElement ? node : undefined;
}

function sample(id: string) {
  const history = histories.get(id);
  const host = root(id);
  if (!host || !host.getClientRects().length || !history || history.pending || history.error) return;
  const entry = history.entries[history.entries.length - 1];
  const elements = regions(host);
  const next: Positions = {};
  for (const key of new Set([...Object.keys(entry.positions), ...elements.keys()])) {
    const el = findRegion(host, key, elements);
    if (!el || !el.getClientRects().length) continue;
    if (el.scrollLeft || el.scrollTop || key in entry.positions) {
      next[key] = { x: el.scrollLeft, y: el.scrollTop };
    }
  }
  entry.positions = next;
}

export function listenForScroll(report: () => void) {
  document.addEventListener('scroll', event => {
    const el = event.target;
    if (!(el instanceof HTMLElement) || el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el.dataset.scrollManaged === 'value') return;
    const host = el.closest<HTMLElement>('[id^="activity-container-"]');
    if (!host) return;
    const id = host.id.slice(prefix.length);
    const history = histories.get(id);
    if (!history || history.pending || history.error) return;
    lastScroll = performance.now();
    const entry = history.entries[history.entries.length - 1];
    entry.positions[keyOf(el, host)] = { x: el.scrollLeft, y: el.scrollTop };
    clearTimeout(timer);
    timer = window.setTimeout(report, 100);
  }, true);
}

export function scrollState(id: string): ScrollState {
  const entries = histories.get(id)?.entries ?? [];
  const back_scroll: Record<string, Positions> = {};
  entries.slice(0, -1).forEach(({positions}, i) => {
    if (Object.keys(positions).length) back_scroll[i] = positions;
  });
  return { scroll: entries.at(-1)?.positions ?? {}, back_scroll };
}

const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

export async function waitForScrollEnd() {
  // A swipe can keep moving after pointer-up. Require a quiet period before a step.
  const deadline = performance.now() + 1500;
  while (performance.now() - lastScroll < 80 && performance.now() < deadline) await frame();
}

async function restore(id: string, history: History, positions: Positions) {
  // Wait for mounted effects (e.g. chat's automatic jump to the last message)
  // and for lazy content to grow enough to reach the requested offset.
  const deadline = performance.now() + 4000;
  let stable = 0;
  let missing = '';
  do {
    await frame();
    if (histories.get(id) !== history) return;
    const host = root(id);
    if (!host) continue;
    const elements = regions(host);
    missing = '';
    for (const [key, {x, y}] of Object.entries(positions)) {
      const el = findRegion(host, key, elements);
      if (!el || !el.getClientRects().length) { missing = key; continue; }
      if (Math.abs(el.scrollLeft - x) > 0.5 || Math.abs(el.scrollTop - y) > 0.5) {
        el.scrollTo({left: x, top: y, behavior: 'instant'});
        missing = key;
      }
    }
    stable = missing ? 0 : stable + 1;
    if (stable >= 2) return;
  } while (performance.now() < deadline);
  history.error = new Error('Could not restore scroll position: ' + (missing || id));
}

export function enterRoute(id: string, paths: string[], saved?: Partial<ScrollState>) {
  const previous = histories.get(id);
  if (!saved && previous?.entries.length === paths.length &&
      previous.entries.every((entry, i) => entry.path === paths[i])) return;
  let reuse = !saved;
  const entries = paths.map((path, i) => {
    const old = previous?.entries[i];
    if (reuse && old?.path === path) return old;
    reuse = false;
    const positions = i === paths.length - 1 ? saved?.scroll : saved?.back_scroll?.[i];
    return { path, positions: positions ?? {} };
  });
  const history: History = { entries };
  histories.set(id, history);
  const positions = entries[entries.length - 1].positions;
  if (Object.keys(positions).length) {
    history.pending = restore(id, history, positions).finally(() => { history.pending = undefined; });
  }
}

export async function settleScroll(id: string) {
  const history = histories.get(id);
  if (!history) return;
  await history.pending;
  if (history.error) throw history.error;
  sample(id);
}

export function removeClosedActivities(ids: Set<string>) {
  for (const id of histories.keys()) if (!ids.has(id)) histories.delete(id);
}
