import { applyAlipayState, readAlipayState } from '../apps/Alipay/backend';
import { applyDidaState, readDidaState, didaDrafts } from '../apps/Dida/backend';
import { applyCalendarState, readCalendarState, calendarDrafts } from '../system/Calendar/backend';
import { applyTaobaoState, readTaobaoState } from '../apps/Taobao/backend';
import { applyRedBookState, readRedBookState, refreshDrafts, reportRedBookCommit } from '../apps/RedBook/backend';
import { refreshTaobaoDrafts, reportTaobaoCommit } from '../apps/Taobao/working';
import { backendWritten, callBackend, writeBackend } from './backendClient';
import { getStore } from './createAppStore';

/** 已接入后端的 App:apply 把后端的状态写入 store,read 从 store 读出要交给后端的状态 */
const APPS = new Map<string, {
  apply: typeof applyAlipayState | typeof applyTaobaoState | typeof applyRedBookState | typeof applyDidaState | typeof applyCalendarState;
  read: typeof readAlipayState | typeof readTaobaoState | typeof readRedBookState | typeof readDidaState | typeof readCalendarState;
  loadDrafts?: typeof refreshTaobaoDrafts;
  reportCommit?: () => boolean;
}>([
  ['alipay', { apply: applyAlipayState, read: readAlipayState }],
  ['calendar', { apply: applyCalendarState, read: readCalendarState, loadDrafts: calendarDrafts.refreshDrafts,
    reportCommit: () => calendarDrafts.reportCommit(readCalendarState()) }],
  ['dida', { apply: applyDidaState, read: readDidaState, loadDrafts: didaDrafts.refreshDrafts,
    reportCommit: () => didaDrafts.reportCommit(readDidaState()) }],
  ['redbook', { apply: applyRedBookState, read: readRedBookState, loadDrafts: refreshDrafts,
    reportCommit: reportRedBookCommit }],
  ['taobao', { apply: applyTaobaoState, read: readTaobaoState, loadDrafts: refreshTaobaoDrafts,
    reportCommit: () => reportTaobaoCommit(readTaobaoState()) }],
]);

/** 后端已知的各 App 状态(JSON);没有记录的 App 不上报(还没从后端读过,或正在读) */
const reported = new Map<string, string>();
const watched = new Set<string>();

/** 用后端的最新状态覆盖前端;默认刷新全部已接入的 App。任何一个失败都会抛错 */
export async function refreshData(appIds: string[] = [...APPS.keys()]): Promise<void> {
  await backendWritten(); // 先让手机里的改动到达后端,免得读回旧状态
  await Promise.all(
    appIds.map(async (appId) => {
      const app = APPS.get(appId);
      if (!app) throw new Error(`App has no backend state: ${appId}`);
      const state = await callBackend('GET', `${appId}/state`).catch(error => {
        if (['redbook', 'dida', 'calendar'].includes(appId) && error instanceof Error && error.message.endsWith('/' + appId + '/state: 404')) return null;
        throw error;
      });
      if (state === null) return;
      await app.loadDrafts?.();
      reported.delete(appId); // 写入 store 引起的变化来自后端,不用再发回去
      app.apply(state);
      reported.set(appId, JSON.stringify(app.read()));
      if (watched.has(appId)) return;
      watched.add(appId);
      getStore(appId)?.subscribe(() => reportState(appId));
    }),
  );
}

/** App 的数据变了就立刻把整份状态交给后端 */
function reportState(appId: string): void {
  const app = APPS.get(appId)!;
  const state = app.read();
  const text = JSON.stringify(state);
  if (!reported.has(appId)) return;
  if (app.reportCommit?.()) {
    reported.set(appId, text);
    return;
  }
  if (text === reported.get(appId)) return;
  reported.set(appId, text);
  writeBackend(`${appId}/state`, state);
}
