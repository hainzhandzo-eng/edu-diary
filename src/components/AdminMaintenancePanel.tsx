import React, { useEffect, useState } from 'react';
import { Wrench, Power, PowerOff, Clock } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { MaintenanceStatus } from './MaintenanceScreen';

interface AdminMaintenancePanelProps {
  supabase: SupabaseClient;
  status: MaintenanceStatus;
  onUpdated: (next: MaintenanceStatus) => void;
}

const DEFAULT_MESSAGE =
  'Уважаемые студенты и преподаватели! Сейчас мы обновляем электронный дневник, чтобы сделать его ещё удобнее и стабильнее. Приносим извинения за временные неудобства.';

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export const AdminMaintenancePanel: React.FC<AdminMaintenancePanelProps> = ({
  supabase,
  status,
  onUpdated,
}) => {
  const [startsAt, setStartsAt] = useState<string>(() =>
    status.starts_at ? toLocalInputValue(new Date(status.starts_at)) : toLocalInputValue(new Date()),
  );
  const [endsAt, setEndsAt] = useState<string>(() =>
    status.ends_at
      ? toLocalInputValue(new Date(status.ends_at))
      : toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000)),
  );
  const [message, setMessage] = useState<string>(status.message || DEFAULT_MESSAGE);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (status.starts_at) setStartsAt(toLocalInputValue(new Date(status.starts_at)));
    if (status.ends_at) setEndsAt(toLocalInputValue(new Date(status.ends_at)));
    if (status.message) setMessage(status.message);
  }, [status.starts_at, status.ends_at, status.message]);

  const applyPresetMinutes = (minutes: number) => {
    const now = new Date();
    const end = new Date(now.getTime() + minutes * 60 * 1000);
    setStartsAt(toLocalInputValue(now));
    setEndsAt(toLocalInputValue(end));
    setFeedback(null);
  };

  const handleEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const startDate = startsAt ? new Date(startsAt) : new Date();
    const endDate = endsAt ? new Date(endsAt) : null;

    if (endDate && endDate.getTime() <= startDate.getTime()) {
      setFeedback('Время окончания должно быть позже времени начала.');
      return;
    }

    setSaving(true);
    const { data, error } = await supabase.rpc('admin_set_maintenance', {
      p_enabled: true,
      p_starts_at: startDate.toISOString(),
      p_ends_at: endDate ? endDate.toISOString() : null,
      p_message: message.trim() || DEFAULT_MESSAGE,
    });
    setSaving(false);

    if (error) {
      setFeedback('Ошибка: ' + error.message);
      return;
    }
    if (!data?.ok) {
      setFeedback(data?.error || 'Не удалось включить техработы.');
      return;
    }

    if (data.status) {
      onUpdated(data.status as MaintenanceStatus);
    }
    setFeedback('Режим технических работ включён.');
  };

  const handleDisable = async () => {
    setFeedback(null);
    setSaving(true);
    const { data, error } = await supabase.rpc('admin_set_maintenance', {
      p_enabled: false,
      p_starts_at: null,
      p_ends_at: null,
      p_message: message.trim() || DEFAULT_MESSAGE,
    });
    setSaving(false);

    if (error) {
      setFeedback('Ошибка: ' + error.message);
      return;
    }
    if (!data?.ok) {
      setFeedback(data?.error || 'Не удалось отключить техработы.');
      return;
    }

    if (data.status) {
      onUpdated(data.status as MaintenanceStatus);
    }
    setFeedback('Технические работы завершены — сайт открыт для всех.');
  };

  return (
    <section className="p-4 rounded-xl bg-bg-surface border border-line space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wrench size={18} className="text-accent-bright" />
          <h2 className="text-base font-bold text-ink-primary">Технические работы</h2>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
            status.enabled
              ? 'bg-accent-muted text-accent-bright border-accent'
              : 'bg-bg-elevated text-emerald-400 border-line'
          }`}
        >
          {status.enabled ? 'Активны (доступ только админам)' : 'Сайт открыт для всех'}
        </span>
      </div>

      <form onSubmit={handleEnable} className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs text-ink-secondary">
            <Clock size={13} />
            <span>Быстрый выбор длительности от текущего момента:</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: '30 мин', min: 30 },
              { label: '1 час', min: 60 },
              { label: '2 часа', min: 120 },
              { label: '4 часа', min: 240 },
            ].map((p) => (
              <button
                key={p.min}
                type="button"
                onClick={() => applyPresetMinutes(p.min)}
                className="px-2.5 py-1.5 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-secondary hover:text-ink-primary"
              >
                +{p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-ink-secondary mb-1">Начало техработ</label>
            <input
              type="datetime-local"
              required
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-sm text-ink-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-ink-secondary mb-1">Окончание техработ</label>
            <input
              type="datetime-local"
              required
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-sm text-ink-primary"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-ink-secondary mb-1">
            Сообщение для пользователей
          </label>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-bg-elevated border border-line text-sm text-ink-primary"
          />
        </div>

        {feedback && (
          <div className="p-2.5 rounded-lg bg-bg-elevated border border-line text-xs text-ink-primary">
            {feedback}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 min-w-[180px] touch-target px-4 py-2.5 rounded-lg bg-accent hover:bg-accent-bright text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Power size={16} />
            <span>{status.enabled ? 'Обновить время техработ' : 'Включить техработы'}</span>
          </button>

          {status.enabled && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDisable}
              className="flex-1 min-w-[180px] touch-target px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <PowerOff size={16} />
              <span>Отключить техработы</span>
            </button>
          )}
        </div>
      </form>
    </section>
  );
};
