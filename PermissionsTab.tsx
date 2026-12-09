import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Profile } from '../types/database';
import { roleLabelRu } from '../lib/dateUtils';
import { broadcastGroupSync, getSupabaseClient } from '../lib/supabase';

interface PermissionsTabProps {
  groupId: string;
  profiles: Profile[];
  onRefresh: () => Promise<void>;
}

type PermKey = 'can_manage_homework' | 'can_mark_attendance' | 'can_edit_schedule';

const PERM_LABELS: { key: PermKey; label: string }[] = [
  { key: 'can_manage_homework', label: 'Редактировать ДЗ' },
  { key: 'can_mark_attendance', label: 'Отмечать посещаемость' },
  { key: 'can_edit_schedule', label: 'Редактировать расписание' },
];

export const PermissionsTab: React.FC<PermissionsTabProps> = ({
  groupId,
  profiles,
  onRefresh,
}) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Староста выдаёт/отзывает права у student и responsible своей группы
  const delegatableUsers = useMemo(
    () =>
      profiles
        .filter((p) => p.role === 'student' || p.role === 'responsible')
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ru')),
    [profiles]
  );

  const togglePerm = async (profile: Profile, perm: PermKey) => {
    const key = `${profile.id}:${perm}`;
    setBusyKey(key);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from('profiles')
        .update({ [perm]: !profile[perm] })
        .eq('id', profile.id);
      if (err) throw err;
      await onRefresh();
      await broadcastGroupSync(groupId, 'profiles');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обновить права');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-start gap-3">
        <ShieldCheck size={22} className="text-[var(--accent-bright)] shrink-0 mt-0.5" />
        <div className="text-sm text-[var(--text-secondary)]">
          Вы можете гибко выдавать и отзывать дополнительные права у студентов и
          ответственных вашей группы. Изменения применяются у них мгновенно.
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white">
          {error}
        </div>
      )}

      {delegatableUsers.length === 0 ? (
        <div className="p-6 text-center rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
          В группе нет студентов или ответственных для настройки прав.
        </div>
      ) : (
        <div className="space-y-3">
          {delegatableUsers.map((user) => (
            <div
              key={user.id}
              className="p-4 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-[var(--text-primary)] break-words">
                  {user.full_name}
                </div>
                <span className="text-xs px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)] shrink-0">
                  {roleLabelRu(user.role)}
                </span>
              </div>

              <div className="space-y-2">
                {PERM_LABELS.map((item) => {
                  const isBaselineResponsibleHw =
                    user.role === 'responsible' &&
                    item.key === 'can_manage_homework';
                  const enabled = isBaselineResponsibleHw || user[item.key];
                  const isBusy = busyKey === `${user.id}:${item.key}`;

                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 py-1"
                    >
                      <span className="text-sm text-[var(--text-secondary)]">
                        {item.label}
                        {isBaselineResponsibleHw && ' (по роли)'}
                      </span>
                      <button
                        type="button"
                        disabled={isBusy || isBaselineResponsibleHw}
                        aria-pressed={enabled}
                        onClick={() => void togglePerm(user, item.key)}
                        className={`min-w-[84px] min-h-[44px] px-3 rounded-[var(--radius-sm)] text-sm font-semibold border shrink-0 disabled:opacity-60 ${
                          enabled
                            ? 'bg-[var(--accent-primary)] border-[var(--accent-bright)] text-white'
                            : 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {enabled ? 'Вкл' : 'Выкл'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
