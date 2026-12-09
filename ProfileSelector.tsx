import React, { useState } from 'react';
import { LogOut, UserCheck } from 'lucide-react';
import { AppLogo } from './AppLogo';
import { Profile } from '../types/database';
import { roleLabelRu } from '../lib/dateUtils';
import { getSupabaseClient } from '../lib/supabase';

interface ProfileSelectorProps {
  groupName: string;
  profiles: Profile[];
  loading: boolean;
  onSelectProfile: (profileId: string) => void;
  onLogout: () => void;
}

export const ProfileSelector: React.FC<ProfileSelectorProps> = ({
  groupName,
  profiles,
  loading,
  onSelectProfile,
  onLogout,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleChoose = async (profileId: string) => {
    setBusyId(profileId);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error: rpcErr } = await supabase.rpc('select_session_profile', {
        p_profile_id: profileId,
      });
      if (rpcErr) throw rpcErr;
      if (!data?.ok) {
        setError(data?.error || 'Не удалось выбрать профиль');
        return;
      }
      onSelectProfile(profileId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка выбора профиля');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-[100dvh] safe-top safe-bottom bg-[var(--bg-primary)] px-4 py-6 flex flex-col items-center">
      <div className="w-full max-w-lg">
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3 min-w-0">
            <AppLogo size={44} className="shrink-0" />
            <div className="min-w-0">
              <h1 className="text-lg font-bold truncate">{groupName}</h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Выберите свой профиль
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Выйти из группы"
            className="min-w-[44px] min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center gap-1.5 text-sm shrink-0"
          >
            <LogOut size={16} />
            <span>Выход</span>
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-[var(--radius-sm)] bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-6 text-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-md)] text-[var(--text-secondary)]">
            Загрузка списка участников...
          </div>
        ) : profiles.length === 0 ? (
          <div className="p-6 text-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-md)] text-[var(--text-secondary)]">
            В этой группе пока нет профилей. Обратитесь к администратору.
          </div>
        ) : (
          <div className="space-y-2.5">
            {profiles.map((p) => {
              const isHeadman = p.role === 'headman';
              const isResp = p.role === 'responsible';
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleChoose(p.id)}
                  className="w-full min-h-[56px] p-4 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-left flex items-center justify-between gap-3 active:border-[var(--accent-primary)]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)] truncate">
                      {p.full_name}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      <span
                        className={`inline-block text-xs px-2 py-0.5 rounded font-medium ${
                          isHeadman
                            ? 'bg-[var(--accent-primary)] text-white'
                            : isResp
                            ? 'bg-[var(--accent-muted)] text-[var(--accent-bright)] border border-[var(--accent-primary)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {roleLabelRu(p.role)}
                      </span>
                      {!isHeadman && p.can_manage_homework && !isResp && (
                        <span className="text-xs px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                          +ДЗ
                        </span>
                      )}
                      {!isHeadman && p.can_mark_attendance && (
                        <span className="text-xs px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                          +Посещаемость
                        </span>
                      )}
                      {!isHeadman && p.can_edit_schedule && (
                        <span className="text-xs px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                          +Расписание
                        </span>
                      )}
                    </div>
                  </div>
                  <UserCheck size={20} className="text-[var(--accent-bright)] shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
