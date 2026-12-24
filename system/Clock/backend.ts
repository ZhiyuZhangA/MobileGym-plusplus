import { createAppDrafts } from '@/os/appDrafts';
import { writeBackend } from '@/os/backendClient';
import type { DescribePage } from '@/os/backendPage';
import { useClockStore, type ClockState } from './state';

export const clockDrafts = createAppDrafts<ClockState>('clock', (scope, state) => writeBackend('clock/commit', { scope, state }));
export function readClockState(): ClockState {
  const { alarms, selectedCityIds, timer, stopwatch } = useClockStore.getState();
  return { alarms, selectedCityIds, timer, stopwatch };
}
export function applyClockState(state: ClockState) { useClockStore.setState(state); }

export const describeClockPage: DescribePage = (route, state) => {
  const panel = ['showRepeat','showAlarmEditor','showAlarmEditModal','showCitySelector','selectionMode','worldClockSelectionMode'].find(k => state[k]);
  const id = (state.editingAlarm as {id?: string})?.id;
  const origin = readClockState().alarms.find(a => a.id === id);
  return {
    navigation: { page: route.slice(1) || 'alarm', panel },
    object: panel && ['showRepeat','showAlarmEditor','showAlarmEditModal'].includes(panel)
      ? { type: 'Alarm', identity: origin ? { hour: origin.hour, minute: origin.minute, note: origin.note } : { new: true } }
      : undefined,
  };
};
