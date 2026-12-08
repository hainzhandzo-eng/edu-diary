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
    return '10:30';
  }
  const totalMins = (parts[0] * 60 + parts[1] + Math.max(1, durationMinutes)) % (24 * 60);
  const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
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
