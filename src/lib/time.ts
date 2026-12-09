export const DEFAULT_LESSON_DURATION = 80;

export const DAYS_OF_WEEK: { value: number; short: string; full: string }[] = [
  { value: 1, short: 'Пн', full: 'Понедельник' },
  { value: 2, short: 'Вт', full: 'Вторник' },
  { value: 3, short: 'Ср', full: 'Среда' },
  { value: 4, short: 'Чт', full: 'Четверг' },
  { value: 5, short: 'Пт', full: 'Пятница' },
  { value: 6, short: 'Сб', full: 'Суббота' },
  { value: 7, short: 'Вс', full: 'Воскресенье' },
];

/** Возвращает номер текущего дня недели: 1 (Пн) .. 7 (Вс) */
export function getTodayDayOfWeek(): number {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 7 : jsDay;
}

/** Форматирует HH:MM:SS -> HH:MM */
export function formatTimeShort(t: string): string {
  if (!t) return '00:00';
  return t.slice(0, 5);
}

/** Пересчитывает время окончания из start_time (HH:MM) и duration_minutes */
export function computeEndTime(startTime: string, durationMinutes: number): string {
  const parts = startTime.split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return '10:20';
  }
  const safeDur = Math.max(1, Math.min(480, Math.round(durationMinutes || DEFAULT_LESSON_DURATION)));
  const totalMins = (parts[0] * 60 + parts[1] + safeDur) % (24 * 60);
  const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Пересчитывает длительность в минутах из start_time и end_time (HH:MM) */
export function computeDurationMinutes(startTime: string, endTime: string): number {
  const s = startTime.split(':').map(Number);
  const e = endTime.split(':').map(Number);
  if (
    s.length < 2 ||
    e.length < 2 ||
    Number.isNaN(s[0]) ||
    Number.isNaN(s[1]) ||
    Number.isNaN(e[0]) ||
    Number.isNaN(e[1])
  ) {
    return DEFAULT_LESSON_DURATION;
  }
  const startTotal = s[0] * 60 + s[1];
  const endTotal = e[0] * 60 + e[1];
  let diff = endTotal - startTotal;
  if (diff <= 0) diff += 24 * 60;
  return Math.max(1, Math.min(480, diff));
}

/** Текущая дата в формате YYYY-MM-DD (локальная таймзона) */
export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Вычисляет ближайшую дату следующего занятия по дню недели (1..7) */
export function getNextLessonDate(dayOfWeek: number): string {
  const now = new Date();
  const todayDow = getTodayDayOfWeek();
  let diff = dayOfWeek - todayDow;
  if (diff <= 0) diff += 7;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatRuDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}.${m}.${y}`;
}
