import React, { useMemo, useState } from 'react';
import { Check, X, CalendarRange, ClipboardCheck, Search } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AttendanceRecord, Profile, ScheduleItem } from '../types/database';
import { DAYS_OF_WEEK, formatRuDate, formatTimeShort, getTodayIsoDate } from '../lib/time';

interface AttendanceTabProps {
  supabase: SupabaseClient;
  groupId: string;
  currentProfile: Profile | null;
  profiles: Profile[];
  schedule: ScheduleItem[];
  attendance: AttendanceRecord[];
  canMark: boolean;
  isStudent?: boolean;
  onMutated: () => Promise<void>;
}

type ViewMode = 'mark' | 'summary';

/** Возвращает день недели (1 = Пн .. 7 = Вс) из даты YYYY-MM-DD в локальной таймзоне */
function getDayOfWeekFromIso(isoDate: string): number {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    const jsDay = new Date().getDay();
    return jsDay === 0 ? 7 : jsDay;
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const jsDay = d.getDay();
  return jsDay === 0 ? 7 : jsDay;
}

/** Границы текущего учебного года по умолчанию (1 сентября – 1 августа) */
function getDefaultAcademicYearRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1; // 1..12
  const startYear = m >= 9 ? y : y - 1;
  return {
    from: `${startYear}-09-01`,
    to: `${startYear + 1}-08-01`,
  };
}

function getCurrentMonthRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  return {
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

export const AttendanceTab: React.FC<AttendanceTabProps> = ({
  supabase,
  groupId,
  currentProfile,
  profiles,
  schedule,
  attendance,
  canMark,
  isStudent = false,
  onMutated,
}) => {
  const defaultRange = useMemo(() => getDefaultAcademicYearRange(), []);
  const todayIso = getTodayIsoDate();

  const [mode, setMode] = useState<ViewMode>('mark');
  const [lessonDate, setLessonDate] = useState<string>(todayIso);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);

  // Параметры «Сводки за период»
  const [dateFrom, setDateFrom] = useState<string>(defaultRange.from);
  const [dateTo, setDateTo] = useState<string>(defaultRange.to);
  const [summaryQuery, setSummaryQuery] = useState<string>('');

  // Для студента жёстко фиксируем режим «Отметка» и сегодняшнюю дату
  const effectiveMode: ViewMode = isStudent ? 'mark' : mode;
  const effectiveLessonDate = isStudent ? todayIso : lessonDate;

  // Показываем ТОЛЬКО пары, которые стоят в расписании в день недели выбранной даты
  const selectedDayOfWeek = useMemo(
    () => getDayOfWeekFromIso(effectiveLessonDate),
    [effectiveLessonDate],
  );
  const selectedDayName =
    DAYS_OF_WEEK.find((d) => d.value === selectedDayOfWeek)?.full || '';

  const daySchedule = useMemo(
    () =>
      schedule
        .filter((s) => s.day_of_week === selectedDayOfWeek)
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [schedule, selectedDayOfWeek],
  );

  const activeScheduleId = daySchedule.some((s) => s.id === selectedScheduleId)
    ? selectedScheduleId
    : (daySchedule[0]?.id || '');

  const attendanceByStudent = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const rec of attendance) {
      if (rec.lesson_date === effectiveLessonDate && rec.schedule_item_id === activeScheduleId) {
        map.set(rec.student_id, rec);
      }
    }
    return map;
  }, [attendance, effectiveLessonDate, activeScheduleId]);

  const sortedStudents = useMemo(
    () => [...profiles].sort((a, b) => a.full_name.localeCompare(b.full_name, 'ru')),
    [profiles],
  );

  const scheduleById = useMemo(() => {
    const m = new Map<string, ScheduleItem>();
    for (const item of schedule) {
      m.set(item.id, item);
    }
    return m;
  }, [schedule]);

  const absentCount = sortedStudents.filter(
    (s) => attendanceByStudent.get(s.id)?.is_absent,
  ).length;

  // Сводка за выбранный период (доступна только не-студентам)
  const periodSummary = useMemo(() => {
    if (isStudent) {
      return { rows: [], totalAbsences: 0, studentsWithAbsences: 0 };
    }
    const q = summaryQuery.trim().toLowerCase();

    const filteredAbsences = attendance.filter((rec) => {
      if (!rec.is_absent) return false;
      if (dateFrom && rec.lesson_date < dateFrom) return false;
      if (dateTo && rec.lesson_date > dateTo) return false;
      return true;
    });

    const byStudent = new Map<string, AttendanceRecord[]>();
    for (const rec of filteredAbsences) {
      const list = byStudent.get(rec.student_id) || [];
      list.push(rec);
      byStudent.set(rec.student_id, list);
    }

    const rows = sortedStudents
      .map((student) => {
        const records = (byStudent.get(student.id) || []).sort((a, b) =>
          b.lesson_date.localeCompare(a.lesson_date),
        );
        return { student, records };
      })
      .filter(({ student, records }) => {
        if (!q) return true;
        if (student.full_name.toLowerCase().includes(q)) return true;
        return records.some((r) => {
          const subj = scheduleById.get(r.schedule_item_id)?.subject || '';
          return (
            subj.toLowerCase().includes(q) ||
            (r.note || '').toLowerCase().includes(q) ||
            formatRuDate(r.lesson_date).includes(q)
          );
        });
      })
      .sort((a, b) => {
        if (b.records.length !== a.records.length) {
          return b.records.length - a.records.length;
        }
        return a.student.full_name.localeCompare(b.student.full_name, 'ru');
      });

    const totalAbsences = rows.reduce((sum, r) => sum + r.records.length, 0);
    const studentsWithAbsences = rows.filter((r) => r.records.length > 0).length;

    return { rows, totalAbsences, studentsWithAbsences };
  }, [isStudent, attendance, sortedStudents, dateFrom, dateTo, summaryQuery, scheduleById]);

  const toggleAbsent = async (student: Profile) => {
    if (!canMark || !activeScheduleId) return;
    setBusyStudentId(student.id);

    const existing = attendanceByStudent.get(student.id);
    const nextAbsent = !(existing?.is_absent ?? false);

    await supabase.from('attendance').upsert(
      {
        group_id: groupId,
        schedule_item_id: activeScheduleId,
        student_id: student.id,
        lesson_date: effectiveLessonDate,
        is_absent: nextAbsent,
        note: existing?.note ?? null,
        marked_by: currentProfile?.id ?? null,
      },
      { onConflict: 'schedule_item_id,student_id,lesson_date' },
    );

    setBusyStudentId(null);
    await onMutated();
  };

  const updateNote = async (student: Profile, note: string) => {
    if (!canMark || !activeScheduleId) return;
    const existing = attendanceByStudent.get(student.id);

    await supabase.from('attendance').upsert(
      {
        group_id: groupId,
        schedule_item_id: activeScheduleId,
        student_id: student.id,
        lesson_date: effectiveLessonDate,
        is_absent: existing?.is_absent ?? true,
        note: note.trim() || null,
        marked_by: currentProfile?.id ?? null,
      },
      { onConflict: 'schedule_item_id,student_id,lesson_date' },
    );
    await onMutated();
  };

  return (
    <div className="space-y-4">
      {/* Переключатель: Отметка на паре / Сводка за период (скрыт для студента) */}
      {!isStudent && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('mark')}
            className={`touch-target px-3 py-2.5 rounded-xl text-sm font-bold border flex items-center justify-center gap-1.5 ${
              effectiveMode === 'mark'
                ? 'bg-accent text-white border-accent-bright'
                : 'bg-bg-surface text-ink-secondary border-line'
            }`}
          >
            <ClipboardCheck size={16} />
            <span>Отметка</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('summary')}
            className={`touch-target px-3 py-2.5 rounded-xl text-sm font-bold border flex items-center justify-center gap-1.5 ${
              effectiveMode === 'summary'
                ? 'bg-accent text-white border-accent-bright'
                : 'bg-bg-surface text-ink-secondary border-line'
            }`}
          >
            <CalendarRange size={16} />
            <span>Сводка за период</span>
          </button>
        </div>
      )}

      {effectiveMode === 'mark' ? (
        <>
          <div className="p-4 rounded-xl bg-bg-surface border border-line space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-ink-secondary mb-1">
                  Дата занятия ({selectedDayName})
                </label>
                {isStudent ? (
                  <div className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary flex items-center justify-between text-sm">
                    <span className="font-semibold">{formatRuDate(effectiveLessonDate)}</span>
                    <span className="text-xs text-accent-bright font-semibold">Сегодня</span>
                  </div>
                ) : (
                  <input
                    type="date"
                    value={effectiveLessonDate}
                    onChange={(e) => {
                      setLessonDate(e.target.value);
                      setSelectedScheduleId('');
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs text-ink-secondary mb-1">
                  Пара за {selectedDayName.toLowerCase()} ({daySchedule.length})
                </label>
                <select
                  value={activeScheduleId}
                  onChange={(e) => setSelectedScheduleId(e.target.value)}
                  disabled={daySchedule.length === 0}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary disabled:opacity-60"
                >
                  {daySchedule.length === 0 && (
                    <option value="">На этот день пар нет</option>
                  )}
                  {daySchedule.map((s, idx) => (
                    <option key={s.id} value={s.id}>
                      №{idx + 1} • {formatTimeShort(s.start_time)} — {s.subject}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-ink-secondary pt-1 border-t border-line">
              <span>Всего в группе: {sortedStudents.length}</span>
              <span className="font-semibold text-accent-bright">Отсутствуют: {absentCount}</span>
            </div>
          </div>

          {!canMark && (
            <div className="p-3 rounded-lg bg-bg-surface border border-line text-xs text-ink-secondary">
              {isStudent
                ? 'Режим просмотра: для студента доступен журнал только за сегодняшний день.'
                : 'Режим просмотра. Отмечать пропуски может Староста или участник с выданным правом.'}
            </div>
          )}

          {daySchedule.length === 0 ? (
            <div className="p-6 rounded-xl bg-bg-surface border border-line text-center text-ink-secondary">
              На {selectedDayName.toLowerCase()} ({formatRuDate(effectiveLessonDate)}) в расписании пар нет.
            </div>
          ) : (
            <div className="space-y-2">
              {sortedStudents.map((student) => {
                const rec = attendanceByStudent.get(student.id);
                const isAbsent = rec?.is_absent ?? false;
                const isBusy = busyStudentId === student.id;

                return (
                  <div
                    key={student.id}
                    className={`p-3.5 rounded-xl border space-y-2 ${
                      isAbsent
                        ? 'bg-accent-muted/40 border-accent'
                        : 'bg-bg-surface border-line'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-ink-primary truncate">
                          {student.full_name}
                        </div>
                        <div className="text-xs text-ink-secondary">
                          {isAbsent ? 'Отсутствует (Н)' : 'Присутствует'}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canMark || isBusy}
                        onClick={() => toggleAbsent(student)}
                        className={`touch-target px-3 py-2 rounded-lg font-bold text-sm flex items-center gap-1.5 border shrink-0 disabled:opacity-60 ${
                          isAbsent
                            ? 'bg-accent text-white border-accent-bright'
                            : 'bg-bg-elevated text-ink-primary border-line'
                        }`}
                        aria-pressed={isAbsent}
                      >
                        {isAbsent ? <X size={18} /> : <Check size={18} />}
                        <span>{isAbsent ? 'Н' : 'Был'}</span>
                      </button>
                    </div>

                    {isAbsent && canMark && (
                      <input
                        key={`${student.id}-${effectiveLessonDate}-${activeScheduleId}`}
                        type="text"
                        defaultValue={rec?.note || ''}
                        onBlur={(e) => updateNote(student, e.target.value)}
                        placeholder="Причина пропуска (болезнь, ув. причина...)"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-primary border border-line text-sm text-ink-primary"
                      />
                    )}
                    {isAbsent && !canMark && rec?.note && (
                      <div className="text-xs text-ink-secondary">Причина: {rec.note}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Сводка за произвольный период (От / До) */
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-bg-surface border border-line space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-ink-secondary mb-1">Дата от</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1">Дата до</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                />
              </div>
            </div>

            {/* Быстрый выбор периода */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const r = getCurrentMonthRange();
                  setDateFrom(r.from);
                  setDateTo(r.to);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-secondary"
              >
                Этот месяц
              </button>
              <button
                type="button"
                onClick={() => {
                  const r = getDefaultAcademicYearRange();
                  setDateFrom(r.from);
                  setDateTo(r.to);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-secondary"
              >
                Учебный год (01.09 – 01.08)
              </button>
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-secondary"
              >
                Всё время
              </button>
            </div>

            {/* Поисковая строка по сводке */}
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
              />
              <input
                type="text"
                value={summaryQuery}
                onChange={(e) => setSummaryQuery(e.target.value)}
                placeholder="Поиск по студенту, предмету или дате..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
              />
            </div>

            {/* Итоги за период */}
            <div className="flex items-center justify-between text-xs text-ink-secondary pt-2 border-t border-line flex-wrap gap-2">
              <span>
                Период:{' '}
                <span className="text-ink-primary font-semibold">
                  {dateFrom ? formatRuDate(dateFrom) : 'начало'} –{' '}
                  {dateTo ? formatRuDate(dateTo) : 'сегодня'}
                </span>
              </span>
              <span className="font-bold text-accent-bright">
                Всего отсутствий: {periodSummary.totalAbsences}
              </span>
            </div>
          </div>

          {periodSummary.rows.length === 0 ? (
            <div className="p-6 rounded-xl bg-bg-surface border border-line text-center text-ink-secondary">
              По выбранному фильтру записей не найдено.
            </div>
          ) : (
            <div className="space-y-2.5">
              {periodSummary.rows.map(({ student, records }) => (
                <div
                  key={student.id}
                  className="p-4 rounded-xl bg-bg-surface border border-line space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-ink-primary truncate">
                      {student.full_name}
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg border shrink-0 ${
                        records.length > 0
                          ? 'bg-accent-muted text-accent-bright border-accent'
                          : 'bg-bg-elevated text-ink-secondary border-line'
                      }`}
                    >
                      Пропусков: {records.length}
                    </span>
                  </div>

                  {records.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-line">
                      {records.map((rec) => {
                        const subj = scheduleById.get(rec.schedule_item_id);
                        return (
                          <div
                            key={rec.id}
                            className="p-2.5 rounded-lg bg-bg-primary border border-line text-xs space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-ink-primary truncate">
                                {subj ? subj.subject : 'Удалённая пара'}
                              </span>
                              <span className="font-mono text-accent-bright shrink-0">
                                {formatRuDate(rec.lesson_date)}
                              </span>
                            </div>
                            {subj && (
                              <div className="text-ink-muted">
                                {formatTimeShort(subj.start_time)} – {formatTimeShort(subj.end_time)}
                              </div>
                            )}
                            {rec.note && (
                              <div className="text-ink-secondary">Причина: {rec.note}</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
