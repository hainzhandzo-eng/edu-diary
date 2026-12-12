import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Bug,
  Check,
  Lightbulb,
  LogOut,
  MessageCircle,
  UserCheck,
  Users,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountRecord, GroupRecord, Profile, UserRole } from '../types/database';
import { ROLE_LABELS, isAdminAccount } from '../lib/permissions';
import type { UiSettings } from '../lib/theme';
import { AppearancePanel } from './AppearancePanel';
import { AdminAccountsPanel } from './AdminAccountsPanel';
import { AdminDevicesPanel } from './AdminDevicesPanel';
import { AdminMaintenancePanel } from './AdminMaintenancePanel';
import type { MaintenanceStatus } from './MaintenanceScreen';

const SUPPORT_TG_USERNAME = 'Herzd';

function buildTelegramSupportUrl(text: string): string {
  return `https://t.me/${SUPPORT_TG_USERNAME}?text=${encodeURIComponent(text)}`;
}

interface SettingsTabProps {
  supabase: SupabaseClient;
  account: AccountRecord;
  groups: GroupRecord[];
  activeGroup: GroupRecord | null;
  onSelectGroup: (group: GroupRecord) => void;
  profiles: Profile[];
  uiSettings: UiSettings;
  onUiSettingsChange: (next: UiSettings) => void;
  maintenance: MaintenanceStatus;
  onMaintenanceChange: (next: MaintenanceStatus) => void;
  onLogout: () => Promise<void>;
  onMutated: () => Promise<void>;
}

interface GroupMemberPerm {
  id: string;
  full_name: string;
  login: string;
  role: UserRole;
  can_manage_homework: boolean;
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
  maintenance,
  onMaintenanceChange,
  onLogout,
  onMutated,
}) => {
  const isAdmin = isAdminAccount(account);
  const isHeadman = account.role === 'headman';

  const [members, setMembers] = useState<GroupMemberPerm[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [permError, setPermError] = useState<string | null>(null);

  const loadGroupMembers = useCallback(async () => {
    if (!isHeadman || !activeGroup) return;
    setMembersLoading(true);
    setPermError(null);
    const { data, error } = await supabase.rpc('headman_list_group_accounts', {
      p_group_id: activeGroup.id,
    });
    setMembersLoading(false);
    if (error) {
      setPermError(error.message);
      return;
    }
    if (data?.ok && Array.isArray(data.accounts)) {
      setMembers(data.accounts as GroupMemberPerm[]);
    } else if (data?.error) {
      setPermError(data.error);
    }
  }, [supabase, isHeadman, activeGroup]);

  useEffect(() => {
    void loadGroupMembers();
  }, [loadGroupMembers]);

  const handleToggleHwPermission = async (member: GroupMemberPerm) => {
    setBusyId(member.id);
    setPermError(null);
    const nextVal = !member.can_manage_homework;

    const { data, error } = await supabase.rpc('headman_set_homework_permission', {
      p_account_id: member.id,
      p_can_manage_homework: nextVal,
    });

    setBusyId(null);
    if (error) {
      setPermError(error.message);
      return;
    }
    if (!data?.ok) {
      setPermError(data?.error || 'Не удалось обновить права');
      return;
    }

    setMembers((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, can_manage_homework: nextVal } : m)),
    );
    await onMutated();
  };

  const groupLabel = activeGroup?.name || account.group_name || 'не указана';
  const bugUrl = buildTelegramSupportUrl(
    `Привет! Нашёл(ла) ошибку в дневнике (группа: ${groupLabel}, логин: ${account.login}): `,
  );
  const ideaUrl = buildTelegramSupportUrl(
    `Привет! Есть предложение по улучшению дневника (группа: ${groupLabel}): `,
  );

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

      {/* 3. Техподдержка и предложения */}
      <section className="p-4 rounded-xl bg-bg-surface border border-line space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageCircle size={18} className="text-accent-bright shrink-0" />
            <h2 className="text-base font-bold text-ink-primary">Техподдержка</h2>
          </div>
          <a
            href={`https://t.me/${SUPPORT_TG_USERNAME}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-mono font-semibold text-accent-bright hover:underline"
          >
            @{SUPPORT_TG_USERNAME}
          </a>
        </div>

        <p className="text-xs text-ink-secondary leading-relaxed">
          Нашли баг, не сходится расписание или есть идея, как сделать дневник удобнее? Напишите в
          Telegram — поможем и доработаем.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <a
            href={bugUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="touch-target px-3 py-2.5 rounded-lg bg-bg-elevated border border-line hover:border-accent-bright text-xs font-semibold text-ink-primary flex items-center justify-center gap-2"
          >
            <Bug size={15} className="text-accent-bright shrink-0" />
            <span>Сообщить об ошибке</span>
          </a>
          <a
            href={ideaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="touch-target px-3 py-2.5 rounded-lg bg-bg-elevated border border-line hover:border-accent-bright text-xs font-semibold text-ink-primary flex items-center justify-center gap-2"
          >
            <Lightbulb size={15} className="text-accent-bright shrink-0" />
            <span>Предложить идею</span>
          </a>
        </div>
      </section>

      {/* 4. Панель Старосты: выдача прав на ведение ДЗ внутри своей группы */}
      {isHeadman && activeGroup && (
        <section className="p-4 rounded-xl bg-bg-surface border border-line space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-accent-bright shrink-0" />
            <div>
              <h2 className="text-base font-bold text-ink-primary">Права на выдачу ДЗ</h2>
              <p className="text-xs text-ink-secondary">
                Выберите участников группы {activeGroup.name}, которые смогут добавлять и
                редактировать домашние задания
              </p>
            </div>
          </div>

          {permError && (
            <div className="p-2.5 rounded-lg bg-accent-muted border border-accent text-xs text-ink-primary">
              {permError}
            </div>
          )}

          {membersLoading ? (
            <div className="text-xs text-ink-secondary">Загрузка списка группы...</div>
          ) : members.length === 0 ? (
            <div className="text-xs text-ink-secondary">
              В группе пока нет активных учётных записей студентов.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {members.map((m) => {
                const busy = busyId === m.id;
                return (
                  <div
                    key={m.id}
                    className="p-3 rounded-lg bg-bg-primary border border-line flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-ink-primary truncate">
                        {m.full_name}
                      </div>
                      <div className="text-xs text-ink-secondary">
                        <span className="font-mono text-ink-primary">{m.login}</span> •{' '}
                        {ROLE_LABELS[m.role]}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleHwPermission(m)}
                      className={`touch-target px-3 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 shrink-0 disabled:opacity-50 ${
                        m.can_manage_homework
                          ? 'bg-accent text-white border-accent-bright'
                          : 'bg-bg-elevated text-ink-secondary border-line'
                      }`}
                    >
                      {m.can_manage_homework && <Check size={14} />}
                      <span>{m.can_manage_homework ? 'Право на ДЗ' : 'Выдать ДЗ'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 5. Закрытый модуль администрирования (только для Администратора) */}
      {isAdmin && (
        <>
          <AdminMaintenancePanel
            supabase={supabase}
            status={maintenance}
            onUpdated={onMaintenanceChange}
          />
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
