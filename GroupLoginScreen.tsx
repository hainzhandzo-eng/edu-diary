import React, { useState } from 'react';
import { Lock, LogIn, Shield } from 'lucide-react';
import { AppLogo } from './AppLogo';
import { getSupabaseClient } from '../lib/supabase';

interface GroupLoginScreenProps {
  onGroupAuthenticated: (payload: {
    token: string;
    groupId: string;
    groupName: string;
  }) => void;
  onAdminAuthenticated: (payload: { token: string }) => void;
}

export const GroupLoginScreen: React.FC<GroupLoginScreenProps> = ({
  onGroupAuthenticated,
  onAdminAuthenticated,
}) => {
  const [mode, setMode] = useState<'group' | 'admin'>('group');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!login.trim() || !password) {
      setError('Введите логин и пароль группы');
      return;
    }
    setSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error: rpcErr } = await supabase.rpc('authenticate_group', {
        p_login: login.trim(),
        p_password: password,
      });
      if (rpcErr) throw rpcErr;
      if (!data?.ok) {
        setError(data?.error || 'Неверный логин или пароль группы');
        return;
      }
      onGroupAuthenticated({
        token: data.token,
        groupId: data.group_id,
        groupName: data.group_name,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка подключения к серверу');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!adminPassword) {
      setError('Введите пароль администратора');
      return;
    }
    setSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      // Проверка выполняется строго на сервере через PostgreSQL RPC (pgcrypto)
      const { data, error: rpcErr } = await supabase.rpc('verify_admin_password', {
        input_pass: adminPassword,
      });
      if (rpcErr) throw rpcErr;
      if (!data?.ok) {
        setError(data?.error || 'Неверный пароль администратора');
        return;
      }
      setAdminPassword('');
      onAdminAuthenticated({ token: data.token });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка проверки пароля');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] safe-top safe-bottom flex flex-col items-center justify-center px-4 py-8 bg-[var(--bg-primary)]">
      <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] p-6">
        <div className="flex items-center gap-3 mb-6">
          <AppLogo size={52} className="shrink-0" />
          <div>
            <h1 className="text-xl font-bold text-[var(--text-primary)] leading-tight">
              Электронный дневник
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              5 изолированных учебных групп
            </p>
          </div>
        </div>

        {/* Переключатель режима: Группа / Настройки (Админ) */}
        <div className="grid grid-cols-2 gap-2 mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('group');
              setError(null);
            }}
            className={`min-h-[44px] rounded-[var(--radius-sm)] font-semibold text-sm border flex items-center justify-center gap-2 ${
              mode === 'group'
                ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            <LogIn size={16} />
            Вход в группу
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('admin');
              setError(null);
            }}
            className={`min-h-[44px] rounded-[var(--radius-sm)] font-semibold text-sm border flex items-center justify-center gap-2 ${
              mode === 'admin'
                ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            <Shield size={16} />
            Администратор
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-[var(--radius-sm)] bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white"
          >
            {error}
          </div>
        )}

        {mode === 'group' ? (
          <form onSubmit={handleGroupSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="group-login"
                className="block text-sm text-[var(--text-secondary)] mb-1.5"
              >
                Логин группы
              </label>
              <input
                id="group-login"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder="Например: group1"
                className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="group-password"
                className="block text-sm text-[var(--text-secondary)] mb-1.5"
              >
                Пароль группы
              </label>
              <input
                id="group-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Введите пароль"
                className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <LogIn size={18} />
              {submitting ? 'Вход...' : 'Войти в группу'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleAdminSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-password"
                className="block text-sm text-[var(--text-secondary)] mb-1.5"
              >
                Пароль администратора
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="off"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Введите 10-значный пароль"
                className="w-full min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-primary)] border border-[var(--border-strong)] text-[var(--text-primary)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Lock size={18} />
              {submitting ? 'Проверка...' : 'Войти как администратор'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
