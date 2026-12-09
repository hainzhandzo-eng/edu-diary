import React, { useMemo, useState } from 'react';
import { BookOpen, Calendar, Pencil, Plus, Trash2, X } from 'lucide-react';
import { HomeworkItem, Profile, ScheduleItem } from '../types/database';
import {
  DAYS_OF_WEEK,
  formatDateRu,
  formatTimeShort,
  getNextOccurrenceDate,
  getTodayISO,
} from '../lib/dateUtils';
import { sanitizeHomeworkHtml } from '../lib/sanitize';
import { broadcastGroupSync, getSupabaseClient } from '../lib/supabase';
import { RichTextEditor } from './RichTextEditor';

interface HomeworkTabProps {
  groupId: string;
  currentProfile: Profile | null;
  schedule: ScheduleItem[];
  homework: HomeworkItem[];
  profiles: Profile[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
}

export const HomeworkTab: React.FC<HomeworkTabProps> = ({
  groupId,
  currentProfile,
  schedule,
  homework,
  profiles,
  canManage,
  onRefresh,
}) => {
  const [showPast, setShowPast] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [scheduleItemId, setScheduleItemId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(getTodayISO());
  const [contentHtml, setContentHtml] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = getTodayISO();

  const scheduleMap = useMemo(() => {
    const map = new Map<string, ScheduleItem>();
    schedule.forEach((s) => map.set(s.id, s));
    return map;
  }, [schedule]);

  const profileMap = useMemo(() => {
    const map = new Map<string, Profile>();
    profiles.forEach((p) => map.set(p.id, p));
    return map;
  }, [profiles]);

  // Студентам по умолчанию показываем ДЗ к ближайшим/предстоящим занятиям
  const visibleHomework = useMemo(() => {
    return homework
      .filter((hw) => (showPast ? true : hw.due_date >= today))
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
  }, [homework, showPast, today]);

  const openNewHomework = () => {
    setError(null);
    const firstLesson = schedule[0];
    setEditingId(null);
    setScheduleItemId(firstLesson?.id || '');
    setDueDate(
      firstLesson ? getNextOccurrenceDate(firstLesson.day_of_week) : getTodayISO()
    );
    setContentHtml('');
    setEditorOpen(true);
  };

  const openEditHomework = (hw: HomeworkItem) => {
    setError(null);
    setEditingId(hw.id);
    setScheduleItemId(hw.schedule_item_id);
    setDueDate(hw.due_date);
    setContentHtml(hw.content_html);
    setEditorOpen(true);
  };

  const handleLessonSelectChange = (newLessonId: string) => {
    setScheduleItemId(newLessonId);
    const lesson = scheduleMap.get(newLessonId);
    if (lesson && !editingId) {
      setDueDate(getNextOccurrenceDate(lesson.day_of_week));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleItemId) {
      setError('Выберите предмет из расписания');
      return;
    }
    const cleanHtml = sanitizeHomeworkHtml(contentHtml);
    if (!cleanHtml.replace(/<[^>]*>/g, '').trim()) {
      setError('Введите текст домашнего задания');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const payload = {
        group_id: groupId,
        schedule_item_id: scheduleItemId,
        due_date: dueDate,
        content_html: cleanHtml,
        updated_by: currentProfile?.id ?? null,
        updated_at: new Date().toISOString(),
      };

      if (editingId) {
        const { error: err } = await supabase
          .from('homework')
          .update(payload)
          .eq('id', editingId);
        if (err) throw err;
      } else {
        const { error: err } = await supabase
          .from('homework')
          .upsert(payload, { onConflict: 'schedule_item_id,due_date' });
        if (err) throw err;
      }

      setEditorOpen(false);
      await onRefresh();
      await broadcastGroupSync(groupId, 'homework');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения ДЗ');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase.from('homework').delete().eq('id', id);
      if (err) throw err;
      await onRefresh();
      await broadcastGroupSync(groupId, 'homework');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка удаления ДЗ');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPast(false)}
            className={`min-h-[44px] px-3.5 rounded-[var(--radius-sm)] text-sm font-semibold border ${
              !showPast
                ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            Ближайшие
          </button>
          <button
            type="button"
            onClick={() => setShowPast(true)}
            className={`min-h-[44px] px-3.5 rounded-[var(--radius-sm)] text-sm font-semibold border ${
              showPast
                ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            Все ДЗ
          </button>
        </div>

        {canManage && (
          <button
            type="button"
            disabled={schedule.length === 0}
            onClick={openNewHomework}
            className="min-h-[44px] px-3.5 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus size={18} />
            <span>Добавить ДЗ</span>
          </button>
        )}
      </div>

      {error && !editorOpen && (
        <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white">
          {error}
        </div>
      )}

      {visibleHomework.length === 0 ? (
        <div className="p-6 text-center rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
          <BookOpen size={24} className="mx-auto mb-2 text-[var(--text-muted)]" />
          <p>Актуальных домашних заданий пока нет.</p>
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
                className="p-4 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
              >
                <div className="flex items-start justify-between gap-2 pb-2.5 mb-2.5 border-b border-[var(--border-subtle)]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-bright)]">
                      <Calendar size={14} className="shrink-0" />
                      <span>К {formatDateRu(hw.due_date)}</span>
                      {lesson && (
                        <span className="text-[var(--text-muted)]">
                          • {formatTimeShort(lesson.start_time)}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold mt-0.5 break-words">
                      {lesson ? lesson.subject : 'Предмет удалён'}
                    </h3>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label="Редактировать ДЗ"
                        onClick={() => openEditHomework(hw)}
                        className="min-w-[44px] min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center"
                      >
                        <Pencil size={17} />
                      </button>
                      <button
                        type="button"
                        aria-label="Удалить ДЗ"
                        onClick={() => void handleDelete(hw.id)}
                        className="min-w-[44px] min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--accent-muted)] border border-[var(--accent-primary)] flex items-center justify-center text-white"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Санитизированный HTML контент */}
                <div
                  className="hw-content"
                  dangerouslySetInnerHTML={{ __html: safeHtml }}
                />

                {author && (
                  <div className="mt-3 pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                    Обновил: {author.full_name}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Полноэкранная модалка Rich Text редактора (удобно с экранной клавиатурой) */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-[var(--bg-primary)] flex flex-col safe-top safe-bottom"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex items-center justify-between px-4 py-3 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] shrink-0">
            <h3 className="text-base font-bold">
              {editingId ? 'Редактировать ДЗ' : 'Новое домашнее задание'}
            </h3>
            <button
              type="button"
              aria-label="Закрыть редактор"
              onClick={() => setEditorOpen(false)}
              className="min-w-[44px] min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] flex items-center justify-center"
            >
              <X size={20} />
            </button>
          </div>

          <form
            onSubmit={handleSave}
            className="flex-1 overflow-y-auto p-4 space-y-4 max-w-2xl w-full mx-auto"
          >
            {error && (
              <div className="p-3 rounded bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm text-[var(--text-secondary)] mb-1">
                  Предмет
                </label>
                <select
                  value={scheduleItemId}
                  onChange={(e) => handleLessonSelectChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                >
                  {schedule.map((s) => {
                    const dayShort =
                      DAYS_OF_WEEK.find((d) => d.id === s.day_of_week)?.short || '';
                    return (
                      <option key={s.id} value={s.id}>
                        {dayShort} {formatTimeShort(s.start_time)} — {s.subject}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-sm text-[var(--text-secondary)] mb-1">
                  Дата занятия (к какому числу)
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm text-[var(--text-secondary)] mb-1.5">
                Текст задания (маркер, цвет, списки, ссылки)
              </label>
              <RichTextEditor
                initialHtml={contentHtml}
                onChange={setContentHtml}
              />
            </div>

            <div className="flex gap-2 pt-2 pb-6">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="flex-1 min-h-[48px] rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-semibold"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 min-h-[48px] rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white font-semibold disabled:opacity-50"
              >
                {saving ? 'Сохранение...' : 'Сохранить ДЗ'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
