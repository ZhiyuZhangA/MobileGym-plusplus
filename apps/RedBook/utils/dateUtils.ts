import * as TimeService from '../../../os/TimeService';
import { getRedBookLocale } from '../locale';

const pad = (n: number) => String(n).padStart(2, '0');

function localTime(timestamp: number, now: number) {
  const date = TimeService.calendarParts(timestamp);
  return {
    days: TimeService.calendarParts(now).dayNumber - date.dayNumber,
    date: `${date.year}-${pad(date.month)}-${pad(date.day)}`,
    time: `${pad(date.hour)}:${pad(date.minute)}`,
  };
}

export const formatPostTime = (timestamp: number): string => {
  const en = getRedBookLocale() === 'en';
  const { days, date, time } = localTime(timestamp, TimeService.now());
  if (days === 0) return en ? `Today ${time}` : `今天 ${time}`;
  if (days === 1) return en ? `Yesterday ${time}` : `昨天 ${time}`;
  return `${date} ${time}`;
};

export const formatCommentTime = (timestamp: number): string => {
  const en = getRedBookLocale() === 'en';
  const now = TimeService.now();
  const diff = now - timestamp;
  if (diff < 3600000) {
    const minutes = Math.max(1, Math.floor(diff / 60000));
    return en ? `${minutes} min ago` : `${minutes}分钟前`;
  }
  const { days, date, time } = localTime(timestamp, now);
  if (days === 0) {
    const hours = Math.floor(diff / 3600000);
    return en ? `${hours} h ago` : `${hours}小时前`;
  }
  if (days === 1) return en ? `Yesterday ${time}` : `昨天 ${time}`;
  if (days > 7) return date;
  return en ? `${days} d ago` : `${days}天前`;
};
