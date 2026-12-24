import * as TimeService from '@/os/TimeService';

export function startOfSystemDay(): Date {
  const {year, month, day} = TimeService.calendarParts();
  return TimeService.fromLocalParts(year, month - 1, day);
}

export function addSystemDays(days: number, base = startOfSystemDay()): Date {
  const result = TimeService.fromTimestamp(base.getTime());
  result.setDate(result.getDate() + days);
  return result;
}

export function formatMonthDay(date: Date): string {
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function systemMonthDay(offsetDays = 0): string {
  return formatMonthDay(addSystemDays(offsetDays));
}

export function daysInMonth(date = startOfSystemDay()): number {
  return TimeService.fromLocalParts(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

// Search dates use MM-DD, confirmed orders also store the year at booking time.
export function dateFromMonthDay(value: string) {
  const [m,d] = value.split('-').map(Number);
  const today = startOfSystemDay();
  const year = today.getFullYear() + (value < formatMonthDay(today) ? 1 : 0);
  return TimeService.fromLocalParts(year,m-1,d);
}
export function travelDate(value: string) {
  return dateFromMonthDay(value).getFullYear()+'-'+value;
}
export function monthStart(offset:number) {
  const today = startOfSystemDay();
  return TimeService.fromLocalParts(today.getFullYear(),today.getMonth()+offset,1);
}
