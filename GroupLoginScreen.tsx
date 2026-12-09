import React, { useState } from 'react';
import { Logo } from './Logo';
import { createScopedSupabase, getClientDeviceLabel } from '../lib/supabase';
import type { AccountRecord, AuthSession } from '../types/database';

interface GroupLoginScreenProps {
  onSuccess: (session: AuthSession) => void;
}

/**
 * Централизованный экран входа по личному логину и паролю, выданному Администратором.
 * Самостоятельная регистрация, смена или восстановление пароля пользователями отключены.
 */
export const GroupLoginScreen: React.FC<GroupLoginScreenProps> = ({ onSuccess }) => {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const client = createScopedSupabase();
      const { data, error: rpcError } = await client.rpc('login_account', {
        p_login: login.trim(),
        p_password: password,
        p_device_info: getClientDeviceLabel(),
      });

      if (rpcError) {
        setError('Ошибка соединения с сервером: ' + rpcError.message);
      } else if (!data || !data.ok || !data.token || !data.account) {
        setError(data?.error || 'Неверный логин или пароль');
      } else {
        onSuccess({
          token: data.token as string,
          account: data.account as AccountRecord,
        });
      }
    } catch {
      setError('Не удалось выполнить вход. Проверьте подключение.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-[100dvh] flex flex-col items-center justify-center px-4 py-8 bg-transparent"
      style={{
        paddingTop: 'calc(var(--safe-top) + 24px)',
        paddingBottom: 'calc(var(--safe-bottom) + 24px)',
      }}
    >
      <div className="w-full max-w-sm bg-bg-surface border border-line rounded-xl p-6">
        <div className="flex flex-col items-center text-center mb-6">
          <Logo size={76} className="mb-3" />
          <h1 className="text-xl font-bold text-ink-primary">Электронный дневник</h1>
          <p className="text-xs text-ink-secondary mt-1">
            Вход по учётной записи, выданной администратором
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="acc-login" className="block text-sm font-medium text-ink-secondary mb-1">
              Логин
            </label>
            <input
              id="acc-login"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              required
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              placeholder="Введите логин"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary focus:outline-none focus:border-accent-bright"
            />
          </div>

          <div>
            <label htmlFor="acc-password" className="block text-sm font-medium text-ink-secondary mb-1">
              Пароль
            </label>
            <input
              id="acc-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary focus:outline-none focus:border-accent-bright"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-accent-muted border border-accent text-sm text-ink-primary">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full touch-target py-3 px-4 rounded-lg bg-accent hover:bg-accent-bright text-white font-semibold disabled:opacity-50"
          >
            {loading ? 'Проверка...' : 'Войти'}
          </button>
        </form>
      </div>
    </div>
  );
};
