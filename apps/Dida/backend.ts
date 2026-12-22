import { createAppDrafts } from '@/os/appDrafts';
import { writeBackend } from '@/os/backendClient';
import type { DescribePage } from '@/os/backendPage';
import { useDidaStore } from './state';
import type { FullState } from './types';

type State = Omit<FullState, '_dataVersion' | '_temp'> & {
  activeFocus: FullState['_temp']['activeFocus'];
};
export const didaDrafts = createAppDrafts<State>('dida', (scope, state) => {
  writeBackend('dida/commit', { scope, state });
});

export function applyDidaState({ activeFocus, ...state }: State) {
  useDidaStore.setState({ ...state, _temp: { activeFocus: activeFocus ?? null, toast: '', toastSeq: 0 } });
}

export function readDidaState(): State {
  const { tasks, lists, currentListId, user, settings, stats, records, feedback, _temp } = useDidaStore.getState();
  return { tasks, lists, currentListId, user, settings, stats, records, feedback, activeFocus: _temp.activeFocus };
}

const pages: Record<string, string> = {
  '/': 'Tasks', '/calendar': 'Calendar', '/matrix': 'Matrix', '/focus': 'Focus',
  '/focus/run': 'FocusRunning', '/focus/stats': 'FocusStats', '/me': 'Me',
  '/me/profile': 'Profile', '/me/premium': 'Premium', '/me/appearance': 'Appearance',
  '/me/datetime': 'DateTime', '/me/general': 'General', '/me/about': 'About',
  '/me/help': 'Help', '/login': 'Login',
};

export const describeDidaPage: DescribePage = (route, state) => {
  const [path, query] = route.split('?');
  const params = new URLSearchParams(query);
  const taskId = path.match(/^\/task\/([^/]+)$/)?.[1];
  const { currentListId, lists, _temp } = useDidaStore.getState();
  const selection: Record<string, unknown> = {};
  if (path === '/') selection.list = lists.find(l => l.id === currentListId)?.name ?? currentListId;
  if (path === '/calendar') {
    selection.day = state.selDay;
    selection.view = params.get('calview') ?? 'month';
  }
  if (path === '/focus') selection.mode = state.mode;
  if (path === '/focus/run') selection.mode = _temp.activeFocus?.type;
  if (path === '/focus/stats') selection.period = state.period;
  const panel = ['edit', 'prio', 'sheet', 'drawer', 'listmenu', 'menu', 'guide', 'view']
    .find(key => params.has(key));
  return {
    navigation: { page: taskId ? 'TaskDetail' : pages[path] ?? path,
      panel: panel ? (params.get(panel) === 'open' ? panel : params.get(panel)) : null, selection },
    object: taskId ? { type: 'Task', identity: { id: taskId },
      field: params.get('edit') ?? (state.newSub ? 'subtasks' : undefined) } : undefined,
  };
};
