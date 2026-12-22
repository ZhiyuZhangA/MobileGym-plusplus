import { createAppDrafts } from '@/os/appDrafts';
import { writeBackend } from '@/os/backendClient';
import type { DescribePage } from '@/os/backendPage';
import { useCalendarStore, type CalendarState } from './state';
import { displayDate } from './clock';
import { formatLocalDate } from './domain/eventQueries';

export const calendarDrafts = createAppDrafts<CalendarState>('calendar', (scope, state) => {
  writeBackend('calendar/commit', { scope, state });
});

export function applyCalendarState(state: CalendarState) {
  useCalendarStore.setState(state);
}

export function readCalendarState(): CalendarState {
  const { events, settings, activeView, selectedDateTs } = useCalendarStore.getState();
  return { events, settings, activeView, selectedDateTs };
}

const pages: Record<string, string> = {
  '/': 'CalendarHome', '/settings': 'CalendarSettings', '/new-event': 'NewEvent',
  '/search': 'CalendarSearch', '/date-jump': 'DateJump', '/date-calculate': 'DateCalculate',
  '/subscription': 'CalendarSubscription', '/desk-theme': 'CalendarDeskTheme',
};

export const describeCalendarPage: DescribePage = (route, state) => {
  const [path, query] = route.split('?');
  const id = path.match(/^\/event\/([^/]+)/)?.[1];
  const { selectedDateTs, activeView } = useCalendarStore.getState();
  const panel = new URLSearchParams(query).has('deleteConfirm') ? 'deleteConfirm' :
    ['menuOpen', 'reminderSheetOpen', 'reminderOpen', 'allDayReminderOpen', 'laterReminderOpen'].find(k => state[k]);
  const selection = path === '/' ? { date: formatLocalDate(displayDate(selectedDateTs)), view: activeView } : {};
  return {
    navigation: { page: id ? (path.endsWith('/edit') ? 'EditEvent' : 'EventDetail') : pages[path] ?? path,
      panel: panel ?? null, selection },
    object: id ? { type: 'CalendarEvent', identity: { id }, field: state.focusedField as string | undefined } : undefined,
  };
};
