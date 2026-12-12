import React, { useState } from 'react';
import { Eye, EyeOff, UserCheck, X } from 'lucide-react';
import { Logo } from './Logo';
import { createScopedSupabase, getClientDeviceLabel } from '../lib/supabase';
import { ROLE_LABELS } from '../lib/permissions';
import type { AccountRecord, AuthSession, UserRole } from '../types/database';

interface GroupLoginScreenProps {
  onSuccess: (session: AuthSession) => void;
}

interface SavedCredential {
  login: string;
  password: string;
  full_name: string;
  role: UserRole;
  saved_at: number;
}

const SAVED_ACCOUNTS_KEY = 'edu_diary_saved_accounts_v1';
const REMEMBER_PREF_KEY = 'edu_diary_remember_pref_v1';

function loadSavedAccounts(): SavedCredential[] {
  try {
    const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedCredential =>
        Boolean(item && typeof item.login === 'string' && typeof item.password === 'string'),
    );
  } catch {
    return [];
  }
}

function saveAccountsList(list: SavedCredential[]): void {
  try {
    localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(list.slice(0, 6)));
  } catch {
    // ignore storage errors
  }
}

function loadRememberPref(): boolean {
  try {
    const raw = localStorage.getItem(REMEMBER_PREF_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

async function storeInBrowserPasswordManager(
  login: string,
  password: string,
  name: string,
): Promise<void> {
  try {
    const PasswordCredentialCtor = (
      window as unknown as {
        PasswordCredential?: new (init: {
          id: string;
          password: string;
          name?: string;
        }) => Credential;
      }
    ).PasswordCredential;

    if (PasswordCredentialCtor && navigator.credentials?.store) {
      const cred = new PasswordCredentialCtor({ id: login, password, name });
      await navigator.credentials.store(cred);
    }
  } catch {
    // ignore unsupported browsers
  }
}

/**
 * Централизованный экран входа по личному логину и паролю, выданному Администратором.
 * Поддерживает менеджер паролей браузера и локальный быстрый вход.
 */
export const GroupLoginScreen: React.FC<GroupLoginScreenProps> = ({ onSuccess }) => {
  const [savedAccounts, setSavedAccounts] = useState<SavedCredential[]>(() => loadSavedAccounts());
  const [login, setLogin] = useState(() => loadSavedAccounts()[0]?.login ?? '');
  const [password, setPassword] = useState(() => loadSavedAccounts()[0]?.password ?? '');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState<boolean>(() => loadRememberPref());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLogin = async (
    loginInput: string,
    passwordInput: string,
    shouldRemember: boolean,
  ) => {
    const cleanLogin = loginInput.trim();
    if (!cleanLogin || !passwordInput) {
      setError('Введите логин и пароль.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const client = createScopedSupabase();
      const { data, error: rpcError } = await client.rpc('login_account', {
        p_login: cleanLogin,
        p_password: passwordInput,
        p_device_info: getClientDeviceLabel(),
      });

      if (rpcError) {
        setError('Ошибка соединения с сервером: ' + rpcError.message);
      } else if (!data || !data.ok || !data.token || !data.account) {
        setError(data?.error || 'Неверный логин или пароль');
      } else {
        const account = data.account as AccountRecord;

        try {
          localStorage.setItem(REMEMBER_PREF_KEY, shouldRemember ? '1' : '0');
        } catch {
          // ignore
        }

        if (shouldRemember) {
          const nextList: SavedCredential[] = [
            {
              login: cleanLogin,
              password: passwordInput,
              full_name: account.full_name,
              role: account.role,
              saved_at: Date.now(),
            },
            ...savedAccounts.filter(
              (item) => item.login.toLowerCase() !== cleanLogin.toLowerCase(),
            ),
          ];
          saveAccountsList(nextList);
          setSavedAccounts(nextList);
          void storeInBrowserPasswordManager(cleanLogin, passwordInput, account.full_name);
        }

        onSuccess({
          token: data.token as string,
          account,
        });
      }
    } catch {
      setError('Не удалось выполнить вход. Проверьте подключение.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin(login, password, rememberMe);
  };

  const handleQuickLogin = async (item: SavedCredential) => {
    setLogin(item.login);
    setPassword(item.password);
    await performLogin(item.login, item.password, true);
  };

  const handleForgetAccount = (loginToRemove: string) => {
    const nextList = savedAccounts.filter(
      (item) => item.login.toLowerCase() !== loginToRemove.toLowerCase(),
    );
    saveAccountsList(nextList);
    setSavedAccounts(nextList);
    if (login.trim().toLowerCase() === loginToRemove.toLowerCase()) {
      setLogin('');
      setPassword('');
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
      <div className="w-full max-w-sm bg-bg-surface border border-line rounded-xl p-6 space-y-5">
        <div className="flex flex-col items-center text-center">
          <Logo size={76} className="mb-3" />
          <h1 className="text-xl font-bold text-ink-primary">Электронный дневник</h1>
          <p className="text-xs text-ink-secondary mt-1">
            Вход по учётной записи, выданной администратором
          </p>
        </div>

        {/* Сохранённые на этом устройстве учётные записи */}
        {savedAccounts.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-ink-secondary flex items-center gap-1.5">
              <UserCheck size={14} className="text-accent-bright" />
              <span>Быстрый вход на этом устройстве</span>
            </div>
            <div className="space-y-1.5">
              {savedAccounts.map((item) => (
                <div
                  key={item.login}
                  className="flex items-center gap-1.5 rounded-lg bg-bg-elevated border border-line overflow-hidden"
                >
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleQuickLogin(item)}
                    className="flex-1 min-w-0 px-3 py-2.5 text-left hover:bg-bg-primary/50 disabled:opacity-50"
                  >
                    <div className="text-sm font-semibold text-ink-primary truncate">
                      {item.full_name}
                    </div>
                    <div className="text-[11px] text-ink-secondary truncate">
                      <span className="font-mono text-ink-primary">{item.login}</span> •{' '}
                      {ROLE_LABELS[item.role] || item.role}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleForgetAccount(item.login)}
                    className="touch-target px-2.5 text-ink-muted hover:text-accent-bright flex items-center justify-center"
                    title="Забыть учётную запись на этом устройстве"
                    aria-label={`Забыть ${item.full_name}`}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <form method="post" autoComplete="on" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="acc-login" className="block text-sm font-medium text-ink-secondary mb-1">
              Логин
            </label>
            <input
              id="acc-login"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              placeholder="Введите логин"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary focus:outline-none focus:border-accent-bright"
            />
          </div>

          <div>
            <label
              htmlFor="acc-password"
              className="block text-sm font-medium text-ink-secondary mb-1"
            >
              Пароль
            </label>
            <div className="relative">
              <input
                id="acc-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-[44px] pl-3 pr-11 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary focus:outline-none focus:border-accent-bright"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-md text-ink-secondary hover:text-ink-primary"
                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-ink-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 accent-accent rounded"
            />
            <span>Запомнить логин и пароль на этом устройстве</span>
          </label>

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

        <div className="pt-2 border-t border-line text-center text-xs text-ink-muted">
          Проблемы со входом или есть вопрос?{' '}
          <a
            href="https://t.me/Herzd?text=%D0%9F%D1%80%D0%B8%D0%B2%D0%B5%D1%82!%20%D0%9D%D1%83%D0%B6%D0%BD%D0%B0%20%D0%BF%D0%BE%D0%BC%D0%BE%D1%89%D1%8C%20%D1%81%D0%BE%20%D0%B2%D1%85%D0%BE%D0%B4%D0%BE%D0%BC%20%D0%B2%20%D0%B4%D0%BD%D0%B5%D0%B2%D0%BD%D0%B8%D0%BA%3A%20"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-bright font-semibold hover:underline"
          >
            Написать @Herzd
          </a>
        </div>
      </div>
    </div>
  );
};
