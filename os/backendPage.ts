import { callBackend, writeBackend } from './backendClient';
import { initFileSystem } from './FileSystemService';
import { TaskManager } from './TaskManager';
import { ClipboardService } from './ClipboardService';
import { deliverResult } from './hooks/useActivityResult';
import { getActiveTask, getTaskTopActivity } from './taskUtils';
import { restoreSystem, resumeClock, supportsPosition, captureClock } from './backendSystem';
import { enterRoute, listenForScroll, scrollState, settleScroll, waitForScrollEnd, removeClosedActivities, type ScrollState } from './backendScroll';
import type { IntentPayload } from './types/manifest';

export type DescribePage = (route: string, state: Record<string, unknown>) => {
  navigation: { page: string; panel?: string | null; selection?: Record<string, unknown> };
  object?: { type: string; identity: Record<string, unknown>; field?: string; parents?: object[] };
};
let supportsContext = false;

/**
 * 一个打开的页面。id 是它在栈里的位置;state 是页面上还没提交的内容(usePageState);
 * intent 是打开它的 App 传给它的数据;forResult 表示下面的页面在等它的结果
 */
type Page = Partial<ScrollState> & {
  id: string;
  app: string;
  route: string;
  state: Record<string, unknown>;
  intent: IntentPayload | null;
  forResult: boolean;
  context?: ReturnType<DescribePage> | null;
};

/** 后端已知的页面栈(JSON);undefined 表示现在不上报(还没恢复完) */
let reported: string | undefined;
// $backStack lives in Page.state so existing phone servers can round-trip it.
// It contains the routes below the current one, never the forward history.
const routes = new Map<string, {
  route: string; backStack: string[]; describe?: DescribePage; isCurrent?: () => boolean;
}>();
/** 每个打开的页面上还没提交的内容,按 activityId */
const pageStates = new Map<string, Record<string, unknown>>();
/** 从后端恢复的页面内容;页面在记录的路径上打开时取用,离开该路径后作废 */
const restored = new Map<string, {
  positions: Partial<ScrollState>;
  route: string;
  state: Record<string, unknown>;
  initialRoute: string;
  started: boolean;
  reached: boolean;
}>();
let reportQueued = false;

/** 页面恢复完成;harness 通过 __SIM__.waitForData 等它,免得截到恢复前的画面 */
export let pageRestored: Promise<void> = Promise.resolve();

/** 前台任务的页面栈,从下到上;最上面是屏幕上的页面(如淘宝打开的支付宝收银台),桌面是空的 */
export function getPages(): Page[] {
  const tasks = TaskManager.getState();
  const stack = getActiveTask(tasks)?.stack ?? [];
  removeClosedActivities(new Set(tasks.tasks.flatMap(task => task.stack.map(a => a.activityId))));
  return stack.map((activity, index) => {
    const { activityId } = activity;
    const current = routes.get(activityId);
    const state = { ...pageStates.get(activityId) };
    if (current) state.$backStack = current.backStack;
    const route = current?.route ?? activity.initialRoute;
    const context = current?.describe?.(route, state);
    return {
      id: String(index),
      app: activity.appId,
      route,
      ...(supportsPosition() && scrollState(activityId)),
      ...(supportsContext && { context: context ?? null }),
      state: sortKeys(state),
      intent: activity.intent ?? null,
      forResult: activity.requestCode != null,
    };
  });
}

