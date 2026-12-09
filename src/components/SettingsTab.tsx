import React, { useEffect, useState } from 'react';
import { ShieldAlert, LogOut, Users, KeyRound, Plus, Trash2, ArrowRightLeft } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { GroupRecord, GroupSession, Profile, UserRole } from '../types/database';
import { ROLE_LABELS, canDelegatePermissions } from '../lib/permissions';
import type { UiSettings } from '../lib/theme';
import { AppearancePanel } from './AppearancePanel';

interface SettingsTabProps {
  supabase: SupabaseClient;
  groupSession: GroupSession;
  currentProfile: Profile | null;
  profiles: Profile[];
  isAdmin: boolean;
  uiSettings: UiSettings;
  onUiSettingsChange: (next: UiSettings) => void;
  onAdminAuthenticated: (adminToken: string) => void;
  onAdminLogout: () => void;
  onSwitchProfile: () => void;
  onLogoutGroup: () => void;
  onSwitchGroupAsAdmin: (session: GroupSession) => void;
  onMutated: () => Promise<void>;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  supabase,
  groupSession,
  currentProfile,
  profiles,
  isAdmin,
  uiSettings,
  onUiSettingsChange,
  onAdminAuthenticated,
  onAdminLogout,
  onSwitchProfile,
  onLogoutGroup,
  onSwitchGroupAsAdmin,
  onMutated,
}) => {
  const [adminPassword, setAdminPassword] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);

  const [allGroups, setAllGroups] = useState<GroupRecord[]>([]);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [adminMessage, setAdminMessage] = useState<string | null>(null);

  const [newFullName, setNewFullName] = useState('');
  const [newGroupId, setNewGroupId] = useState(groupSession.group_id);
  const [newRole, setNewRole] = useState<UserRole>('student');

  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupLogin, setEditGroupLogin] = useState('');
  const [editGroupPassword, setEditGroupPassword] = useState('');

  const showHeadmanPanel = canDelegatePermissions(currentProfile, isAdmin);
  const delegatableMembers = profiles.filter(
    (p) => p.role === 'student' || p.role === 'responsible',
  );

  const loadAdminData = async () => {
    if (!isAdmin) return;
    const [gRes, pRes] = await Promise.all([
      supabase.rpc('admin_list_groups'),
      supabase.rpc('admin_list_all_profiles'),
    ]);
    if (gRes.data) setAllGroups(gRes.data as GroupRecord[]);
    if (pRes.data) setAllProfiles(pRes.data as Profile[]);
  };

  useEffect(() => {
    if (isAdmin) {
      loadAdminData();
    }
  }, [isAdmin, supabase]);

  const handleVerifyAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminLoading(true);

    const { data, error } = await supabase.rpc('verify_admin_password', {
      input_pass: adminPassword,
    });

    setAdminLoading(false);
    setAdminPassword('');

    if (error) {
      setAdminError('Ошибка сервера: ' + error.message);
      return;
    }
    if (!data || !data.ok || !data.token) {
      setAdminError(data?.error || 'Неверный пароль администратора');
      return;
    }
    onAdminAuthenticated(data.token);
  };

  const handleTogglePermission = async (
    target: Profile,
    field: 'can_manage_homework' | 'can_mark_attendance' | 'can_edit_schedule',
  ) => {
    const next = {
      can_manage_homework: target.can_manage_homework,
      can_mark_attendance: target.can_mark_attendance,
      can_edit_schedule: target.can_edit_schedule,
      [field]: !target[field],
    };

    await supabase.rpc('headman_update_permissions', {
      p_actor_id: currentProfile?.id ?? target.id,
      p_target_id: target.id,
      p_can_manage_homework: next.can_manage_homework,
      p_can_mark_attendance: next.can_mark_attendance,
      p_can_edit_schedule: next.can_edit_schedule,
    });

    await onMutated();
  };

  const handleAdminCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFullName.trim()) return;
    setAdminMessage(null);

    const { data } = await supabase.rpc('admin_upsert_profile', {
      p_id: null,
      p_group_id: newGroupId,
      p_full_name: newFullName.trim(),
      p_role: newRole,
      p_can_manage_homework: newRole === 'responsible' || newRole === 'headman',
      p_can_mark_attendance: newRole === 'headman',
      p_can_edit_schedule: newRole === 'headman',
    });

    if (data?.ok) {
      setNewFullName('');
      setAdminMessage('Пользователь добавлен');
      await loadAdminData();
      await onMutated();
    }
  };

  const handleAdminUpdateUser = async (user: Profile, patch: Partial<Profile>) => {
    const updated = { ...user, ...patch };
    await supabase.rpc('admin_upsert_profile', {
      p_id: updated.id,
      p_group_id: updated.group_id,
      p_full_name: updated.full_name,
      p_role: updated.role,
      p_can_manage_homework: updated.can_manage_homework,
      p_can_mark_attendance: updated.can_mark_attendance,
      p_can_edit_schedule: updated.can_edit_schedule,
    });
    await loadAdminData();
    await onMutated();
  };

  const handleAdminDeleteUser = async (userId: string) => {
    if (!window.confirm('Удалить пользователя?')) return;
    await supabase.rpc('admin_delete_profile', { p_id: userId });
    await loadAdminData();
    await onMutated();
  };

  const handleSaveGroupCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroupId) return;
    setAdminMessage(null);

    const { data } = await supabase.rpc('admin_update_group_credentials', {
      p_group_id: editingGroupId,
      p_name: editGroupName,
      p_login: editGroupLogin,
      p_new_password: editGroupPassword.trim() || null,
    });

    if (data?.ok) {
      setEditingGroupId(null);
      setEditGroupPassword('');
      setAdminMessage('Данные группы обновлены');
      await loadAdminData();
    } else {
      setAdminMessage(data?.error || 'Не удалось обновить группу');
    }
  };

  const handleEnterGroup = async (groupId: string) => {
    const { data } = await supabase.rpc('admin_enter_group', { p_group_id: groupId });
    if (data?.ok) {
      onSwitchGroupAsAdmin({
        token: data.token,
        group_id: data.group_id,
        group_name: data.group_name,
      });
    }
  };

  const permBtn = (active: boolean) =>
    `touch-target px-2.5 py-2 rounded-lg text-xs font-semibold border ${
      active
        ? 'bg-accent text-white border-accent-bright'
        : 'bg-bg-elevated text-ink-secondary border-line'
    }`;

  return (
    <div className="space-y-5">
      {/* Настройки интерфейса (темы, манга-обои, карточки, эффекты) */}
      <AppearancePanel settings={uiSettings} onChange={onUiSettingsChange} />

      {/* Текущий профиль и выход */}
      <section className="p-4 rounded-xl bg-bg-surface border border-line space-y-3">
        <h2 className="text-base font-bold text-ink-primary">Текущая сессия</h2>
        <div className="text-sm text-ink-secondary space-y-1">
          <div>
            Группа: <span className="text-ink-primary font-semibold">{groupSession.group_name}</span>
          </div>
          <div>
            Профиль:{' '}
            <span className="text-ink-primary font-semibold">
              {currentProfile ? `${currentProfile.full_name} (${ROLE_LABELS[currentProfile.role]})` : 'Не выбран'}
            </span>
          </div>
          {isAdmin && (
            <div className="text-accent-bright font-bold">Режим Администратора активен</div>
          )}
        </div>

        <div className={`grid gap-2 pt-1 ${isAdmin ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {isAdmin && (
            <button
              type="button"
              onClick={onSwitchProfile}
              className="touch-target px-3 py-2 rounded-lg bg-bg-elevated border border-line text-sm font-semibold text-ink-primary flex items-center justify-center gap-1.5"
            >
              <Users size={16} />
              <span>Сменить профиль</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogoutGroup}
            className="touch-target px-3 py-2 rounded-lg bg-bg-elevated border border-line text-sm font-semibold text-accent-bright flex items-center justify-center gap-1.5"
          >
            <LogOut size={16} />
            <span>Выйти из группы</span>
          </button>
        </div>
      </section>

      {/* Панель Старосты: гибкое делегирование прав внутри своей группы */}
      {showHeadmanPanel && (
        <section className="p-4 rounded-xl bg-bg-surface border border-line space-y-3">
          <div>
            <h2 className="text-base font-bold text-ink-primary">Права участников группы</h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Староста может выдавать и отзывать доп. права у Студентов и Ответственных в реальном времени.
            </p>
          </div>

          {delegatableMembers.length === 0 ? (
            <div className="text-sm text-ink-secondary">Нет студентов или ответственных в группе.</div>
          ) : (
            <div className="space-y-2.5">
              {delegatableMembers.map((member) => (
                <div
                  key={member.id}
                  className="p-3 rounded-lg bg-bg-primary border border-line space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-ink-primary">{member.full_name}</span>
                    <span className="text-xs text-ink-muted">{ROLE_LABELS[member.role]}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleTogglePermission(member, 'can_manage_homework')}
                      className={permBtn(member.can_manage_homework)}
                    >
                      ДЗ
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePermission(member, 'can_mark_attendance')}
                      className={permBtn(member.can_mark_attendance)}
                    >
                      Пропуски
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePermission(member, 'can_edit_schedule')}
                      className={permBtn(member.can_edit_schedule)}
                    >
                      Расписание
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Вход и Панель Администратора */}
      <section className="p-4 rounded-xl bg-bg-surface border border-accent space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert size={20} className="text-accent-bright" />
            <h2 className="text-base font-bold text-ink-primary">Панель Администратора</h2>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={onAdminLogout}
              className="touch-target px-3 py-1.5 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-secondary"
            >
              Выйти из админки
            </button>
          )}
        </div>

        {!isAdmin ? (
          <form onSubmit={handleVerifyAdmin} className="space-y-3">
            <p className="text-xs text-ink-secondary">
              Проверка пароля выполняется на сервере PostgreSQL (pgcrypto). В клиентском коде пароль не хранится.
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Пароль администратора"
                className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
              />
              <button
                type="submit"
                disabled={adminLoading}
                className="touch-target px-4 py-2 rounded-lg bg-accent hover:bg-accent-bright text-white font-semibold text-sm shrink-0"
              >
                {adminLoading ? '...' : 'Войти'}
              </button>
            </div>
            {adminError && (
              <div className="p-2.5 rounded-lg bg-accent-muted border border-accent text-xs text-ink-primary">
                {adminError}
              </div>
            )}
          </form>
        ) : (
          <div className="space-y-5">
            {adminMessage && (
              <div className="p-2.5 rounded-lg bg-bg-elevated border border-accent text-xs text-ink-primary">
                {adminMessage}
              </div>
            )}

            {/* 1. Управление 5 группами */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-ink-primary flex items-center gap-1.5">
                <KeyRound size={16} className="text-accent-bright" />
                <span>5 учебных групп (логины и пароли)</span>
              </h3>

              {allGroups.map((g) => (
                <div key={g.id} className="p-3 rounded-lg bg-bg-primary border border-line space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-ink-primary truncate">{g.name}</div>
                      <div className="text-xs text-ink-muted">Логин: {g.login}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEnterGroup(g.id)}
                        className="touch-target px-2.5 py-2 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-ink-primary flex items-center gap-1"
                        title="Переключиться в эту группу"
                      >
                        <ArrowRightLeft size={14} />
                        <span>Открыть</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGroupId(g.id);
                          setEditGroupName(g.name);
                          setEditGroupLogin(g.login);
                          setEditGroupPassword('');
                        }}
                        className="touch-target px-2.5 py-2 rounded-lg bg-bg-elevated border border-line text-xs font-semibold text-accent-bright"
                      >
                        Изм.
                      </button>
                    </div>
                  </div>

                  {editingGroupId === g.id && (
                    <form onSubmit={handleSaveGroupCredentials} className="space-y-2 pt-2 border-t border-line">
                      <input
                        type="text"
                        required
                        value={editGroupName}
                        onChange={(e) => setEditGroupName(e.target.value)}
                        placeholder="Название группы"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                      />
                      <input
                        type="text"
                        required
                        value={editGroupLogin}
                        onChange={(e) => setEditGroupLogin(e.target.value)}
                        placeholder="Логин"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                      />
                      <input
                        type="password"
                        value={editGroupPassword}
                        onChange={(e) => setEditGroupPassword(e.target.value)}
                        placeholder="Новый пароль (оставьте пустым, чтобы не менять)"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="flex-1 touch-target py-2 rounded-lg bg-accent text-white text-sm font-semibold"
                        >
                          Сохранить
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingGroupId(null)}
                          className="touch-target px-4 py-2 rounded-lg bg-bg-elevated border border-line text-sm text-ink-secondary"
                        >
                          Отмена
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>

            {/* 2. Добавить пользователя */}
            <form onSubmit={handleAdminCreateUser} className="p-3 rounded-lg bg-bg-primary border border-line space-y-2.5">
              <h3 className="text-sm font-bold text-ink-primary flex items-center gap-1.5">
                <Plus size={16} className="text-accent-bright" />
                <span>Добавить участника</span>
              </h3>
              <input
                type="text"
                required
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="ФИО участника"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newGroupId}
                  onChange={(e) => setNewGroupId(e.target.value)}
                  className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                >
                  {allGroups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full min-h-[44px] px-2 py-2 rounded-lg bg-bg-elevated border border-line text-ink-primary"
                >
                  <option value="student">Студент</option>
                  <option value="responsible">Ответственный</option>
                  <option value="headman">Староста</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full touch-target py-2.5 rounded-lg bg-accent text-white font-semibold text-sm"
              >
                Создать профиль
              </button>
            </form>

            {/* 3. Все участники */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-ink-primary">
                Все участники ({allProfiles.length})
              </h3>
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {allProfiles.map((u) => (
                  <div key={u.id} className="p-3 rounded-lg bg-bg-primary border border-line space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-ink-primary truncate">
                        {u.full_name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdminDeleteUser(u.id)}
                        className="touch-target flex items-center justify-center rounded-lg bg-bg-elevated border border-line text-accent-bright"
                        aria-label="Удалить участника"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={u.group_id}
                        onChange={(e) => handleAdminUpdateUser(u, { group_id: e.target.value })}
                        className="w-full min-h-[44px] px-2 py-1.5 rounded-lg bg-bg-elevated border border-line text-sm text-ink-primary"
                      >
                        {allGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={u.role}
                        onChange={(e) => handleAdminUpdateUser(u, { role: e.target.value as UserRole })}
                        className="w-full min-h-[44px] px-2 py-1.5 rounded-lg bg-bg-elevated border border-line text-sm text-ink-primary"
                      >
                        <option value="student">Студент</option>
                        <option value="responsible">Ответственный</option>
                        <option value="headman">Староста</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
