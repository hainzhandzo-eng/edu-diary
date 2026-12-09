import React, { useMemo, useState } from 'react';
import { Clock, MapPin, Pencil, Plus, Trash2, User, X } from 'lucide-react';
import { ScheduleItem } from '../types/database';
import {
  DAYS_OF_WEEK,
  addMinutesToTime,
  diffMinutesBetweenTimes,
  formatTimeShort,
  getTodayDayOfWeek,
} from '../lib/dateUtils';
import { broadcastGroupSync, getSupabaseClient } from '../lib/supabase';

interface ScheduleTabProps {
  groupId: string;
  schedule: ScheduleItem[];
  canEdit: boolean;
  onRefresh: () => Promise<void>;
}

interface LessonFormState {
  id: string | null;
  day_of_week: number;
  lesson_number: string;
  subject: string;
  lesson_type: string;
  teacher: string;
  start_time: string;
  duration_minutes: number;
  end_time: string;
  room: string;
}

export const ScheduleTab: React.FC<ScheduleTabProps> = ({
  groupId,
  schedule,
  canEdit,
  onRefresh,
}) => {
  const [selectedDay, setSelectedDay] = useState<number>(getTodayDayOfWeek());
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<LessonFormState>({
    id: null,
    day_of_week: getTodayDayOfWeek(),
    lesson_number: '1',
    subject: '',
    lesson_type: '',
    teacher: '',
    start_time: '08:00',
    duration_minutes: 90,
    end_time: '09:30',
    room: '',
  });

  const dayLessons = useMemo(
    () =>
      schedule
        .filter((item) => item.day_of_week === selectedDay)
        .sort((a, b) => {
          const numA = a.lesson_number ?? 99;
          const numB = b.lesson_number ?? 99;
          if (numA !== numB) return numA - numB;
          return a.start_time.localeCompare(b.start_time);
        }),
    [schedule, selectedDay]
  );

  const openCreateModal = () => {
    setError(null);
    const nextNum = dayLessons.length + 1;
    setForm({
      id: null,
      day_of_week: selectedDay,
      lesson_number: String(Math.min(8, nextNum)),
      subject: '',
      lesson_type: '',
      teacher: '',
      start_time: '08:00',
      duration_minutes: 90,
      end_time: addMinutesToTime('08:00', 90),
      room: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (item: ScheduleItem) => {
    setError(null);
    setForm({
      id: item.id,
      day_of_week: item.day_of_week,
      lesson_number: item.lesson_number ? String(item.lesson_number) : '',
      subject: item.subject,
      lesson_type: item.lesson_type || '',
      teacher: item.teacher || '',
      start_time: formatTimeShort(item.start_time),
      duration_minutes: item.duration_minutes,
      end_time: formatTimeShort(item.end_time),
      room: item.room || '',
    });
    setModalOpen(true);
  };

  const handleStartTimeChange = (newStart: string) => {
    setForm((prev) => ({
      ...prev,
      start_time: newStart,
      end_time: addMinutesToTime(newStart, prev.duration_minutes),
    }));
  };

  const handleDurationChange = (rawVal: string) => {
    const mins = Math.max(1, Math.min(600, parseInt(rawVal || '0', 10) || 1));
    setForm((prev) => ({
      ...prev,
      duration_minutes: mins,
      end_time: addMinutesToTime(prev.start_time, mins),
    }));
  };

  const handleEndTimeChange = (newEnd: string) => {
    setForm((prev) => {
      const calcDiff = diffMinutesBetweenTimes(prev.start_time, newEnd);
      return {
        ...prev,
        end_time: newEnd,
        duration_minutes: calcDiff ?? prev.duration_minutes,
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.subject.trim()) {
      setError('Укажите название предмета');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const parsedNum = parseInt(form.lesson_number, 10);
      const payload = {
        group_id: groupId,
        day_of_week: form.day_of_week,
        lesson_number: Number.isNaN(parsedNum) ? null : parsedNum,
        subject: form.subject.trim(),
        lesson_type: form.lesson_type.trim() || null,
        teacher: form.teacher.trim() || null,
        start_time: form.start_time,
        duration_minutes: form.duration_minutes,
        end_time: form.end_time,
        room: form.room.trim() || null,
      };

      if (form.id) {
        const { error: err } = await supabase
          .from('schedule_items')
          .update(payload)
          .eq('id', form.id);
        if (err) throw err;
      } else {
        const { error: err } = await supabase
          .from('schedule_items')
          .insert({ ...payload, source: 'manual' });
        if (err) throw err;
      }

      setModalOpen(false);
      await onRefresh();
      await broadcastGroupSync(groupId, 'schedule_items');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения занятия');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from('schedule_items')
        .delete()
        .eq('id', id);
      if (err) throw err;
      await onRefresh();
      await broadcastGroupSync(groupId, 'schedule_items');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка удаления занятия');
    }
  };

  return (
    <div className="space-y-4">
      {/* Выбор дня недели */}
      <div className="grid grid-cols-7 gap-1">
        {DAYS_OF_WEEK.map((day) => {
          const active = day.id === selectedDay;
          const count = schedule.filter((s) => s.day_of_week === day.id).length;
          return (
            <button
              key={day.id}
              type="button"
              onClick={() => setSelectedDay(day.id)}
              className={`min-h-[48px] min-w-0 px-1 rounded-[var(--radius-sm)] border flex flex-col items-center justify-center ${
                active
                  ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white font-bold'
                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <span className="text-xs leading-none">{day.short}</span>
              <span className="text-[11px] mt-1 opacity-80 leading-none">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Заголовок дня и кнопка добавления */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">
          {DAYS_OF_WEEK.find((d) => d.id === selectedDay)?.full}
        </h2>
        {canEdit && (
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[44px] px-3.5 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white text-sm font-semibold flex items-center gap-1.5"
          >
            <Plus size={18} />
            <span>Добавить пару</span>
          </button>
        )}
      </div>

      {error && !modalOpen && (
        <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white">
          {error}
        </div>
      )}

      {/* Список занятий */}
      {dayLessons.length === 0 ? (
        <div className="p-6 text-center rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
          На этот день занятий нет.
        </div>
      ) : (
        <div className="space-y-2.5">
          {dayLessons.map((lesson, idx) => (
            <div
              key={lesson.id}
              className="p-4 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs mb-1.5">
                  <span className="px-2 py-0.5 rounded bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-[var(--accent-bright)] font-bold">
                    {lesson.lesson_number ?? idx + 1} пара
                  </span>
                  {lesson.lesson_type && (
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-white font-semibold">
                      {lesson.lesson_type}
                    </span>
                  )}
                  <span className="flex items-center gap-1 text-[var(--accent-bright)] font-semibold">
                    <Clock size={13} className="shrink-0" />
                    {formatTimeShort(lesson.start_time)} – {formatTimeShort(lesson.end_time)}
                  </span>
                  {lesson.source === 'kubsu' && (
                    <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[11px]">
                      КубГУ
                    </span>
                  )}
                </div>

                <div className="text-base font-bold text-[var(--text-primary)] break-words">
                  {lesson.subject}
                </div>

                {lesson.teacher && (
                  <div className="flex items-center gap-1.5 text-sm text-[var(--text-secondary)] mt-1">
                    <User size={14} className="shrink-0 text-[var(--accent-bright)]" />
                    <span className="break-words">{lesson.teacher}</span>
                  </div>
                )}

                {lesson.room && (
                  <div className="flex items-center gap-1.5 text-sm text-[var(--text-secondary)] mt-0.5">
                    <MapPin size={14} className="shrink-0" />
                    <span>{lesson.room}</span>
                  </div>
                )}
              </div>

              {canEdit && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Редактировать занятие"
                    onClick={() => openEditModal(lesson)}
                    className="min-w-[44px] min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)]"
                  >
                    <Pencil size={17} />
                  </button>
                  <button
                    type="button"
                    aria-label="Удалить занятие"
                    onClick={() => void handleDelete(lesson.id)}
                    className="min-w-[44px] min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--accent-muted)] border border-[var(--accent-primary)] flex items-center justify-center text-white"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Модальное окно создания/редактирования пары */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-3 safe-top safe-bottom"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[var(--radius-lg)] p-5 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {form.id ? 'Редактировать занятие' : 'Новое занятие'}
              </h3>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => setModalOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] flex items-center justify-center"
              >
                <X size={20} />
              </button>
            </div>

            {error && (
              <div className="mb-3 p-3 rounded bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white">
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1">
                    День недели
                  </label>
                  <select
                    value={form.day_of_week}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        day_of_week: Number(e.target.value),
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1">
                    № пары
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={form.lesson_number}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, lesson_number: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-[var(--text-secondary)] mb-1">
                  Предмет
                </label>
                <input
                  type="text"
                  required
                  value={form.subject}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, subject: e.target.value }))
                  }
                  placeholder="Название дисциплины"
                  className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1">
                    Тип (ЛК / ПР / ЛР)
                  </label>
                  <input
                    type="text"
                    value={form.lesson_type}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, lesson_type: e.target.value }))
                    }
                    placeholder="ЛК"
                    className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-sm text-[var(--text-secondary)] mb-1">
                    Аудитория
                  </label>
                  <input
                    type="text"
                    value={form.room}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, room: e.target.value }))
                    }
                    placeholder="Ауд. 305"
                    className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-[var(--text-secondary)] mb-1">
                  Преподаватель (кто ведёт)
                </label>
                <input
                  type="text"
                  value={form.teacher}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, teacher: e.target.value }))
                  }
                  placeholder="Например: Яхутль Ю.А."
                  className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Начало
                  </label>
                  <input
                    type="time"
                    required
                    value={form.start_time}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                    className="w-full min-h-[44px] px-2 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Мин.
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    required
                    value={form.duration_minutes}
                    onChange={(e) => handleDurationChange(e.target.value)}
                    className="w-full min-h-[44px] px-2 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Конец
                  </label>
                  <input
                    type="time"
                    required
                    value={form.end_time}
                    onChange={(e) => handleEndTimeChange(e.target.value)}
                    className="w-full min-h-[44px] px-2 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 min-h-[48px] rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-semibold"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[48px] rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white font-semibold disabled:opacity-50"
                >
                  {saving ? 'Сохранение...' : 'Сохранить'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
