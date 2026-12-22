import { createAppStoreWithActions, memoSelector } from '../../os/createAppStore';
import { CALENDAR_CONFIG } from './data';
import * as TimeService from '@/os/TimeService';
import { displayDate, midnight } from './clock';
import { nextPhoneId } from '@/os/backendSystem';
import type { CalendarViewType } from './components/CalendarBottomNav';
import type { CalendarEvent, CalendarSettings } from './types';

// ---- Helper functions ----

function randomId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${TimeService.now().toString(36).slice(-4)}`;
}

// ---- Types ----

export interface CalendarState {
  activeView: CalendarViewType;
  settings: CalendarSettings;
  events: CalendarEvent[];
  selectedDateTs: number;
}

interface CalendarActions {
  setActiveView: (view: CalendarViewType) => void;
  updateSettings: (patch: Partial<CalendarSettings>) => void;
  setSelectedDate: (date: Date) => void;
  createEvent: (event: Omit<CalendarEvent, 'id'>) => string;
  updateEvent: (id: string, patch: Partial<Omit<CalendarEvent, 'id'>>) => void;
  deleteEvent: (id: string) => void;
}

// ---- Store ----

const initialState: CalendarState = {
  settings: CALENDAR_CONFIG.settings,
  events: [],
  selectedDateTs: midnight(displayDate()),
  activeView: 'month',
};

export const useCalendarStore = createAppStoreWithActions<CalendarState, CalendarActions>(
  'calendar',
  initialState,
  (set, get) => ({
    updateSettings: (patch: Partial<CalendarSettings>) => {
      set(state => ({ settings: { ...state.settings, ...patch } }));
    },

    setSelectedDate: (date: Date) => {
      set({ selectedDateTs: midnight(date) });
    },
    setActiveView: (activeView) => set({ activeView }),

    createEvent: (event: Omit<CalendarEvent, 'id'>) => {
      const used = new Set(get().events.map(e => e.id));
      let id: string;
      do { id = nextPhoneId('calendar', 'evt') ?? randomId('evt'); } while (used.has(id));
      const created: CalendarEvent = { ...event, id };
      set(state => ({ events: [created, ...state.events] }));
      return id;
    },

    updateEvent: (id: string, patch: Partial<Omit<CalendarEvent, 'id'>>) => {
      set(state => ({
        events: state.events.map(e => (e.id === id ? { ...e, ...patch, id: e.id } : e)),
      }));
    },

    deleteEvent: (id: string) => {
      set(state => ({ events: state.events.filter(e => e.id !== id) }));
    },
  }),
);

// ---- Memoized Selectors ----

type CalendarStore = CalendarState & CalendarActions;

export const selectSelectedDate = memoSelector(
  (s: CalendarStore) => s.selectedDateTs,
  (ts: number) => displayDate(ts),
);
