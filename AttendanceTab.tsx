import React, { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AttendanceRecord, Profile, ScheduleItem } from '../types/database';
import { DAYS_OF_WEEK, formatTimeShort, getTodayIsoDate } from '../lib/time';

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
  const [lessonDate, setLessonDate] = useState<string>(getTodayIsoDate());
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>(schedule[0]?.id || '');
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);

  const activeScheduleId = schedule.some((s) => s.id === selectedScheduleId) ? selectedScheduleId : (schedule[0]?.id || '');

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
                  isAbsent
                    ? 'bg-accent-muted/40 border-accent'
                    : 'bg-bg-surface border-line'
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
    </div>
  );
};
