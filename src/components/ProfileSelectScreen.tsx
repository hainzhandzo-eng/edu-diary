import React from 'react';
import { LogOut, Shield, UserCheck, User } from 'lucide-react';
import { Logo } from './Logo';
import { ROLE_LABELS } from '../lib/permissions';
import type { Profile } from '../types/database';

interface ProfileSelectScreenProps {
  groupName: string;
  profiles: Profile[];
  loading: boolean;
  onSelect: (profile: Profile) => void;
  onLogoutGroup: () => void;
}

export const ProfileSelectScreen: React.FC<ProfileSelectScreenProps> = ({
  groupName,
  profiles,
  loading,
  onSelect,
  onLogoutGroup,
}) => {
  return (
    <div
      className="min-h-[100dvh] flex flex-col bg-bg-primary px-4 py-6"
      style={{ paddingTop: 'calc(var(--safe-top) + 16px)', paddingBottom: 'calc(var(--safe-bottom) + 24px)' }}
    >
      <div className="w-full max-w-md mx-auto">
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3 min-w-0">
            <Logo size={44} className="shrink-0" />
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-ink-primary truncate">{groupName}</h1>
              <p className="text-xs text-ink-secondary">Выберите свой профиль</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogoutGroup}
            className="touch-target px-3 py-2 rounded-lg bg-bg-surface border border-line text-ink-secondary hover:text-ink-primary flex items-center gap-2 text-sm shrink-0"
            aria-label="Выйти из группы"
          >
            <LogOut size={18} />
            <span>Выход</span>
          </button>
        </div>

        {loading ? (
          <div className="p-6 text-center bg-bg-surface border border-line rounded-xl text-ink-secondary">
            Загрузка списка участников...
          </div>
        ) : profiles.length === 0 ? (
          <div className="p-6 text-center bg-bg-surface border border-line rounded-xl text-ink-secondary">
            В этой группе пока нет профилей. Добавьте их через панель Администратора.
          </div>
        ) : (
          <div className="space-y-2">
            {profiles.map((p) => {
              const Icon =
                p.role === 'headman' ? Shield : p.role === 'responsible' ? UserCheck : User;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelect(p)}
                  className="w-full touch-target p-4 rounded-xl bg-bg-surface border border-line hover:border-accent-bright text-left flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-bg-elevated border border-line flex items-center justify-center shrink-0 text-accent-bright">
                      <Icon size={20} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-ink-primary truncate">{p.full_name}</div>
                      <div className="text-xs text-ink-secondary mt-0.5">
                        {ROLE_LABELS[p.role]}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded bg-bg-elevated text-accent-bright shrink-0">
                    Войти
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
