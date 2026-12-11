import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Calendar, X, Check } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { HomeworkItem, Profile, ScheduleItem } from '../types/database';
import { RichTextEditor } from './RichTextEditor';
import { sanitizeHomeworkHtml } from '../lib/sanitize';
import { DAYS_OF_WEEK, formatRuDate, formatTimeShort, getTodayIsoDate } from '../lib/time';

type ScheduleItemWithNum = ScheduleItem & {
  lesson_number?: number | null;
};

interface HomeworkTabProps {
  supabase: SupabaseClient;
  groupId: string;
  accountId?: string;
  currentProfile: Profile | null;
  schedule: ScheduleItem[];
  homework: HomeworkItem[];
  profiles: Profile[];
  canManage: boolean;
  onMutated: () => Promise<void>;
}

/** Возвращает день недели (1 = Пн .. 7 = Вс) из YYYY-MM-DD в локальной таймзоне */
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

/** Прибавляет deltaDays к YYYY-MM-DD в локальной таймзоне */
function addDaysIso(baseIso: string, deltaDays: number): string {
  const parts = baseIso.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function loadDoneIds(accountId: string, groupId: string): Set<string> {
  try {
    const raw = localStorage.getItem(`edu_diary_done_hw_${accountId}_${groupId}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveDoneIds(accountId: string, groupId: string, ids: Set<string>): void {
  try {
    localStorage.setItem(
      `edu_diary_done_hw_${accountId}_${groupId}`,
      JSON.stringify(Array.from(ids)),
    );
  } catch {
    // ignore storage errors
  }
}

export const HomeworkTab: React.FC<HomeworkTabProps> = ({
  supabase,
  groupId,
  accountId = 'guest',
  currentProfile,
  schedule,
  homework,
  profiles,
  canManage,
  onMutated,
}) => {
  const [filterMode, setFilterMode] = useState<'upcoming' | 'all'>('upcoming');
  const [doneIds, setDoneIds] = useState<Set<string>>(() => loadDoneIds(accountId, groupId));

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [scheduleItemId, setScheduleItemId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(getTodayIsoDate());
  const [htmlContent, setHtmlContent] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = getTodayIsoDate();

  useEffect(() => {
    setDoneIds(loadDoneIds(accountId, groupId));
  }, [accountId, groupId]);

  const toggleDone = (hwId: string) => {
    setDoneIds((prev) => {
      const next = new Set(prev);
      if (next.has(hwId)) {
        next.delete(hwId);
      } else {
        next.add(hwId);
      }
      saveDoneIds(accountId, groupId, next);
      return next;
    });
  };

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

  const scheduleMap = useMemo(
    () => new Map(sortedSchedule.map((s) => [s.id, s])),
    [sortedSchedule],
  );
  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles],
  );

  // Ближайшие 6 дат (начиная с сегодня), в которые в расписании реально есть пары
  const quickDates = useMemo(() => {
    const daysWithLessons = new Set(sortedSchedule.map((s) => s.day_of_week));
    const list: { iso: string; dayShort: string; label: string }[] = [];
    if (daysWithLessons.size === 0) return list;

    for (let offset = 0; offset < 14 && list.length < 6; offset++) {
      const iso = addDaysIso(today, offset);
      const dow = getDayOfWeekFromIso(iso);
      if (!daysWithLessons.has(dow)) continue;
      const dayShort = DAYS_OF_WEEK.find((d) => d.value === dow)?.short || '';
      const shortDate = `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
      list.push({
        iso,
        dayShort,
        label: offset === 0 ? `Сегодня (${dayShort})` : `${dayShort} ${shortDate}`,
      });
    }
    return list;
  }, [sortedSchedule, today]);

  // Пары ТОЛЬКО для выбранной даты dueDate
  const selectedDayOfWeek = useMemo(() => getDayOfWeekFromIso(dueDate), [dueDate]);
  const selectedDayFull =
    DAYS_OF_WEEK.find((d) => d.value === selectedDayOfWeek)?.full || '';

  const daySchedule = useMemo(
    () => sortedSchedule.filter((s) => s.day_of_week === selectedDayOfWeek),
    [sortedSchedule, selectedDayOfWeek],
  );

  // Выбранный предмет всегда обязан принадлежать daySchedule
  const activeScheduleItemId = daySchedule.some((s) => s.id === scheduleItemId)
    ? scheduleItemId
    : (daySchedule[0]?.id || '');

  const visibleHomework = useMemo(() => {
    return homework
      .filter((hw) => (filterMode === 'upcoming' ? hw.due_date >= today : true))
      .sort((a, b) => {
        const doneA = doneIds.has(a.id) ? 1 : 0;
        const doneB = doneIds.has(b.id) ? 1 : 0;
        if (doneA !== doneB) return doneA - doneB;
        return a.due_date.localeCompare(b.due_date);
      });
  }, [homework, filterMode, today, doneIds]);

  const completedVisibleCount = visibleHomework.filter((hw) => doneIds.has(hw.id)).length;

  const openCreate = () => {
    setError(null);
    setEditingId(null);
    const defaultDate = quickDates[1]?.iso || quickDates[0]?.iso || today;
    const defaultDow = getDayOfWeekFromIso(defaultDate);
    const firstLesson = sortedSchedule.find((s) => s.day_of_week === defaultDow);
    setDueDate(defaultDate);
    setScheduleItemId(firstLesson?.id || '');
    setHtmlContent('<p></p>');
    setModalOpen(true);
  };

  const openEdit = (hw: HomeworkItem) => {
    setError(null);
    setEditingId(hw.id);
    setDueDate(hw.due_date);
    setScheduleItemId(hw.schedule_item_id);
    setHtmlContent(hw.content_html);
    setModalOpen(true);
  };

  const handleDateChange = (nextDate: string) => {
    setDueDate(nextDate);
    setError(null);
    const nextDow = getDayOfWeekFromIso(nextDate);
    const nextDayLessons = sortedSchedule.filter((s) => s.day_of_week === nextDow);
    if (!nextDayLessons.some((s) => s.id === scheduleItemId)) {
      setScheduleItemId(nextDayLessons[0]?.id || '');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dueDate) {
      setError('Укажите дату занятия.');
      return;
    }

    const chosenLesson = scheduleMap.get(activeScheduleItemId);
    const chosenDow = getDayOfWeekFromIso(dueDate);

    if (!chosenLesson || daySchedule.length === 0) {
      setError(
        `На ${selectedDayFull.toLowerCase()} (${formatRuDate(dueDate)}) в расписании нет пар. Выберите другой день.`,
      );
      return;
    }

    if (chosenLesson.day_of_week !== chosenDow) {
      setError(
        'Нельзя поставить ДЗ на эту дату: выбранной пары нет в расписании в этот день недели.',
      );
      return;
    }

    setSaving(true);
    setError(null);

    const cleanHtml = sanitizeHomeworkHtml(htmlContent);
    const payload = {
      group_id: groupId,
      schedule_item_id: activeScheduleItemId,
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
        <div className="flex items-center gap-1.5 flex-wrap">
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
          {visibleHomework.length > 0 && (
            <span className="text-xs text-ink-muted px-2">
              Выполнено: {completedVisibleCount}/{visibleHomework.length}
            </span>
          )}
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
            const isDone = doneIds.has(hw.id);
            const hwDow = getDayOfWeekFromIso(hw.due_date);
            const hwDayShort = DAYS_OF_WEEK.find((d) => d.value === hwDow)?.short || '';

            return (
              <article
                key={hw.id}
                className={`p-4 rounded-xl bg-bg-surface border space-y-2.5 transition-opacity ${
                  isDone ? 'border-line opacity-65' : 'border-line'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-bright">
                      <Calendar size={14} />
                      <span>
                        На {formatRuDate(hw.due_date)}
                        {hwDayShort ? ` (${hwDayShort})` : ''}
                      </span>
                      {lesson && (
                        <span className="text-ink-muted font-normal">
                          • {formatTimeShort(lesson.start_time)}
                        </span>
                      )}
                    </div>
                    <h3
                      className={`text-base font-bold break-words mt-0.5 ${
                        isDone ? 'line-through text-ink-secondary' : 'text-ink-primary'
                      }`}
                    >
                      {lesson?.subject || 'Предмет удалён'}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleDone(hw.id)}
                      className={`touch-target px-2.5 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 ${
                        isDone
                          ? 'bg-accent text-white border-accent-bright'
                          : 'bg-bg-elevated text-ink-secondary border-line'
                      }`}
                      aria-pressed={isDone}
                      title={isDone ? 'Снять отметку выполнения' : 'Отметить выполненным'}
                    >
                      <Check size={16} />
                      <span className="hidden sm:inline">
                        {isDone ? 'Выполнено' : 'Сделать'}
                      </span>
                    </button>

                    {canManage && (
                      <>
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
                      </>
                    )}
                  </div>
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

      {/* Модальное окно создания / редактирования ДЗ с выбором дня и привязкой к парам этого дня */}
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
              {/* 1. Выбор конкретной даты */}
              <div className="space-y-2">
                <label className="block text-sm text-ink-secondary">
                  Дата занятия ({selectedDayFull})
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                />

                {quickDates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {quickDates.map((qd) => (
                      <button
                        key={qd.iso}
                        type="button"
                        onClick={() => handleDateChange(qd.iso)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                          dueDate === qd.iso
                            ? 'bg-accent text-white border-accent-bright'
                            : 'bg-bg-elevated text-ink-secondary border-line'
                        }`}
                      >
                        {qd.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Выбор пары строго из расписания этого дня */}
              <div>
                <label className="block text-sm text-ink-secondary mb-1">
                  Пара за {selectedDayFull.toLowerCase()} ({daySchedule.length})
                </label>
                <select
                  required
                  value={activeScheduleItemId}
                  onChange={(e) => {
                    setScheduleItemId(e.target.value);
                    setError(null);
                  }}
                  disabled={daySchedule.length === 0}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary disabled:opacity-60"
                >
                  {daySchedule.length === 0 && (
                    <option value="">
                      На {selectedDayFull.toLowerCase()} пар нет
                    </option>
                  )}
                  {daySchedule.map((s, idx) => (
                    <option key={s.id} value={s.id}>
                      №{s.lesson_number ?? idx + 1} • {formatTimeShort(s.start_time)} — {s.subject}
                    </option>
                  ))}
                </select>

                {daySchedule.length === 0 && (
                  <p className="mt-1.5 text-xs text-accent-bright">
                    В этот день ({selectedDayFull.toLowerCase()}, {formatRuDate(dueDate)}) пар в
                    расписании нет — выберите дату с парами.
                  </p>
                )}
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
                disabled={saving || daySchedule.length === 0 || !activeScheduleItemId}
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
