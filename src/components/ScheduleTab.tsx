import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Clock,
  MapPin,
  User,
  X,
  SlidersHorizontal,
  RefreshCw,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ScheduleItem } from '../types/database';
import {
  DAYS_OF_WEEK,
  DEFAULT_LESSON_DURATION,
  computeDurationMinutes,
  computeEndTime,
  formatTimeShort,
  getTodayDayOfWeek,
} from '../lib/time';

interface ScheduleTabProps {
  supabase: SupabaseClient;
  groupId: string;
  items: ScheduleItem[];
  canEdit: boolean;
  onMutated: () => Promise<void>;
}

type ScheduleMode = 'manual' | 'auto';

type ExtendedScheduleItem = ScheduleItem & {
  source?: string | null;
  lesson_number?: number | null;
  lesson_type?: string | null;
};

interface FormState {
  id?: string;
  day_of_week: number;
  subject: string;
  teacher_name: string;
  start_time: string;
  duration_input: string;
  end_time: string;
  room: string;
}

const QUICK_DURATIONS = [45, 80, 90];

export const ScheduleTab: React.FC<ScheduleTabProps> = ({
  supabase,
  groupId,
  items,
  canEdit,
  onMutated,
}) => {
  const [selectedDay, setSelectedDay] = useState<number>(getTodayDayOfWeek());
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('manual');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [canSwitchMode, setCanSwitchMode] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [switchingMode, setSwitchingMode] = useState<boolean>(false);
  const [modeError, setModeError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({
    day_of_week: selectedDay,
    subject: '',
    teacher_name: '',
    start_time: '09:00',
    duration_input: String(DEFAULT_LESSON_DURATION),
    end_time: computeEndTime('09:00', DEFAULT_LESSON_DURATION),
    room: '',
  });

  // Модалка редактирования аудитории в авторежиме
  const [roomModalItem, setRoomModalItem] = useState<ExtendedScheduleItem | null>(null);
  const [roomInput, setRoomInput] = useState('');
  const [roomSaving, setRoomSaving] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);

  const loadScheduleSettings = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_group_schedule_settings', {
      p_group_id: groupId,
    });
    if (!error && data) {
      const row = Array.isArray(data) ? data[0] : data;
      if (row) {
        setScheduleMode(row.schedule_mode === 'auto' ? 'auto' : 'manual');
        setLastSyncedAt(row.last_synced_at ?? null);
        setCanSwitchMode(Boolean(row.can_switch));
      }
    }
  }, [supabase, groupId]);

  useEffect(() => {
    void loadScheduleSettings();
  }, [loadScheduleSettings]);

  const handleModeSwitch = async (nextMode: ScheduleMode) => {
    if (!canSwitchMode || nextMode === scheduleMode) return;
    setSwitchingMode(true);
    setModeError(null);
    const { data, error } = await supabase.rpc('set_group_schedule_mode', {
      p_group_id: groupId,
      p_mode: nextMode,
    });
    setSwitchingMode(false);
    if (error) {
      setModeError(error.message);
      return;
    }
    if (!data?.ok) {
      setModeError(data?.error || 'Не удалось переключить режим');
      return;
    }
    setScheduleMode(nextMode);
    await loadScheduleSettings();
    await onMutated();
  };

  const extItems = items as ExtendedScheduleItem[];
  const visibleItems =
    scheduleMode === 'auto'
      ? extItems.filter((i) => i.source === 'kubsu')
      : extItems.filter((i) => i.source !== 'kubsu');

  const canModifyManual = canEdit && scheduleMode === 'manual';

  const dayItems = visibleItems
    .filter((i) => i.day_of_week === selectedDay)
    .sort((a, b) => {
      const nA = a.lesson_number ?? 99;
      const nB = b.lesson_number ?? 99;
      if (nA !== nB) return nA - nB;
      return a.start_time.localeCompare(b.start_time);
    });

  const openCreate = () => {
    if (!canModifyManual) return;
    setFormError(null);
    setForm({
      day_of_week: selectedDay,
      subject: '',
      teacher_name: '',
      start_time: '09:00',
      duration_input: String(DEFAULT_LESSON_DURATION),
      end_time: computeEndTime('09:00', DEFAULT_LESSON_DURATION),
      room: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: ScheduleItem) => {
    if (!canModifyManual) return;
    setFormError(null);
    const start = formatTimeShort(item.start_time);
    const end = formatTimeShort(item.end_time);
    const dur = item.duration_minutes || computeDurationMinutes(start, end);
    setForm({
      id: item.id,
      day_of_week: item.day_of_week,
      subject: item.subject,
      teacher_name: item.teacher_name || '',
      start_time: start,
      duration_input: String(dur),
      end_time: end,
      room: item.room || '',
    });
    setModalOpen(true);
  };

  const openRoomEdit = (item: ExtendedScheduleItem) => {
    if (!canEdit) return;
    setRoomError(null);
    setRoomModalItem(item);
    setRoomInput(item.room || '');
  };

  const handleRoomSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !roomModalItem) return;
    setRoomSaving(true);
    setRoomError(null);

    const { error } = await supabase
      .from('schedule_items')
      .update({ room: roomInput.trim() || null })
      .eq('id', roomModalItem.id)
      .eq('group_id', groupId);

    setRoomSaving(false);
    if (error) {
      setRoomError(error.message);
      return;
    }

    setRoomModalItem(null);
    await onMutated();
  };

  const handleStartChange = (newStart: string) => {
    setForm((prev) => {
      const parsedDur = parseInt(prev.duration_input, 10);
      const safeDur =
        !Number.isNaN(parsedDur) && parsedDur >= 1 ? parsedDur : DEFAULT_LESSON_DURATION;
      return {
        ...prev,
        start_time: newStart,
        end_time: newStart.includes(':') ? computeEndTime(newStart, safeDur) : prev.end_time,
      };
    });
  };

  const handleDurationChange = (rawVal: string) => {
    const cleaned = rawVal.replace(/[^\d]/g, '').slice(0, 3);
    setForm((prev) => {
      const parsed = parseInt(cleaned, 10);
      if (Number.isNaN(parsed) || parsed < 1) {
        return { ...prev, duration_input: cleaned };
      }
      const clamped = Math.min(480, parsed);
      return {
        ...prev,
        duration_input: String(clamped),
        end_time: prev.start_time.includes(':')
          ? computeEndTime(prev.start_time, clamped)
          : prev.end_time,
      };
    });
  };

  const handleDurationPreset = (mins: number) => {
    setForm((prev) => ({
      ...prev,
      duration_input: String(mins),
      end_time: prev.start_time.includes(':')
        ? computeEndTime(prev.start_time, mins)
        : prev.end_time,
    }));
  };

  const handleEndChange = (newEnd: string) => {
    setForm((prev) => {
      if (!newEnd.includes(':') || !prev.start_time.includes(':')) {
        return { ...prev, end_time: newEnd };
      }
      const mins = computeDurationMinutes(prev.start_time, newEnd);
      return {
        ...prev,
        end_time: newEnd,
        duration_input: String(mins),
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canModifyManual) return;

    if (!form.subject.trim()) {
      setFormError('Укажите название предмета');
      return;
    }
    if (!form.start_time || !form.start_time.includes(':')) {
      setFormError('Укажите время начала пары');
      return;
    }

    const parsedDur = parseInt(form.duration_input, 10);
    const finalDuration =
      !Number.isNaN(parsedDur) && parsedDur >= 5
        ? Math.min(480, parsedDur)
        : DEFAULT_LESSON_DURATION;
    const finalEnd =
      form.end_time && form.end_time.includes(':')
        ? form.end_time
        : computeEndTime(form.start_time, finalDuration);

    setSaving(true);
    setFormError(null);

    const payload = {
      group_id: groupId,
      day_of_week: form.day_of_week,
      subject: form.subject.trim(),
      teacher_name: form.teacher_name.trim() || null,
      start_time: form.start_time,
      duration_minutes: finalDuration,
      end_time: finalEnd,
      room: form.room.trim() || null,
    };

    const res = form.id
      ? await supabase
          .from('schedule_items')
          .update(payload)
          .eq('id', form.id)
          .eq('group_id', groupId)
      : await supabase.from('schedule_items').insert({ ...payload, source: 'manual' });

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
    if (!canModifyManual) return;
    if (
      !window.confirm(
        'Удалить эту пару из расписания? Связанные ДЗ и отметки посещаемости тоже будут удалены.',
      )
    ) {
      return;
    }
    await supabase.from('schedule_items').delete().eq('id', id).eq('group_id', groupId);
    await onMutated();
  };

  return (
    <div className="space-y-4">
      {/* Настройки расписания: переключение доступно ТОЛЬКО Старосте и Администратору */}
      {canSwitchMode && (
        <div className="rounded-xl bg-bg-surface border border-line overflow-hidden">
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className="w-full touch-target px-4 py-3 flex items-center justify-between gap-2 text-left"
          >
            <span className="inline-flex items-center gap-2 text-sm font-bold text-ink-primary">
              <SlidersHorizontal size={16} className="text-accent-bright" />
              <span>Настройки расписания</span>
            </span>
            <span className="text-xs px-2.5 py-1 rounded-md bg-accent-muted border border-accent text-accent-bright font-semibold">
              {scheduleMode === 'auto' ? 'Автозаполнение' : 'Ручной режим'}
            </span>
          </button>

          {settingsOpen && (
            <div className="px-4 pb-4 pt-2 border-t border-line space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={switchingMode}
                  onClick={() => void handleModeSwitch('manual')}
                  className={`touch-target px-3 py-2 rounded-lg text-sm font-semibold border ${
                    scheduleMode === 'manual'
                      ? 'bg-accent text-white border-accent-bright'
                      : 'bg-bg-elevated text-ink-secondary border-line'
                  }`}
                >
                  Ручной режим
                </button>
                <button
                  type="button"
                  disabled={switchingMode}
                  onClick={() => void handleModeSwitch('auto')}
                  className={`touch-target px-3 py-2 rounded-lg text-sm font-semibold border ${
                    scheduleMode === 'auto'
                      ? 'bg-accent text-white border-accent-bright'
                      : 'bg-bg-elevated text-ink-secondary border-line'
                  }`}
                >
                  Автозаполнение
                </button>
              </div>
              <p className="text-xs text-ink-secondary leading-relaxed">
                {scheduleMode === 'manual'
                  ? 'Ручной режим (по умолчанию): пары, время, преподаватели и аудитории вводятся вручную. Автосинхронизация с cube.nlabs.su не перезаписывает эту группу.'
                  : 'Режим автозаполнения: расписание автоматически обновляется с cube.nlabs.su по воскресеньям. Аудитории можно указывать вручную — они сохраняются при обновлении.'}
              </p>
              {modeError && (
                <div className="p-2.5 rounded-lg bg-accent-muted border border-accent text-xs text-ink-primary">
                  {modeError}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {scheduleMode === 'auto' && (
        <div className="px-3.5 py-2.5 rounded-xl bg-bg-surface border border-line flex items-center justify-between gap-2 text-xs text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <RefreshCw size={14} className="text-accent-bright shrink-0" />
            <span>Автозаполнение с cube.nlabs.su</span>
          </span>
          {lastSyncedAt && (
            <span className="text-ink-muted shrink-0">
              {new Date(lastSyncedAt).toLocaleString('ru-RU', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
        </div>
      )}

      {/* Переключатель дней недели */}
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
        {canModifyManual && (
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
          {scheduleMode === 'auto' && visibleItems.length === 0
            ? 'Расписание с cube.nlabs.su ещё не загружено для этой группы.'
            : 'На этот день пар нет.'}
        </div>
      ) : (
        <div className="space-y-2.5">
          {dayItems.map((item, idx) => (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-bg-surface border border-line flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-accent-bright">
                  <span>Пара №{item.lesson_number ?? idx + 1}</span>
                  {item.lesson_type && (
                    <span className="px-1.5 py-0.5 rounded bg-bg-elevated border border-line text-ink-primary">
                      {item.lesson_type}
                    </span>
                  )}
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={14} />
                    {formatTimeShort(item.start_time)} – {formatTimeShort(item.end_time)} (
                    {item.duration_minutes} мин)
                  </span>
                </div>
                <div className="text-base font-bold text-ink-primary break-words">
                  {item.subject}
                </div>
                {item.teacher_name && (
                  <div className="text-xs text-ink-secondary flex items-center gap-1.5 break-words">
                    <User size={14} className="text-accent-bright shrink-0" />
                    <span>{item.teacher_name}</span>
                  </div>
                )}
                {item.room && (
                  <div className="text-xs text-ink-muted inline-flex items-center gap-1.5">
                    <MapPin size={14} className="shrink-0" />
                    <span>{item.room}</span>
                  </div>
                )}
              </div>

              {canModifyManual && (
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

              {canEdit && scheduleMode === 'auto' && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openRoomEdit(item)}
                    className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated border border-line text-ink-primary"
                    aria-label="Указать аудиторию"
                    title="Указать аудиторию"
                  >
                    <MapPin size={18} className="text-accent-bright" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Модальное окно редактирования аудитории (в авторежиме) */}
      {roomModalItem && canEdit && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="w-full max-w-md bg-bg-surface border border-line rounded-t-2xl sm:rounded-2xl p-5"
            style={{ paddingBottom: 'calc(var(--safe-bottom) + 20px)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-ink-primary">Аудитория</h3>
              <button
                type="button"
                onClick={() => setRoomModalItem(null)}
                className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated text-ink-secondary"
                aria-label="Закрыть"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleRoomSave} className="space-y-4">
              <div className="p-3 rounded-lg bg-bg-elevated border border-line space-y-1">
                <div className="text-xs font-semibold text-accent-bright">
                  {formatTimeShort(roomModalItem.start_time)} –{' '}
                  {formatTimeShort(roomModalItem.end_time)}
                </div>
                <div className="text-sm font-bold text-ink-primary break-words">
                  {roomModalItem.subject}
                </div>
              </div>

              <div>
                <label className="block text-sm text-ink-secondary mb-1">
                  Аудитория (сохранится при автообновлении)
                </label>
                <input
                  type="text"
                  autoFocus
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value)}
                  placeholder="например, Ауд. 313 / Онлайн"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                />
              </div>

              {roomError && (
                <div className="p-3 rounded-lg bg-accent-muted border border-accent text-sm text-ink-primary">
                  {roomError}
                </div>
              )}

              <button
                type="submit"
                disabled={roomSaving}
                className="w-full touch-target py-3 rounded-lg bg-accent hover:bg-accent-bright text-white font-semibold disabled:opacity-50"
              >
                {roomSaving ? 'Сохранение...' : 'Сохранить аудиторию'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Модальное окно создания / редактирования пары (только в ручном режиме) */}
      {modalOpen && canModifyManual && (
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

              <div>
                <label className="block text-sm text-ink-secondary mb-1">
                  Преподаватель (ФИО полностью, необязательно)
                </label>
                <input
                  type="text"
                  value={form.teacher_name}
                  onChange={(e) => setForm({ ...form, teacher_name: e.target.value })}
                  placeholder="например, Иванов Иван Иванович"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                />
              </div>

              <div className="space-y-2">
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
                      type="text"
                      inputMode="numeric"
                      required
                      value={form.duration_input}
                      onChange={(e) => handleDurationChange(e.target.value)}
                      placeholder="80"
                      className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-ink-secondary mb-1">Окончание</label>
                    <input
                      type="time"
                      required
                      value={form.end_time}
                      onChange={(e) => handleEndChange(e.target.value)}
                      className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-ink-muted mr-1">Быстро:</span>
                  {QUICK_DURATIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleDurationPreset(m)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                        form.duration_input === String(m)
                          ? 'bg-accent text-white border-accent-bright'
                          : 'bg-bg-elevated text-ink-secondary border-line'
                      }`}
                    >
                      {m} мин
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm text-ink-secondary mb-1">
                  Аудитория (необязательно)
                </label>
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