/** 按名字排序:同一个页面上几个组件挂载的先后不一样时(如恢复时),发给后端的内容仍然一样 */
function sortKeys(state: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(state).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** 页面栈变了就立刻告诉后端;同一刻的多处变化(换页时路径和页面内容一起变)合成一次 */
export function reportPages(): void {
  if (reportQueued) return;
  reportQueued = true;
  queueMicrotask(() => {
    reportQueued = false;
    if (reported === undefined) return;
    const pages = getPages();
    if (JSON.stringify(pages) === reported) return;
    reported = JSON.stringify(pages);
    writeBackend('pages', pages);
  });
}

/** Wait for the OS launch route (including an incoming intent) before rebuilding history. */
export function takeInitialHistory(
  activityId: string, route: string, legacyStack?: (route: string) => string[] | undefined,
): string[] | undefined {
  const saved = restored.get(activityId);
  if (!saved || saved.started || route !== saved.initialRoute) return;
  saved.started = true;
  const stack = saved.state.$backStack ?? legacyStack?.(saved.route)
    ?? (saved.route === route ? [] : [route]);
  if (!Array.isArray(stack) || !stack.every(path => typeof path === 'string' && path.startsWith('/'))) {
    throw new Error('Invalid snapshot back stack');
  }
  if (!stack.length && saved.route === route) return;
  return [...stack, saved.route];
}

export function getActivityRoute(activityId: string): string | undefined {
  return routes.get(activityId)?.route;
}

export function setRoute(activityId: string, route: string, backStack: string[], describe?: DescribePage,
                         isCurrent?: () => boolean): void {
  routes.set(activityId, { route, backStack, describe, isCurrent });
  if (expectedReturn?.activityId === activityId && expectedReturn.route === route) expectedReturn = undefined;
  const saved = restored.get(activityId);
  if (supportsPosition()) {
    const initial = saved?.started && !saved.reached && route === saved.route;
    enterRoute(activityId, [...backStack, route], initial ? saved.positions : undefined);
  }
  if (saved?.started && route === saved.route) saved.reached = true;
  else if (saved?.reached) restored.delete(activityId);
  reportPages();
}

/** usePageState 的值变了时调用 */
export function setPageState(activityId: string, name: string, value: unknown): void {
  pageStates.set(activityId, { ...pageStates.get(activityId), [name]: value });
  reportPages();
}

/** usePageState 所在的组件卸载时调用 */
export function clearPageState(activityId: string, name: string): void {
  const { [name]: _removed, ...rest } = pageStates.get(activityId) ?? {};
  pageStates.set(activityId, rest);
  reportPages();
}

/** 从后端恢复的值;没有则是 undefined */
export function getRestoredPageState(activityId: string, route: string, name: string): unknown {
  const saved = restored.get(activityId);
  return saved?.route === route ? saved.state[name] : undefined;
}

/** Hydrating a detail page must not create a new visit (even across a change of local day). */
export function isRestoringPage(activityId: string): boolean {
  return restored.has(activityId) && reported === undefined;
}

/** 记下刚打开的这个页面(栈顶)要恢复的内容;返回它的 activityId */
function restoreState(page: Page): string {
  const activity = getTaskTopActivity(getActiveTask(TaskManager.getState()));
  if (!activity) throw new Error(`Page did not open: ${page.app} ${page.route}`);
  restored.set(activity.activityId, {
    positions: page,
    route: page.route, state: page.state, initialRoute: activity.initialRoute, started: false, reached: false,
  });
  return activity.activityId;
}

/** 开机后恢复前台任务和每个 Activity 的应用内返回栈,然后开始上报。 */
export async function prepareSystem(): Promise<void> {
  supportsContext = !!(await restoreSystem(ClipboardService));
  if (supportsPosition()) listenForScroll(reportPages);
}

// The activity result callback can enqueue React navigation after the activity pop.
// Do not publish that intermediate screen as the end of the payment step.
let expectedReturn: { activityId: string; route: string } | undefined;
export function expectReturnRoute(activityId: string, route: string) {
  if (supportsPosition()) expectedReturn = { activityId, route };
}

/** Flush the final position even when record/snapshot beats the scroll debounce. */
export async function flushSnapshot(includeClock: boolean): Promise<void> {
  if (!supportsPosition()) return;
  await pageRestored;
  const expected = expectedReturn;
  if (expected) {
    const deadline = performance.now() + 5000;
    while (expectedReturn === expected && routes.get(expected.activityId)?.route !== expected.route) {
      if (performance.now() >= deadline) {
        expectedReturn = undefined;
        throw new Error('Activity did not return to ' + expected.route);
      }
      await new Promise(resolve => setTimeout(resolve, 16));
    }
    if (expectedReturn === expected) expectedReturn = undefined;
  }
  await waitForScrollEnd();
  // Don't record a stale page while a navigation transition is still rendering.
  const deadline = performance.now() + 5000;
  for (;;) {
    const top = getTaskTopActivity(getActiveTask(TaskManager.getState()));
    const current = top && routes.get(top.activityId);
    if (!current?.isCurrent || current.isCurrent()) break;
    if (performance.now() >= deadline) throw new Error('Navigation did not settle after ' + current.route);
    await new Promise<void>(done => requestAnimationFrame(() => done()));
  }
  const stack = getActiveTask(TaskManager.getState())?.stack ?? [];
  await Promise.all(stack.map(a => settleScroll(a.activityId)));
  reportPages();
  if (includeClock) captureClock();
}

export function restorePages(): Promise<void> {
  pageRestored = openStoredPages();
  return pageRestored;
}

async function openStoredPages(): Promise<void> {
  const pages: Page[] = await callBackend('GET', 'pages');
  const [bottom, ...above] = pages;
  if (bottom) {
    // 页面上可能有手机里的文件(如评价里选的图):文件系统就绪后再打开页面
    await initFileSystem().catch(console.error);
    TaskManager.launchRootApp(bottom.app);
    const activityId = restoreState(bottom);
    await routeReached(activityId, bottom.route);
  }
  let below = bottom;
  for (const page of above) {
    if (!page.forResult || !page.intent) break; // 目前只恢复等结果的页面(如收银台)
    await openOnTop(page, page.intent, below.app);
    below = page;
  }
  // 页面都到位了才开始上报;和记录的不一样(有页面没能恢复)就会马上报上去
  TaskManager.subscribe(reportPages);
  reported = JSON.stringify(pages);
  reportPages();
  resumeClock();
}

/** 重新打开盖在 callerApp 上面的页面;它的结果交给 callerApp 登记的处理函数(useActivityResult) */
async function openOnTop(page: Page, intent: IntentPayload, callerApp: string): Promise<void> {
  const opened = window.__OS__?.startActivityForResult(page.app, intent, (result) =>
    deliverResult(callerApp, intent, result),
  );
  const activity = getTaskTopActivity(getActiveTask(TaskManager.getState()));
  if (!opened || !activity) throw new Error(`Page did not open: ${page.app} ${page.route}`);
  restoreState(page);
  await routeReached(activity.activityId, page.route);
}

/** 等某个页面走到指定路径(最多 60 秒) */
async function routeReached(activityId: string, route: string): Promise<void> {
  for (let tries = 0; !restored.get(activityId)?.reached; tries += 1) {
    if (tries >= 1200) throw new Error(`Page did not reach ${route}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  await settleScroll(activityId);
}
