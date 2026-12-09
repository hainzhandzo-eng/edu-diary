import React from 'react';
import { LogOut, UserCheck, Users } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountRecord, GroupRecord, Profile } from '../types/database';
import { ROLE_LABELS, isAdminAccount } from '../lib/permissions';
import type { UiSettings } from '../lib/theme';
import { AppearancePanel } from './AppearancePanel';
import { AdminAccountsPanel } from './AdminAccountsPanel';
import { AdminDevicesPanel } from './AdminDevicesPanel';

interface SettingsTabProps {
  supabase: SupabaseClient;
  account: AccountRecord;
  groups: GroupRecord[];
  activeGroup: GroupRecord | null;
  onSelectGroup: (group: GroupRecord) => void;
  profiles: Profile[];
  uiSettings: UiSettings;
  onUiSettingsChange: (next: UiSettings) => void;
  onLogout: () => Promise<void>;
  onMutated: () => Promise<void>;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  supabase,
  account,
  groups,
  activeGroup,
  onSelectGroup,
  profiles,
  uiSettings,
  onUiSettingsChange,
  onLogout,
  onMutated,
}) => {
  const isAdmin = isAdminAccount(account);

  return (
    <div className="space-y-5">
      {/* 1. Кастомизация интерфейса (темы, манга/мемные обои, анимации) */}
      <AppearancePanel settings={uiSettings} onChange={onUiSettingsChange} />

      {/* 2. Текущая учётная запись */}
      <section className="p-4 rounded-xl bg-bg-surface border border-line space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck size={18} className="text-accent-bright" />
            <h2 className="text-base font-bold text-ink-primary">Учётная запись</h2>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="touch-target px-3 py-1.5 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-accent-bright flex items-center gap-1.5"
          >
            <LogOut size={14} />
            <span>Выйти</span>
          </button>
        </div>

        <div className="text-sm text-ink-secondary space-y-1">
          <div>
            ФИО: <span className="text-ink-primary font-semibold">{account.full_name}</span>
          </div>
          <div>
            Логин: <span className="text-ink-primary font-mono">{account.login}</span>
          </div>
          <div>
            Роль:{' '}
            <span className="text-ink-primary font-semibold">{ROLE_LABELS[account.role]}</span>
          </div>
          <div>
            Группа:{' '}
            <span className="text-ink-primary font-semibold">
              {isAdmin ? 'Все группы (Администратор)' : activeGroup?.name || 'Не назначена'}
            </span>
          </div>
        </div>

        {isAdmin && groups.length > 0 && (
          <div className="pt-2 border-t border-line space-y-1.5">
            <label className="text-xs font-semibold text-ink-secondary flex items-center gap-1.5">
              <Users size={14} className="text-accent-bright" />
              <span>Активная учебная группа (переключение для Админа)</span>
            </label>
            <select
              value={activeGroup?.id ?? ''}
              onChange={(e) => {
                const found = groups.find((g) => g.id === e.target.value);
                if (found) onSelectGroup(found);
              }}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* 3. Закрытый модуль администрирования (только для Администратора) */}
      {isAdmin && (
        <>
          <AdminAccountsPanel
            supabase={supabase}
            currentAccount={account}
            groups={groups}
            activeGroup={activeGroup}
            profiles={profiles}
            onMutated={onMutated}
          />
          <AdminDevicesPanel supabase={supabase} />
        </>
      )}
    </div>
  );
};
