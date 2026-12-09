import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Plus, Trash2, Users } from 'lucide-react';
import { Group, Profile, UserRole } from '../types/database';
import { broadcastGroupSync, getSupabaseClient } from '../lib/supabase';

interface AdminPanelProps {
  activeGroupId: string | null;
  onSelectActiveGroup: (groupId: string, groupName: string) => void;
  onRefreshCurrentGroup: () => Promise<void>;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  activeGroupId,
  onSelectActiveGroup,
  onRefreshCurrentGroup,
}) => {
  const [section, setSection] = useState<'groups' | 'users'>('groups');
  const [groups, setGroups] = useState<Group[]>([]);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [groupDrafts, setGroupDrafts] = useState<
    Record<
      string,
      { name: string; login: string; newPassword: string; externalGroupId: string }
    >
  >({});

  const [newUserName, setNewUserName] = useState('');
  const [newUserGroupId, setNewUserGroupId] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('student');
  const [filterGroupId, setFilterGroupId] = useState<string>('all');

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const [gRes, pRes] = await Promise.all([
        supabase
          .from('groups')
          .select('id, name, login, external_group_id, last_synced_at, created_at')
          .order('name', { ascending: true }),
        supabase
          .from('profiles')
          .select('*')
          .order('full_name', { ascending: true }),
      ]);
      if (gRes.error) throw gRes.error;
      if (pRes.error) throw pRes.error;

      const loadedGroups = (gRes.data as Group[]) || [];
      setGroups(loadedGroups);
      setAllProfiles((pRes.data as Profile[]) || []);

      const drafts: Record<
        string,
        { name: string; login: string; newPassword: string; externalGroupId: string }
      > = {};
      loadedGroups.forEach((g) => {
        drafts[g.id] = {
          name: g.name,
          login: g.login,
          newPassword: '',
          externalGroupId: g.external_group_id || '',
        };
      });
      setGroupDrafts(drafts);

      if (!newUserGroupId && loadedGroups[0]) {
        setNewUserGroupId(loadedGroups[0].id);
      }
      if (!activeGroupId && loadedGroups[0]) {
        onSelectActiveGroup(loadedGroups[0].id, loadedGroups[0].name);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Ошибка загрузки данных администратора'
      );
    } finally {
      setLoading(false);
    }
  }, [activeGroupId, newUserGroupId, onSelectActiveGroup]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleSaveGroup = async (groupId: string) => {
    const draft = groupDrafts[groupId];
    if (!draft) return;
    setError(null);
    setMessage(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error: rpcErr } = await supabase.rpc('admin_update_group', {
        p_group_id: groupId,
        p_name: draft.name,
        p_login: draft.login,
        p_new_password: draft.newPassword.trim() || null,
        p_external_group_id: draft.externalGroupId.trim() || null,
      });
      if (rpcErr) throw rpcErr;
      if (!data?.ok) {
        setError(data?.error || 'Не удалось обновить группу');
        return;
      }
      setMessage(`Данные группы «${draft.name}» обновлены.`);
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения группы');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserGroupId) return;
    setError(null);
    setMessage(null);
    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase.from('profiles').insert({
        group_id: newUserGroupId,
        full_name: newUserName.trim(),
        role: newUserRole,
        can_manage_homework: newUserRole === 'headman' || newUserRole === 'responsible',
        can_mark_attendance: newUserRole === 'headman',
        can_edit_schedule: newUserRole === 'headman',
      });
      if (err) throw err;
      setNewUserName('');
      setMessage('Пользователь добавлен.');
      await loadAdminData();
      await onRefreshCurrentGroup();
      await broadcastGroupSync(newUserGroupId, 'profiles');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка создания пользователя');
    }
  };

  const handleUpdateUser = async (
    profile: Profile,
    updates: Partial<Pick<Profile, 'group_id' | 'role'>>
  ) => {
    setError(null);
    setMessage(null);
    const oldGroupId = profile.group_id;
    const nextRole = updates.role ?? profile.role;
    const nextGroupId = updates.group_id ?? profile.group_id;
    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from('profiles')
        .update({
          group_id: nextGroupId,
          role: nextRole,
          can_manage_homework:
            nextRole === 'headman' || nextRole === 'responsible'
              ? true
              : profile.can_manage_homework,
          can_mark_attendance:
            nextRole === 'headman' ? true : profile.can_mark_attendance,
          can_edit_schedule:
            nextRole === 'headman' ? true : profile.can_edit_schedule,
        })
        .eq('id', profile.id);
      if (err) throw err;
      setMessage(`Профиль «${profile.full_name}» обновлён.`);
      await loadAdminData();
      await onRefreshCurrentGroup();
      await broadcastGroupSync(oldGroupId, 'profiles');
      if (nextGroupId !== oldGroupId) {
        await broadcastGroupSync(nextGroupId, 'profiles');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка обновления профиля');
    }
  };

  const handleDeleteUser = async (profile: Profile) => {
    setError(null);
    setMessage(null);
    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from('profiles')
        .delete()
        .eq('id', profile.id);
      if (err) throw err;
      setMessage(`Пользователь «${profile.full_name}» удалён.`);
      await loadAdminData();
      await onRefreshCurrentGroup();
      await broadcastGroupSync(profile.group_id, 'profiles');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка удаления пользователя');
    }
  };

  const filteredProfiles =
    filterGroupId === 'all'
      ? allProfiles
      : allProfiles.filter((p) => p.group_id === filterGroupId);

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-[var(--radius-md)] bg-[var(--accent-muted)] border border-[var(--accent-primary)]">
        <div className="font-bold text-white text-sm">Режим администратора активен</div>
        <div className="text-xs text-[var(--text-secondary)] mt-1">
          Выберите активную группу для просмотра и редактирования её расписания, ДЗ и
          посещаемости:
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onSelectActiveGroup(g.id, g.name)}
              className={`min-h-[44px] px-3 rounded-[var(--radius-sm)] text-sm font-semibold border ${
                activeGroupId === g.id
                  ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
                  : 'bg-[var(--bg-primary)] border-[var(--border-strong)] text-[var(--text-primary)]'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSection('groups')}
          className={`min-h-[44px] rounded-[var(--radius-sm)] border font-semibold text-sm flex items-center justify-center gap-1.5 ${
            section === 'groups'
              ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          <KeyRound size={16} />
          5 групп и КубГУ ID
        </button>
        <button
          type="button"
          onClick={() => setSection('users')}
          className={`min-h-[44px] rounded-[var(--radius-sm)] border font-semibold text-sm flex items-center justify-center gap-1.5 ${
            section === 'users'
              ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          <Users size={16} />
          Участники и роли
        </button>
      </div>

      {error && (
        <div className="p-3 rounded bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded bg-[#102A18] border border-[#16A34A] text-sm text-white">
          {message}
        </div>
      )}

      {loading ? (
        <div className="p-6 text-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-md)] text-[var(--text-secondary)]">
          Загрузка данных...
        </div>
      ) : section === 'groups' ? (
        <div className="space-y-3">
          {groups.map((g) => {
            const draft = groupDrafts[g.id] || {
              name: g.name,
              login: g.login,
              newPassword: '',
              externalGroupId: g.external_group_id || '',
            };
            return (
              <div
                key={g.id}
                className="p-4 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      Название группы
                    </label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        setGroupDrafts((prev) => ({
                          ...prev,
                          [g.id]: { ...draft, name: e.target.value },
                        }))
                      }
                      className="w-full min-h-[44px] px-3 rounded bg-[var(--bg-primary)] border border-[var(--border-strong)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      Логин для входа
                    </label>
                    <input
                      type="text"
                      value={draft.login}
                      onChange={(e) =>
                        setGroupDrafts((prev) => ({
                          ...prev,
                          [g.id]: { ...draft, login: e.target.value },
                        }))
                      }
                      className="w-full min-h-[44px] px-3 rounded bg-[var(--bg-primary)] border border-[var(--border-strong)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      ID группы на cube.nlabs.su
                    </label>
                    <input
                      type="text"
                      value={draft.externalGroupId}
                      onChange={(e) =>
                        setGroupDrafts((prev) => ({
                          ...prev,
                          [g.id]: { ...draft, externalGroupId: e.target.value },
                        }))
                      }
                      placeholder="Например: 2205"
                      className="w-full min-h-[44px] px-3 rounded bg-[var(--bg-primary)] border border-[var(--border-strong)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      Новый пароль (если нужно сменить)
                    </label>
                    <input
                      type="password"
                      value={draft.newPassword}
                      onChange={(e) =>
                        setGroupDrafts((prev) => ({
                          ...prev,
                          [g.id]: { ...draft, newPassword: e.target.value },
                        }))
                      }
                      placeholder="Минимум 4 символа"
                      className="w-full min-h-[44px] px-3 rounded bg-[var(--bg-primary)] border border-[var(--border-strong)]"
                    />
                  </div>
                </div>

                <div className="text-xs text-[var(--text-muted)]">
                  Последняя автосинхронизация с КубГУ:{' '}
                  {g.last_synced_at
                    ? new Date(g.last_synced_at).toLocaleString('ru-RU')
                    : 'ещё не выполнялась'}
                </div>

                <button
                  type="button"
                  onClick={() => void handleSaveGroup(g.id)}
                  className="w-full min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white font-semibold text-sm"
                >
                  Сохранить настройки группы
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateUser}
            className="p-4 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
          >
            <div className="font-bold text-sm">Добавить пользователя</div>
            <input
              type="text"
              required
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="ФИО участника"
              className="w-full min-h-[44px] px-3 rounded bg-[var(--bg-primary)] border border-[var(--border-strong)]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={newUserGroupId}
                onChange={(e) => setNewUserGroupId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded bg-[var(--bg-primary)] border border-[var(--border-strong)]"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                className="w-full min-h-[44px] px-3 rounded bg-[var(--bg-primary)] border border-[var(--border-strong)]"
              >
                <option value="student">Студент</option>
                <option value="responsible">Ответственный</option>
                <option value="headman">Староста</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white font-semibold text-sm flex items-center justify-center gap-1.5"
            >
              <Plus size={16} />
              Добавить участника
            </button>
          </form>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Фильтр по группе
            </label>
            <select
              value={filterGroupId}
              onChange={(e) => setFilterGroupId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded bg-[var(--bg-surface)] border border-[var(--border-strong)]"
            >
              <option value="all">Все 5 групп ({allProfiles.length})</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5">
            {filteredProfiles.map((u) => (
              <div
                key={u.id}
                className="p-3.5 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold break-words">{u.full_name}</div>
                  <button
                    type="button"
                    aria-label="Удалить пользователя"
                    onClick={() => void handleDeleteUser(u)}
                    className="min-w-[44px] min-h-[44px] rounded bg-[var(--accent-muted)] border border-[var(--accent-primary)] flex items-center justify-center text-white shrink-0"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    aria-label="Группа пользователя"
                    value={u.group_id}
                    onChange={(e) =>
                      void handleUpdateUser(u, { group_id: e.target.value })
                    }
                    className="w-full min-h-[44px] px-3 rounded bg-[var(--bg-primary)] border border-[var(--border-strong)]"
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Роль пользователя"
                    value={u.role}
                    onChange={(e) =>
                      void handleUpdateUser(u, {
                        role: e.target.value as UserRole,
                      })
                    }
                    className="w-full min-h-[44px] px-3 rounded bg-[var(--bg-primary)] border border-[var(--border-strong)]"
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
      )}
    </div>
  );
};
