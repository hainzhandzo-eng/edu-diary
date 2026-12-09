import React, { useState } from 'react';
import { Lock, LogOut, RefreshCw, Shield } from 'lucide-react';
import { Profile } from '../types/database';
import { roleLabelRu } from '../lib/dateUtils';
import { getSupabaseClient } from '../lib/supabase';
import { AdminPanel } from './AdminPanel';

interface SettingsTabProps {
  groupId: string | null;
  groupName: string | null;
  currentProfile: Profile | null;
  isAdmin: boolean;
  onSwitchProfile: () => void;
  onLogout: () => void;
  onAdminAuthenticated: (token: string) => void;
  onSelectActiveGroup: (groupId: string, groupName: string) => void;
  onRefreshCurrentGroup: () => Promise<void>;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  groupId,
  groupName,
  currentProfile,
  isAdmin,
  onSwitchProfile,
  onLogout,
  onAdminAuthenticated,
  onSelectActiveGroup,
  onRefreshCurrentGroup,
}) => {
  const [adminPassword, setAdminPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!adminPassword) {
      setError('Введите пароль администратора');
      return;
    }
    setSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      // Серверная верификация пароля через PostgreSQL RPC (pgcrypto)
      const { data, error: rpcErr } = await supabase.rpc('verify_admin_password', {
        input_pass: adminPassword,
      });
      if (rpcErr) throw rpcErr;
      if (!data?.ok) {
        setError(data?.error || 'Неверный пароль администратора');
        return;
      }
      setAdminPassword('');
      onAdminAuthenticated(data.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка проверки пароля');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Текущий статус сессии */}
      <div className="p-4 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
        <div className="text-sm text-[var(--text-secondary)]">
          Текущая группа:{' '}
          <strong className="text-[var(--text-primary)]">
            {groupName || 'Не выбрана'}
          </strong>
        </div>
        <div className="text-sm text-[var(--text-secondary)]">
          Профиль:{' '}
          <strong className="text-[var(--text-primary)]">
            {isAdmin
              ? 'Администратор системы'
              : currentProfile
              ? `${currentProfile.full_name} (${roleLabelRu(currentProfile.role)})`
              : 'Не выбран'}
          </strong>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {!isAdmin && (
            <button
              type="button"
              onClick={onSwitchProfile}
              className="flex-1 min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-sm font-semibold flex items-center justify-center gap-1.5"
            >
              <RefreshCw size={16} />
              Сменить профиль
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="flex-1 min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-white text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            <LogOut size={16} />
            Выйти из аккаунта
          </button>
        </div>
      </div>

      {/* Раздел администратора */}
      {isAdmin ? (
        <AdminPanel
          activeGroupId={groupId}
          onSelectActiveGroup={onSelectActiveGroup}
          onRefreshCurrentGroup={onRefreshCurrentGroup}
        />
      ) : (
        <form
          onSubmit={handleAdminLogin}
          className="p-4 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
        >
          <div className="flex items-center gap-2 font-bold">
            <Shield size={18} className="text-[var(--accent-bright)]" />
            <span>Вход администратора</span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Для управления всеми 5 группами, паролями и назначением старост введите
            пароль администратора. Проверка выполняется на сервере.
          </p>

          {error && (
            <div className="p-3 rounded bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white">
              {error}
            </div>
          )}

          <input
            type="password"
            autoComplete="off"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            placeholder="Пароль администратора"
            className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Lock size={16} />
            {submitting ? 'Проверка...' : 'Войти в панель администратора'}
          </button>
        </form>
      )}
    </div>
  );
};
