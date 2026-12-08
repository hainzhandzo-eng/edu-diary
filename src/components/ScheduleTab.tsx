import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Clock, MapPin, X } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ScheduleItem } from '../types/database';
import { DAYS_OF_WEEK, computeDurationMinutes, computeEndTime, formatTimeShort, getTodayDayOfWeek } from '../lib/time';

interface ScheduleTabProps {
  supabase: SupabaseClient;
  groupId: string;
  items: ScheduleItem[];
  canEdit: boolean;
  onMutated: () => Promise<void>;
}

interface FormState {
  id?: string;
  day_of_week: number;
  subject: string;
  start_time: string;
  duration_minutes: number;
  end_time: string;
  room: string;
}

export const ScheduleTab: React.FC<ScheduleTabProps> = ({
  supabase,
  groupId,
  items,
  canEdit,
  onMutated,
}) => {
  const [selectedDay, setSelectedDay] = useState<number>(getTodayDayOfWeek());
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({
    day_of_week: selectedDay,
    subject: '',
    start_time: '09:00',
    duration_minutes: 90,
    end_time: '10:30',
    room: '',
  });

  const dayItems = items
    .filter((i) => i.day_of_week === selectedDay)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));

  const openCreate = () => {
    setFormError(null);
    setForm({
      day_of_week: selectedDay,
      subject: '',
      start_time: '09:00',
      duration_minutes: 90,
      end_time: computeEndTime('09:00', 90),
      room: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: ScheduleItem) => {
    setFormError(null);
    setForm({
      id: item.id,
      day_of_week: item.day_of_week,
      subject: item.subject,
      start_time: formatTimeShort(item.start_time),
      duration_minutes: item.duration_minutes,
      end_time: formatTimeShort(item.end_time),
      room: item.room || '',
    });
    setModalOpen(true);
  };

  const handleStartChange = (newStart: string) => {
    setForm((prev) => ({
      ...prev,
      start_time: newStart,
      end_time: computeEndTime(newStart, prev.duration_minutes),
    }));
  };

 const handleDurationChange = (rawVal: string) => {
    const mins = Math.max(1, parseInt(rawVal || '0', 10) || 1);
    setForm((prev) => ({
      ...prev,
      duration_minutes: mins,
      end_time: computeEndTime(prev.start_time, mins),
    }));
  };

  const handleEndChange = (newEnd: string) => {
    setForm((prev) => ({
      ...prev,
      end_time: newEnd,
      duration_minutes: computeDurationMinutes(prev.start_time, newEnd),
    }));
  };
  const handleEndChange = (newEnd: string) => {
  setForm((prev) => ({
    ...prev,
    end_time: newEnd,
    duration_minutes: computeDurationMinutes(prev.start_time, newEnd),
  }));
};
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.subject.trim()) {
      setFormError('Укажите название предмета');
      return;
    }
    setSaving(true);
    setFormError(null);

    const payload = {
      group_id: groupId,
      day_of_week: form.day_of_week,
      subject: form.subject.trim(),
      start_time: form.start_time,
      duration_minutes: form.duration_minutes,
      end_time: form.end_time,
      room: form.room.trim() || null,
    };

    const res = form.id
      ? await supabase.from('schedule_items').update(payload).eq('id', form.id)
      : await supabase.from('schedule_items').insert(payload);

    setSaving(false);
    if (res.error) {
      setFormError(res.error.message);
      return;
    }

    setSelectedDay(form.day_of_week);
    setModalOpen(false);
    await onMutated();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Удалить эту пару из расписания? Связанные ДЗ и отметки посещаемости тоже будут удалены.')) {
      return;
    }
    await supabase.from('schedule_items').delete().eq('id', id);
    await onMutated();
  };

  return (
    <div className="space-y-4">
      {/* Переключатель дней недели (7 кнопок, >= 44px, без скролла и анимаций) */}
      <div className="grid grid-cols-7 gap-1">
        {DAYS_OF_WEEK.map((d) => {
          const active = selectedDay === d.value;
          return (
            <button
              key={d.value}
              type="button"
              onClick={() => setSelectedDay(d.value)}
              className={`touch-target rounded-lg text-sm font-bold border ${
                active
                  ? 'bg-accent text-white border-accent-bright'
                  : 'bg-bg-surface text-ink-secondary border-line'
              }`}
            >
              {d.short}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-ink-primary">
          {DAYS_OF_WEEK.find((d) => d.value === selectedDay)?.full}
        </h2>
        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="touch-target px-3 py-2 rounded-lg bg-accent hover:bg-accent-bright text-white text-sm font-semibold flex items-center gap-1.5"
          >
            <Plus size={18} />
            <span>Добавить пару</span>
          </button>
        )}
      </div>

      {dayItems.length === 0 ? (
        <div className="p-6 rounded-xl bg-bg-surface border border-line text-center text-ink-secondary">
          На этот день пар нет.
        </div>
      ) : (
        <div className="space-y-2.5">
          {dayItems.map((item, idx) => (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-bg-surface border border-line flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-accent-bright mb-1">
                  <span>Пара №{idx + 1}</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={14} />
                    {formatTimeShort(item.start_time)} – {formatTimeShort(item.end_time)} ({item.duration_minutes} мин)
                  </span>
                </div>
                <div className="text-base font-bold text-ink-primary break-words">{item.subject}</div>
                {item.room && (
                  <div className="mt-1 text-xs text-ink-secondary inline-flex items-center gap-1">
                    <MapPin size={14} />
                    <span>{item.room}</span>
                  </div>
                )}
              </div>

              {canEdit && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated border border-line text-ink-primary"
                    aria-label="Редактировать пару"
                  >
                    <Pencil size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated border border-line text-accent-bright"
                    aria-label="Удалить пару"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Модальное окно создания / редактирования пары */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full max-w-md bg-bg-surface border border-line rounded-t-2xl sm:rounded-2xl max-h-[92dvh] overflow-y-auto p-5"
            style={{ paddingBottom: 'calc(var(--safe-bottom) + 20px)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-ink-primary">
                {form.id ? 'Редактировать пару' : 'Новая пара'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated text-ink-secondary"
                aria-label="Закрыть"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm text-ink-secondary mb-1">День недели</label>
                <select
                  value={form.day_of_week}
                  onChange={(e) => setForm({ ...form, day_of_week: Number(e.target.value) })}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.full}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm text-ink-secondary mb-1">Предмет</label>
                <input
                  type="text"
                  required
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="например, Математический анализ"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs text-ink-secondary mb-1">Начало</label>
                  <input
                    type="time"
                    required
                    value={form.start_time}
                    onChange={(e) => handleStartChange(e.target.value)}
                    className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs text-ink-secondary mb-1">Длит. (мин)</label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    required
                    value={form.duration_minutes}
                   onChange={(e) => handleEndChange(e.target.value)}
                    className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs text-ink-secondary mb-1">Окончание</label>
                  <input
                    type="time"
                    required
                    value={form.end_time}
                    onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                    className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-ink-secondary mb-1">Аудитория (необязательно)</label>
                <input
                  type="text"
                  value={form.room}
                  onChange={(e) => setForm({ ...form, room: e.target.value })}
                  placeholder="Ауд. 305 / Онлайн"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-accent-muted border border-accent text-sm text-ink-primary">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full touch-target py-3 rounded-lg bg-accent hover:bg-accent-bright text-white font-semibold disabled:opacity-50"
              >
                {saving ? 'Сохранение...' : 'Сохранить'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
