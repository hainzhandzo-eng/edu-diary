import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Bug,
  Check,
  Lightbulb,
  LogOut,
  MessageCircle,
  MonitorSmartphone,
  Palette,
  Shield,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountRecord, GroupRecord, Profile, UserRole } from '../types/database';
import { ROLE_LABELS, canSwitchGroups, isAnyAdmin, isSeniorAdmin } from '../lib/permissions';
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

type SettingsSection =
  | 'profile'
  | 'appearance'
  | 'support'
  | 'headman'
  | 'accounts'
  | 'devices'
  | 'maintenance';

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
  const isSenior = isSeniorAdmin(account);
  const isAdmin = isAnyAdmin(account);
  const canSwitch = canSwitchGroups(account);
  const isHeadman = account.role === 'headman';

  const [section, setSection] = useState<SettingsSection>('profile');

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
    if (section === 'headman') {
      void loadGroupMembers();
    }
  }, [section, loadGroupMembers]);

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
    `Привет! Нашёл(ла) ошибку в сервисе (группа: ${groupLabel}, логин: ${account.login}): `,
  );
  const ideaUrl = buildTelegramSupportUrl(
    `Привет! Есть предложение по улучшению сервиса (группа: ${groupLabel}): `,
  );

  const baseTabs: {
    id: SettingsSection;
    label: string;
    icon: React.ComponentType<{ size?: string | number; className?: string }>;
  }[] = [
    { id: 'profile', label: 'Профиль', icon: UserCheck },
    { id: 'appearance', label: 'Оформление', icon: Palette },
    { id: 'support', label: 'Поддержка', icon: MessageCircle },
    ...(isHeadman && activeGroup
      ? [{ id: 'headman' as SettingsSection, label: 'Права ДЗ', icon: BookOpen }]
      : []),
  ];

  const adminTabs: {
    id: SettingsSection;
    label: string;
    icon: React.ComponentType<{ size?: string | number; className?: string }>;
    alertDot?: boolean;
  }[] = [
    { id: 'accounts', label: 'Учётки', icon: Users },
    ...(isSenior
      ? [
          { id: 'devices' as SettingsSection, label: 'Устройства', icon: MonitorSmartphone },
          {
            id: 'maintenance' as SettingsSection,
            label: 'Техработы',
            icon: Wrench,
            alertDot: maintenance.enabled,
          },
        ]
      : []),
  ];

  const tabBtnClass = (active: boolean) =>
    `touch-target px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 relative ${
      active
        ? 'bg-accent text-white border-accent-bright'
        : 'bg-bg-elevated text-ink-secondary border-line hover:text-ink-primary'
    }`;

  return (
    <div className="space-y-4">
      <nav
        aria-label="Разделы настроек"
        className="p-3 rounded-xl bg-bg-surface border border-line space-y-2.5"
      >
        <div
          className={`grid gap-1.5 ${
            baseTabs.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {baseTabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={tabBtnClass(section === id)}
            >
              <Icon size={15} className="shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {isAdmin && (
          <div className="pt-2 border-t border-line space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-ink-muted px-0.5">
              <Shield size={12} className="text-accent-bright" />
              <span>{isSenior ? 'Админ-панель (Старший)' : 'Админ-панель (Младший)'}</span>
            </div>
            <div className={`grid gap-1.5 ${adminTabs.length === 1 ? 'grid-cols-1' : 'grid-cols-3'}`}>
              {adminTabs.map(({ id, label, icon: Icon, alertDot }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(id)}
                  className={tabBtnClass(section === id)}
                >
                  <Icon size={15} className="shrink-0" />
                  <span className="truncate">{label}</span>
                  {alertDot && (
                    <span
                      className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                      title="Техработы активны"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </nav>

      {section === 'profile' && (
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
                {canSwitch ? 'Все группы' : activeGroup?.name || 'Не назначена'}
              </span>
            </div>
          </div>

          {canSwitch && groups.length > 0 && (
            <div className="pt-2 border-t border-line space-y-1.5">
              <label className="text-xs font-semibold text-ink-secondary flex items-center gap-1.5">
                <Users size={14} className="text-accent-bright" />
                <span>Активная учебная группа (переключение)</span>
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
      )}

      {section === 'appearance' && (
        <AppearancePanel settings={uiSettings} onChange={onUiSettingsChange} />
      )}

      {section === 'support' && (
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
            Нашли баг, не сходится расписание или есть идея, как сделать сервис удобнее? Напишите в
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
      )}

      {section === 'headman' && isHeadman && activeGroup && (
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
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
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

      {isAdmin && section === 'accounts' && (
        <AdminAccountsPanel
          supabase={supabase}
          currentAccount={account}
          groups={groups}
          activeGroup={activeGroup}
          profiles={profiles}
          onMutated={onMutated}
        />
      )}

      {isSenior && section === 'devices' && <AdminDevicesPanel supabase={supabase} />}

      {isSenior && section === 'maintenance' && (
        <AdminMaintenancePanel
          supabase={supabase}
          status={maintenance}
          onUpdated={onMaintenanceChange}
        />
      )}
    </div>
  );
};
