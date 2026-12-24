import {addSystemDays, dateFromMonthDay, formatMonthDay, monthStart, startOfSystemDay} from './travelDate';
import type { Flight } from '../types';
import * as TimeService from '@/os/TimeService';

function hash(text: string): number {
  let value = 0;
  for (const ch of text) value = (value * 31 + ch.charCodeAt(0)) >>> 0;
  return value;
}

function dayOf(date: string): number {
  const parts = date.split('-');
  const value = Number(parts[parts.length - 1]);
  return Number.isFinite(value) ? value : 5;
}

/** Deterministic mock inventory: schedules and fares vary by travel date. */
export function isFlightAvailableOn(flight: Flight, date: string): boolean {
  return canDepart(flight,date) && (hash(flight.id) + dayOf(date)) % 4 !== 0;
}

export function flightPriceOn(flight: Flight, date: string): number {
  const delta = (((hash(flight.id) + dayOf(date) * 17) % 9) - 4) * 20;
  return Math.max(199, flight.price + delta);
}

export function nearbyFlightDates(date: string): string[] {
  const start = addSystemDays(-2,dateFromMonthDay(date));
  const first = start < startOfSystemDay() ? startOfSystemDay() : start;
  return Array.from({length:5}, (_,i)=>formatMonthDay(addSystemDays(i,first)));
}

export function canDepart(flight: Flight, date: string) {
  const day = dateFromMonthDay(date);
  const [hour, minute] = flight.depart.split(':').map(Number);
  const clock = TimeService.calendarParts();
  return formatMonthDay(day) === date && day < monthStart(4) &&
    (day > startOfSystemDay() || hour*60 + minute > clock.hour*60 + clock.minute);
}

export const flightAddons = [
  {id:'none', label:'不购买增值服务', price:0, desc:''},
  {id:'delay', label:'金牌延误服务', price:40, desc:'延误30分钟起赔付'},
  {id:'combo', label:'延误+行李组合', price:68, desc:'延误+行李丢失赔付'},
];
