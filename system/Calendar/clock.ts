import { calendarParts, fromLocalParts, now } from '@/os/TimeService';
import { phoneTime } from '@/os/phoneDates';

// The calendar grid and lunar utilities consume local Date fields. Convert
// between those fields and the simulated phone's instants at the store boundary.
export function displayDate(ts = now()) {
  const { year, month, day, hour, minute, second } = calendarParts(ts);
  return fromLocalParts(year, month - 1, day, hour, minute, second);
}

export function midnight(d: Date, days = 0) {
  return phoneTime(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

export function atTime(d: Date, hour: number, minute: number) {
  return phoneTime(d.getFullYear(), d.getMonth(), d.getDate(), hour, minute);
}

export function timeText(ts: number) {
  const { hour, minute } = calendarParts(ts);
  return String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
}
