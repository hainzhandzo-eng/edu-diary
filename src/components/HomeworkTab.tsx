import React, { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Calendar, X } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { HomeworkItem, Profile, ScheduleItem } from '../types/database';
import { RichTextEditor } from './RichTextEditor';
import { sanitizeHomeworkHtml } from '../lib/sanitize';
import { DAYS_OF_WEEK, formatRuDate, getNextLessonDate, getTodayIsoDate } from '../lib/time';

type ScheduleItemWithNum = ScheduleItem & {
  lesson_number?: number | null;
};

interface HomeworkTabProps {
  supabase: SupabaseClient;
  groupId: string;
  currentProfile: Profile | null;
  schedule: ScheduleItem[];
  homework: HomeworkItem[];
  profiles: Profile[];
  canManage: boolean;
  onMutated: () => Promise<void>;
}

export const HomeworkTab: React.FC<HomeworkTabProps> = ({
  supabase,
  groupId,
  currentProfile,
  schedule,
  homework,
  profiles,
  canManage,
  onMutated,
}) => {
  const [filterMode, setFilterMode] = useState<'upcoming' | 'all'>('upcoming');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [scheduleItemId, setScheduleItemId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(getTodayIsoDate());
  const [htmlContent, setHtmlContent] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = getTodayIsoDate();

  const sortedSchedule = useMemo(() => {
    return [...(schedule as ScheduleItemWithNum[])].sort((a, b) => {
      if (a.day_of_week !== b.day_of_week) {
        return a.day_of_week - b.day_of_week;
      }
      const numA = a.lesson_number ?? 99;
      const numB = b.lesson_number ?? 99;
      if (numA !== numB) {
        return numA - numB;
      }
      return a.start_time.localeCompare(b.start_time);
    });
  }, [schedule]);

  const groupedSchedule = useMemo(() => {
    return DAYS_OF_WEEK.map((day) => ({
      day,
      items: sortedSchedule.filter((s) => s.day_of_week === day.value),
    })).filter((g) => g.items.length > 0);
  }, [sortedSchedule]);

  const scheduleMap = new Map(sortedSchedule.map((s) => [s.id, s]));
  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  const visibleHomework = homework
    .filter((hw) => (filterMode === 'upcoming' ? hw.due_date >= today : true))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const openCreate = () => {
    setError(null);
    setEditingId(null);
    const first = sortedSchedule[0];
    setScheduleItemId(first?.id || '');
    setDueDate(first ? getNextLessonDate(first.day_of_week) : today);
    setHtmlContent('<p></p>');
    setModalOpen(true);
  };

  const openEdit = (hw: HomeworkItem) => {
    setError(null);
    setEditingId(hw.id);
    setScheduleItemId(hw.schedule_item_id);
    setDueDate(hw.due_date);
    setHtmlContent(hw.content_html);
    setModalOpen(true);
  };

  const handleScheduleChange = (id: string) => {
    setScheduleItemId(id);
    const item = scheduleMap.get(id);
    if (item && !editingId) {
      setDueDate(getNextLessonDate(item.day_of_week));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleItemId) {
      setError('Сначала добавьте хотя бы один предмет в расписание.');
      return;
    }

    setSaving(true);
    setError(null);

    const cleanHtml = sanitizeHomeworkHtml(htmlContent);
    const payload = {
      group_id: groupId,
      schedule_item_id: scheduleItemId,
      due_date: dueDate,
      content_html: cleanHtml,
      updated_by: currentProfile?.id || null,
    };

    const res = editingId
      ? await supabase.from('homework').update(payload).eq('id', editingId)
      : await supabase.from('homework').insert(payload);

    setSaving(false);
    if (res.error) {
      setError(res.error.message);
      return;
    }

    setModalOpen(false);
    await onMutated();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Удалить домашнее задание?')) return;
    await supabase.from('homework').delete().eq('id', id);
    await onMutated();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode('upcoming')}
            className={`touch-target px-3 py-2 rounded-lg text-sm font-semibold border ${
              filterMode === 'upcoming'
                ? 'bg-accent text-white border-accent-bright'
                : 'bg-bg-surface text-ink-secondary border-line'
            }`}
          >
            Ближайшие
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`touch-target px-3 py-2 rounded-lg text-sm font-semibold border ${
              filterMode === 'all'
                ? 'bg-accent text-white border-accent-bright'
                : 'bg-bg-surface text-ink-secondary border-line'
            }`}
          >
            Все ДЗ
          </button>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="touch-target px-3 py-2 rounded-lg bg-accent hover:bg-accent-bright text-white text-sm font-semibold flex items-center gap-1.5"
          >
            <Plus size={18} />
            <span>Добавить ДЗ</span>
          </button>
        )}
      </div>

      {visibleHomework.length === 0 ? (
        <div className="p-6 rounded-xl bg-bg-surface border border-line text-center text-ink-secondary">
          Домашних заданий пока нет.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleHomework.map((hw) => {
            const lesson = scheduleMap.get(hw.schedule_item_id);
            const author = hw.updated_by ? profileMap.get(hw.updated_by) : null;
            const safeHtml = sanitizeHomeworkHtml(hw.content_html);

            return (
              <article
                key={hw.id}
                className="p-4 rounded-xl bg-bg-surface border border-line space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-bright">
                      <Calendar size={14} />
                      <span>На {formatRuDate(hw.due_date)}</span>
                    </div>
                    <h3 className="text-base font-bold text-ink-primary break-words mt-0.5">
                      {lesson?.subject || 'Предмет удалён'}
                    </h3>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(hw)}
                        className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated border border-line text-ink-primary"
                        aria-label="Редактировать ДЗ"
                      >
                        <Pencil size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(hw.id)}
                        className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated border border-line text-accent-bright"
                        aria-label="Удалить ДЗ"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  )}
                </div>

                <div
                  className="hw-content text-sm text-ink-primary bg-bg-primary/70 border border-line rounded-lg p-3 break-words"
                  dangerouslySetInnerHTML={{ __html: safeHtml }}
                />

                {author && (
                  <div className="text-xs text-ink-muted">
                    Обновил(а): {author.full_name}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Модальное окно создания / редактирования ДЗ с Rich Text редактором */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full max-w-lg bg-bg-surface border border-line rounded-t-2xl sm:rounded-2xl max-h-[94dvh] overflow-y-auto p-4 sm:p-5"
            style={{ paddingBottom: 'calc(var(--safe-bottom) + 20px)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-ink-primary">
                {editingId ? 'Редактировать ДЗ' : 'Новое домашнее задание'}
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
                <label className="block text-sm text-ink-secondary mb-1">Предмет</label>
                <select
                  required
                  value={scheduleItemId}
                  onChange={(e) => handleScheduleChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                >
                  {sortedSchedule.length === 0 && (
                    <option value="">Нет предметов в расписании</option>
                  )}
                  {groupedSchedule.map(({ day, items }) => (
                    <optgroup key={day.value} label={day.full}>
                      {items.map((s) => (
                        <option key={s.id} value={s.id}>
                          {day.short} — {s.subject} ({s.start_time.slice(0, 5)})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm text-ink-secondary mb-1">
                  Дата следующего занятия
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                />
              </div>

              <div>
                <label className="block text-sm text-ink-secondary mb-1">Текст задания</label>
                <RichTextEditor
                  key={editingId || 'new'}
                  initialHtml={htmlContent}
                  onChange={setHtmlContent}
                />
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-accent-muted border border-accent text-sm text-ink-primary">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full touch-target py-3 rounded-lg bg-accent hover:bg-accent-bright text-white font-semibold disabled:opacity-50"
              >
                {saving ? 'Сохранение...' : 'Сохранить ДЗ'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
