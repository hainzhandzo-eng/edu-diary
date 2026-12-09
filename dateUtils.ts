export const DAYS_OF_WEEK = [
  { id: 1, short: 'Пн', full: 'Понедельник' },
  { id: 2, short: 'Вт', full: 'Вторник' },
  { id: 3, short: 'Ср', full: 'Среда' },
  { id: 4, short: 'Чт', full: 'Четверг' },
  { id: 5, short: 'Пт', full: 'Пятница' },
  { id: 6, short: 'Сб', full: 'Суббота' },
  { id: 7, short: 'Вс', full: 'Воскресенье' },
] as const;

export function getTodayDayOfWeek(): number {
  const jsDay = new Date().getDay(); // 0 = Sun, 1 = Mon .. 6 = Sat
  return jsDay === 0 ? 7 : jsDay;
}

export function getDayOfWeekFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const jsDay = dt.getDay();
  return jsDay === 0 ? 7 : jsDay;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

/**
 * Возвращает ближайшую дату занятия для указанного дня недели (1=Пн .. 7=Вс).
 * Если день недели совпадает с сегодняшним, возвращает сегодня.
 */
export function getNextOccurrenceDate(dayOfWeek: number): string {
  const today = new Date();
  const currentIsoDay = today.getDay() === 0 ? 7 : today.getDay();
  const diff = (dayOfWeek - currentIsoDay + 7) % 7;
  const target = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diff);
  return formatDateISO(target);
}

export function formatDateRu(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: 'short',
    weekday: 'short',
  });
}

export function formatTimeShort(timeStr: string): string {
  return timeStr.slice(0, 5);
}

export function addMinutesToTime(startTime: string, durationMinutes: number): string {
  const [hStr, mStr] = startTime.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m) || Number.isNaN(durationMinutes)) {
    return startTime.slice(0, 5);
  }
  const total = (h * 60 + m + Math.max(1, durationMinutes)) % (24 * 60);
  const outH = String(Math.floor(total / 60)).padStart(2, '0');
  const outM = String(total % 60).padStart(2, '0');
  return `${outH}:${outM}`;
}

export function diffMinutesBetweenTimes(startTime: string, endTime: string): number | null {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return null;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : null;
}

export function roleLabelRu(role: string): string {
  switch (role) {
    case 'headman':
      return 'Староста';
    case 'responsible':
      return 'Ответственный';
    case 'admin':
      return 'Администратор';
    default:
      return 'Студент';
  }
}
