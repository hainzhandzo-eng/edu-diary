import React, { useEffect, useState } from 'react';
import {
  MonitorSmartphone,
  RefreshCw,
  LogOut,
  Download,
  ShieldOff,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { UserRole } from '../types/database';
import { ROLE_LABELS } from '../lib/permissions';

interface ActiveSessionItem {
  token: string;
  account_id: string;
  login: string;
  full_name: string;
  role: UserRole;
  group_name: string | null;
  device_info: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  is_current: boolean;
}

interface AdminDevicesPanelProps {
  supabase: SupabaseClient;
}

function formatDateTimeRu(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AdminDevicesPanel: React.FC<AdminDevicesPanelProps> = ({ supabase }) => {
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadSessions = async () => {
    setLoading(true);
    setMessage(null);
    const { data, error } = await supabase.rpc('admin_list_active_sessions');
    setLoading(false);
    if (error) {
      setMessage('Ошибка загрузки: ' + error.message);
      return;
    }
    if (data?.ok && Array.isArray(data.sessions)) {
      setSessions(data.sessions as ActiveSessionItem[]);
    } else if (data?.error) {
      setMessage(data.error);
    }
  };

  useEffect(() => {
    loadSessions();
  }, [supabase]);

  const handleRevoke = async (s: ActiveSessionItem) => {
    if (!window.confirm(`Завершить сессию «${s.full_name}» (${s.device_info})?`)) return;
    setMessage(null);
    const { data } = await supabase.rpc('admin_revoke_session', { p_token: s.token });
    if (data?.ok) {
      setMessage('Сессия завершена');
      await loadSessions();
    } else if (data?.error) {
      setMessage(data.error);
    }
  };

  const handleRevokeAllOthers = async () => {
    if (!window.confirm('Завершить ВСЕ чужие активные сессии на всех устройствах?')) return;
    setMessage(null);
    const { data } = await supabase.rpc('admin_revoke_all_other_sessions');
    if (data?.ok) {
      setMessage(`Завершено чужих сессий: ${data.deleted ?? 0}`);
      await loadSessions();
    } else if (data?.error) {
      setMessage(data.error);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'ФИО',
      'Логин',
      'Роль',
      'Группа',
      'Устройство',
      'Вход',
      'Последняя активность',
      'Действует до',
    ];
    const rows = sessions.map((s) => [
      s.full_name,
      s.login,
      ROLE_LABELS[s.role] || s.role,
      s.group_name || 'Все группы',
      s.device_info,
      formatDateTimeRu(s.created_at),
      formatDateTimeRu(s.last_seen_at),
      formatDateTimeRu(s.expires_at),
    ]);
    const escapeCell = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' +
      [header, ...rows].map((row) => row.map(escapeCell).join(';')).join('\r\n');
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(`active-devices-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      total_active_sessions: sessions.length,
      sessions: sessions.map(({ token, ...rest }) => ({
        session_short_id: token.slice(0, 8),
        ...rest,
      })),
    };
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `active-devices-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
  };

  const uniqueAccounts = new Set(sessions.map((s) => s.account_id)).size;

  return (
    <section className="p-4 rounded-xl bg-bg-surface border border-line space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <MonitorSmartphone size={20} className="text-accent-bright shrink-0" />
          <div>
            <h2 className="text-base font-bold text-ink-primary">
              Активные устройства и сессии
            </h2>
            <p className="text-xs text-ink-secondary">
              Устройств: <span className="text-ink-primary font-semibold">{sessions.length}</span> •
              Учёток онлайн:{' '}
              <span className="text-ink-primary font-semibold">{uniqueAccounts}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadSessions}
          disabled={loading}
          className="touch-target px-3 py-1.5 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-primary flex items-center gap-1.5 shrink-0"
        >
          <RefreshCw size={14} />
          <span>{loading ? '...' : 'Обновить'}</span>
        </button>
      </div>

      {/* Экспорт вынесенной базы + экстренный сброс */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={sessions.length === 0}
          className="touch-target px-3 py-2 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-primary flex items-center gap-1.5 disabled:opacity-50"
        >
          <Download size={14} />
          <span>Выгрузить CSV (Excel)</span>
        </button>
        <button
          type="button"
          onClick={handleExportJson}
          disabled={sessions.length === 0}
          className="touch-target px-3 py-2 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-primary flex items-center gap-1.5 disabled:opacity-50"
        >
          <Download size={14} />
          <span>Выгрузить JSON</span>
        </button>
        {sessions.length > 1 && (
          <button
            type="button"
            onClick={handleRevokeAllOthers}
            className="touch-target px-3 py-2 rounded-lg bg-accent-muted border border-accent text-xs font-semibold text-accent-bright flex items-center gap-1.5"
          >
            <ShieldOff size={14} />
            <span>Завершить все чужие</span>
          </button>
        )}
      </div>

      {message && (
        <div className="p-2.5 rounded-lg bg-bg-elevated border border-accent text-xs text-ink-primary">
          {message}
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="text-xs text-ink-secondary">Нет активных сессий.</div>
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {sessions.map((s) => (
            <div
              key={s.token}
              className="p-3 rounded-lg bg-bg-primary border border-line flex items-start justify-between gap-2"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-sm text-ink-primary truncate">
                    {s.full_name}
                  </span>
                  {s.is_current && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-accent text-white">
                      Это устройство
                    </span>
                  )}
                </div>
                <div className="text-xs text-ink-secondary">
                  <span className="font-mono text-ink-primary">{s.login}</span> •{' '}
                  {ROLE_LABELS[s.role]}
                  {s.group_name ? ` • ${s.group_name}` : ''}
                </div>
                <div className="text-xs text-ink-primary">{s.device_info}</div>
                <div className="text-[11px] text-ink-muted">
                  Вход: {formatDateTimeRu(s.created_at)} • Активность:{' '}
                  {formatDateTimeRu(s.last_seen_at)}
                </div>
              </div>

              {!s.is_current && (
                <button
                  type="button"
                  onClick={() => handleRevoke(s)}
                  className="touch-target px-2.5 py-2 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-accent-bright flex items-center gap-1 shrink-0"
                  title="Завершить эту сессию"
                >
                  <LogOut size={14} />
                  <span>Выкинуть</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
