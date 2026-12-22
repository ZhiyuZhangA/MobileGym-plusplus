import { calendarParts, now } from './TimeService';

// Calendar arithmetic uses UTC getters on a civil date. Only phoneTime converts
// the selected wall time back to a real timestamp in the simulated timezone.
export function civilDate(timestamp = now()) {
  const { year, month, day, hour, minute, second } = calendarParts(timestamp);
  return calendarDate(year, month - 1, day, hour, minute, second);
}

export function calendarDate(year: number, month: number, day: number, hour = 0, minute = 0, second = 0) {
  return new Date(Date.UTC(year, month, day, hour, minute, second));
}

export function phoneTime(year: number, month: number, day: number, hour = 0, minute = 0) {
  const target = Date.UTC(year, month, day, hour, minute);
  let ts = target;
  // Re-evaluate after applying the zone offset in case we crossed a DST boundary.
  for (let i = 0; i < 3; i++) {
    const delta = target - civilDate(ts).getTime();
    if (!delta) break;
    ts += delta;
  }
  return ts;
}
