import React, { useEffect, useState } from 'react';
import { Wrench, Clock, RefreshCw, ShieldCheck } from 'lucide-react';

export interface MaintenanceStatus {
  enabled: boolean;
  starts_at: string | null;
  ends_at: string | null;
  message: string;
  updated_at?: string | null;
}

interface MaintenanceScreenProps {
  status: MaintenanceStatus;
  onRefresh: () => Promise<void> | void;
  onAdminLoginClick: () => void;
  showAdminLoginButton: boolean;
  nonAdminNotice?: string | null;
}

function formatDateTimeRu(iso: string | null): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString('ru-RU', {
      day: '2-digit',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatTimeOnly(iso: string | null): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function isSameLocalDay(aIso: string | null, bIso: string | null): boolean {
  if (!aIso || !bIso) return false;
  const a = new Date(aIso);
  const b = new Date(bIso);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatRemaining(endsAt: string | null, nowMs: number): string | null {
  if (!endsAt) return null;
  const diff = new Date(endsAt).getTime() - nowMs;
  if (diff <= 0) return 'менее минуты';
  const totalMin = Math.ceil(diff / 60000);
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours > 0 && mins > 0) return `${hours} ч ${mins} мин`;
  if (hours > 0) return `${hours} ч`;
  return `${mins} мин`;
}

export const MaintenanceScreen: React.FC<MaintenanceScreenProps> = ({
  status,
  onRefresh,
  onAdminLoginClick,
  showAdminLoginButton,
  nonAdminNotice,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const handleCheck = async () => {
    setChecking(true);
    try {
      await onRefresh();
    } finally {
      setChecking(false);
    }
  };

  const sameDay = isSameLocalDay(status.starts_at, status.ends_at);
  const remaining = formatRemaining(status.ends_at, nowMs);

  return (
    <div className="min-h-[100dvh] bg-bg-primary text-ink-primary flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-bg-surface border border-line p-6 space-y-5 text-center shadow-2xl">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-accent-muted border border-accent flex items-center justify-center text-accent-bright">
          <Wrench size={28} />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-bold text-ink-primary">
            Проводятся технические работы
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            {status.message ||
              'Уважаемые студенты и преподаватели! Сейчас мы обновляем электронный дневник, чтобы сделать его ещё удобнее и стабильнее. Приносим извинения за временные неудобства.'}
          </p>
        </div>

        {(status.starts_at || status.ends_at) && (
          <div className="p-4 rounded-xl bg-bg-elevated border border-line space-y-2 text-left">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-accent-bright">
              <Clock size={14} />
              <span>Время недоступности сайта</span>
            </div>

            {status.starts_at && status.ends_at ? (
              sameDay ? (
                <p className="text-sm font-semibold text-ink-primary">
                  С {formatDateTimeRu(status.starts_at)} до {formatTimeOnly(status.ends_at)}
                </p>
              ) : (
                <div className="text-sm font-semibold text-ink-primary space-y-0.5">
                  <div>С: {formatDateTimeRu(status.starts_at)}</div>
                  <div>По: {formatDateTimeRu(status.ends_at)}</div>
                </div>
              )
            ) : status.ends_at ? (
              <p className="text-sm font-semibold text-ink-primary">
                Ориентировочно до {formatDateTimeRu(status.ends_at)}
              </p>
            ) : (
              <p className="text-sm font-semibold text-ink-primary">
                Начались в {formatDateTimeRu(status.starts_at)}
              </p>
            )}

            {remaining && (
              <p className="text-xs text-ink-muted">
                Ориентировочно осталось: <span className="text-ink-secondary font-medium">{remaining}</span>
              </p>
            )}
          </div>
        )}

        {nonAdminNotice && (
          <div className="p-3 rounded-lg bg-accent-muted border border-accent text-xs text-ink-primary">
            {nonAdminNotice}
          </div>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={handleCheck}
            disabled={checking}
            className="w-full touch-target py-3 rounded-xl bg-accent hover:bg-accent-bright text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <RefreshCw size={16} className={checking ? 'animate-spin' : ''} />
            <span>{checking ? 'Проверяем доступность...' : 'Проверить доступность'}</span>
          </button>

          {showAdminLoginButton && (
            <button
              type="button"
              onClick={onAdminLoginClick}
              className="w-full touch-target py-2.5 rounded-xl bg-bg-elevated border border-line text-xs font-semibold text-ink-secondary hover:text-ink-primary flex items-center justify-center gap-1.5"
            >
              <ShieldCheck size={15} />
              <span>Вход для администратора</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
