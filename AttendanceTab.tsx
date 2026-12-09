import React, { useEffect, useMemo, useState } from 'react';
import { Check, UserX } from 'lucide-react';
import { AttendanceRecord, Profile, ScheduleItem } from '../types/database';
import {
  formatTimeShort,
  getDayOfWeekFromDateStr,
  getTodayISO,
} from '../lib/dateUtils';
import { broadcastGroupSync, getSupabaseClient } from '../lib/supabase';

interface AttendanceTabProps {
  groupId: string;
  currentProfile: Profile | null;
  profiles: Profile[];
  schedule: ScheduleItem[];
  attendance: AttendanceRecord[];
  onRefresh: () => Promise<void>;
}

export const AttendanceTab: React.FC<AttendanceTabProps> = ({
  groupId,
  currentProfile,
  profiles,
  schedule,
  attendance,
  onRefresh,
}) => {
  const [lessonDate, setLessonDate] = useState<string>(getTodayISO());
  const [selectedLessonId, setSelectedLessonId] = useState<string>('');
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const dayOfWeek = getDayOfWeekFromDateStr(lessonDate);

  const lessonsOnDate = useMemo(
    () =>
      schedule
        .filter((s) => s.day_of_week === dayOfWeek)
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [schedule, dayOfWeek]
  );

  useEffect(() => {
    if (lessonsOnDate.length > 0) {
      const stillValid = lessonsOnDate.some((l) => l.id === selectedLessonId);
      if (!stillValid) {
        setSelectedLessonId(lessonsOnDate[0].id);
      }
    } else {
      setSelectedLessonId('');
    }
  }, [lessonsOnDate, selectedLessonId]);

  const students = useMemo(
    () =>
      profiles
        .filter((p) => p.role !== 'admin')
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ru')),
    [profiles]
  );

  const attendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    attendance
      .filter(
        (a) => a.lesson_date === lessonDate && a.schedule_item_id === selectedLessonId
      )
      .forEach((a) => map.set(a.student_id, a));
    return map;
  }, [attendance, lessonDate, selectedLessonId]);

  const absentCount = useMemo(() => {
    let count = 0;
    students.forEach((s) => {
      if (attendanceMap.get(s.id)?.is_absent) count += 1;
    });
    return count;
  }, [students, attendanceMap]);

  const toggleAbsence = async (studentId: string) => {
    if (!selectedLessonId) return;
    setBusyStudentId(studentId);
    setError(null);
    const current = attendanceMap.get(studentId);
    const nextAbsent = !(current?.is_absent ?? false);
    const note = (noteDrafts[studentId] ?? current?.note ?? '').trim() || null;

    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase.from('attendance').upsert(
        {
          group_id: groupId,
          schedule_item_id: selectedLessonId,
          student_id: studentId,
          lesson_date: lessonDate,
          is_absent: nextAbsent,
          note,
          marked_by: currentProfile?.id ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'schedule_item_id,student_id,lesson_date' }
      );
      if (err) throw err;
      await onRefresh();
      await broadcastGroupSync(groupId, 'attendance');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения отметки');
    } finally {
      setBusyStudentId(null);
    }
  };

  const saveNote = async (studentId: string) => {
    if (!selectedLessonId) return;
    const current = attendanceMap.get(studentId);
    const note = (noteDrafts[studentId] ?? '').trim() || null;
    if ((current?.note ?? null) === note) return;

    setBusyStudentId(studentId);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase.from('attendance').upsert(
        {
          group_id: groupId,
          schedule_item_id: selectedLessonId,
          student_id: studentId,
          lesson_date: lessonDate,
          is_absent: current?.is_absent ?? false,
          note,
          marked_by: currentProfile?.id ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'schedule_item_id,student_id,lesson_date' }
      );
      if (err) throw err;
      await onRefresh();
      await broadcastGroupSync(groupId, 'attendance');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения примечания');
    } finally {
      setBusyStudentId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm text-[var(--text-secondary)] mb-1">
            Дата занятия
          </label>
          <input
            type="date"
            value={lessonDate}
            onChange={(e) => setLessonDate(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)]"
          />
        </div>

        <div>
          <label className="block text-sm text-[var(--text-secondary)] mb-1">
            Занятие по расписанию
          </label>
          <select
            value={selectedLessonId}
            disabled={lessonsOnDate.length === 0}
            onChange={(e) => setSelectedLessonId(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] disabled:opacity-50"
          >
            {lessonsOnDate.length === 0 ? (
              <option value="">На выбранную дату пар нет</option>
            ) : (
              lessonsOnDate.map((l) => (
                <option key={l.id} value={l.id}>
                  {formatTimeShort(l.start_time)} — {l.subject}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white">
          {error}
        </div>
      )}

      {selectedLessonId ? (
        <>
          <div className="flex items-center justify-between px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm">
            <span className="text-[var(--text-secondary)]">
              Всего в группе: <strong className="text-white">{students.length}</strong>
            </span>
            <span className="text-[var(--accent-bright)] font-semibold">
              Отсутствуют: {absentCount}
            </span>
          </div>

          <div className="space-y-2.5">
            {students.map((student) => {
              const rec = attendanceMap.get(student.id);
              const isAbsent = rec?.is_absent ?? false;
              const noteVal =
                noteDrafts[student.id] !== undefined
                  ? noteDrafts[student.id]
                  : rec?.note ?? '';

              return (
                <div
                  key={student.id}
                  className={`p-3.5 rounded-[var(--radius-md)] border ${
                    isAbsent
                      ? 'bg-[var(--accent-muted)] border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text-primary)] break-words">
                        {student.full_name}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {isAbsent ? 'Отсутствует (Н)' : 'Присутствует'}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busyStudentId === student.id}
                      onClick={() => void toggleAbsence(student.id)}
                      aria-pressed={isAbsent}
                      className={`min-w-[116px] min-h-[44px] px-3 rounded-[var(--radius-sm)] font-semibold text-sm flex items-center justify-center gap-1.5 border shrink-0 ${
                        isAbsent
                          ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
                      }`}
                    >
                      {isAbsent ? (
                        <>
                          <UserX size={16} />
                          <span>Н (Нет)</span>
                        </>
                      ) : (
                        <>
                          <Check size={16} />
                          <span>Есть</span>
                        </>
                      )}
                    </button>
                  </div>

                  {isAbsent && (
                    <div className="mt-2.5 flex gap-2">
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [student.id]: e.target.value,
                          }))
                        }
                        onBlur={() => void saveNote(student.id)}
                        placeholder="Причина (например: болеет, справка)"
                        className="flex-1 min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="p-6 text-center rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
          Выберите дату, на которую в расписании есть занятия.
        </div>
      )}
    </div>
  );
};
