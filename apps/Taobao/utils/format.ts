import * as TimeService from '@/os/TimeService';

/** 仅在显示时隐藏手机号中间四位，兼容已脱敏的旧快照。 */
export function maskPhone(phone: string): string {
  return phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2');
}

/** 简易文案模板替换:fmt('剩余{time}自动关闭', { time: '3天' }) */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

/** 价格拆分:整数部分与小数部分(无小数则 dec 为 '') */
export function splitPrice(n: number): { int: string; dec: string } {
  const fixed = Math.round(n * 100) / 100;
  const [int, dec] = String(fixed).split('.');
  return { int, dec: dec ? `.${dec}` : '' };
}

export function formatMoney(n: number): string {
  const { int, dec } = splitPrice(n);
  return `${int}${dec}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 列表时间:今天→HH:mm,昨天→昨天,其余→MM-dd */
export function formatListTime(ts: number): string {
  const d = TimeService.calendarParts(ts);
  const age = TimeService.calendarParts().dayNumber - d.dayNumber;
  if (age === 0) return `${pad(d.hour)}:${pad(d.minute)}`;
  if (age === 1) return '昨天';
  return `${pad(d.month)}-${pad(d.day)}`;
}

export function formatDateTime(ts: number): string {
  const d = TimeService.calendarParts(ts);
  return `${formatDate(ts)} ${pad(d.hour)}:${pad(d.minute)}:${pad(d.second)}`;
}

export function formatDate(ts: number): string {
  const d = TimeService.calendarParts(ts);
  return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}

/** 足迹分组标题 */
export function footprintGroupLabel(ts: number): string {
  const d = TimeService.calendarParts(ts);
  const age = TimeService.calendarParts().dayNumber - d.dayNumber;
  return age === 0 ? '今天' : age === 1 ? '昨天' : `${d.month}月${d.day}日`;
}

/** 倒计时 mm:ss 或 HH:mm:ss */
export function formatCountdown(msLeft: number): string {
  const s = Math.max(0, Math.floor(msLeft / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

/** 剩余时长:x天y小时 */
export function formatRemain(msLeft: number): string {
  const s = Math.max(0, Math.floor(msLeft / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  if (d > 0) return `${d}天${h}小时`;
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}小时${m}分` : `${m}分钟`;
}
