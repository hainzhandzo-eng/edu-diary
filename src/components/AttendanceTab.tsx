import React, { useMemo, useState } from 'react';
import { Check, X, BarChart3, ClipboardCheck } from 'lucide-react';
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
  onMutated: () => Promise<void>;
}

export const AttendanceTab: React.FC<AttendanceTabProps> = ({
  supabase,
  groupId,
  currentProfile,
  profiles,
  schedule,
  attendance,
  canMark,
  onMutated,
}) => {
  const [viewMode, setViewMode] = useState<'mark' | 'summary'>('mark');
  const [lessonDate, setLessonDate] = useState<string>(getTodayIsoDate());
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>(schedule[0]?.id || '');
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);

  // Фильтры для сводки за семестр
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');

  const activeScheduleId = schedule.some((s) => s.id === selectedScheduleId)
    ? selectedScheduleId
    : schedule[0]?.id || '';

  const scheduleMap = useMemo(() => new Map(schedule.map((s) => [s.id, s])), [schedule]);

  const uniqueSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const s of schedule) set.add(s.subject);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [schedule]);

  const attendanceByStudent = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const rec of attendance) {
      if (rec.lesson_date === lessonDate && rec.schedule_item_id === activeScheduleId) {
        map.set(rec.student_id, rec);
      }
    }
    return map;
  }, [attendance, lessonDate, activeScheduleId]);

  const sortedStudents = useMemo(
    () => [...profiles].sort((a, b) => a.full_name.localeCompare(b.full_name, 'ru')),
    [profiles],
  );

  // Сводка пропусков за весь семестр по каждому студенту и дисциплине
  const semesterSummary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedStudents
      .filter((s) => (!q ? true : s.full_name.toLowerCase().includes(q)))
      .map((student) => {
        const bySubject = new Map<string, { date: string; note: string | null }[]>();
        let total = 0;

        for (const rec of attendance) {
          if (rec.student_id !== student.id || !rec.is_absent) continue;
          const subj = scheduleMap.get(rec.schedule_item_id)?.subject || 'Удалённый предмет';
          if (subjectFilter !== 'ALL' && subj !== subjectFilter) continue;

          total += 1;
          const list = bySubject.get(subj) || [];
          list.push({ date: rec.lesson_date, note: rec.note });
          bySubject.set(subj, list);
        }

        const subjects = Array.from(bySubject.entries())
          .map(([subject, entries]) => ({
            subject,
            entries: entries.sort((a, b) => b.date.localeCompare(a.date)),
          }))
          .sort((a, b) => b.entries.length - a.entries.length || a.subject.localeCompare(b.subject, 'ru'));

        return { student, total, subjects };
      })
      .sort((a, b) => b.total - a.total || a.student.full_name.localeCompare(b.student.full_name, 'ru'));
  }, [sortedStudents, attendance, scheduleMap, searchQuery, subjectFilter]);

  const absentCount = sortedStudents.filter((s) => attendanceByStudent.get(s.id)?.is_absent).length;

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
        lesson_date: lessonDate,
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
        lesson_date: lessonDate,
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
      {/* Переключатель режимов для Старосты / Админа */}
      {canMark && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setViewMode('mark')}
            className={`touch-target px-3 py-2 rounded-lg text-sm font-semibold border flex items-center justify-center gap-1.5 ${
              viewMode === 'mark'
                ? 'bg-accent text-white border-accent-bright'
                : 'bg-bg-surface text-ink-secondary border-line'
            }`}
          >
            <ClipboardCheck size={18} />
            <span>Отметка на паре</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('summary')}
            className={`touch-target px-3 py-2 rounded-lg text-sm font-semibold border flex items-center justify-center gap-1.5 ${
              viewMode === 'summary'
                ? 'bg-accent text-white border-accent-bright'
                : 'bg-bg-surface text-ink-secondary border-line'
            }`}
          >
            <BarChart3 size={18} />
            <span>Сводка за семестр</span>
          </button>
        </div>
      )}

      {viewMode === 'summary' && canMark ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-bg-surface border border-line space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-ink-secondary mb-1">Поиск студента</label>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Введите фамилию или имя..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                />
              </div>
              <div>
                <label className="block text-xs text-ink-secondary mb-1">Дисциплина</label>
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                >
                  <option value="ALL">Все дисциплины</option>
                  {uniqueSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {semesterSummary.map(({ student, total, subjects }) => (
              <div
                key={student.id}
                className="p-4 rounded-xl bg-bg-surface border border-line space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-ink-primary truncate">{student.full_name}</div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded border shrink-0 ${
                      total > 0
                        ? 'bg-accent-muted text-accent-bright border-accent'
                        : 'bg-bg-elevated text-ink-secondary border-line'
                    }`}
                  >
                    Всего: {total} Н
                  </span>
                </div>

                {subjects.length === 0 ? (
                  <div className="text-xs text-ink-muted">Пропусков нет</div>
                ) : (
                  <div className="space-y-2 pt-1 border-t border-line">
                    {subjects.map(({ subject, entries }) => (
                      <div key={subject} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-ink-primary">{subject}</span>
                          <span className="font-semibold text-accent-bright">{entries.length} Н</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {entries.map((entry, idx) => (
                            <span
                              key={`${entry.date}-${idx}`}
                              className="text-xs px-2 py-0.5 rounded bg-bg-primary border border-line text-ink-secondary"
                            >
                              {formatRuDate(entry.date)}
                              {entry.note ? ` (${entry.note})` : ''}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="p-4 rounded-xl bg-bg-surface border border-line space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-ink-secondary mb-1">Дата занятия</label>
                <input
                  type="date"
                  value={lessonDate}
                  onChange={(e) => setLessonDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                />
              </div>

              <div>
                <label className="block text-xs text-ink-secondary mb-1">Пара / предмет</label>
                <select
                  value={activeScheduleId}
                  onChange={(e) => setSelectedScheduleId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                >
                  {schedule.length === 0 && <option value="">Нет пар в расписании</option>}
                  {schedule.map((s) => {
                    const dayShort = DAYS_OF_WEEK.find((d) => d.value === s.day_of_week)?.short || '';
                    return (
                      <option key={s.id} value={s.id}>
                        {dayShort} {formatTimeShort(s.start_time)} — {s.subject}
                      </option>
                    );
                  })}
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
              Режим просмотра. Отмечать пропуски может Староста или участник с выданным правом.
            </div>
          )}

          {!activeScheduleId ? (
            <div className="p-6 rounded-xl bg-bg-surface border border-line text-center text-ink-secondary">
              Добавьте пары во вкладке «Расписание», чтобы вести журнал посещаемости.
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
                      isAbsent ? 'bg-accent-muted/40 border-accent' : 'bg-bg-surface border-line'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-ink-primary truncate">{student.full_name}</div>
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
                        key={`${student.id}-${lessonDate}-${activeScheduleId}`}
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
      )}
    </div>
  );
};
