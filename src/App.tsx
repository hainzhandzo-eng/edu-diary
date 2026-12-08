import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createScopedSupabase,
  loadAdminToken,
  loadGroupSession,
  loadProfileId,
  saveAdminToken,
  saveGroupSession,
  saveProfileId,
} from './lib/supabase';
import {
  ROLE_LABELS,
  canEditSchedule,
  canManageHomework,
  canMarkAttendance,
} from './lib/permissions';
import { useGroupRealtime } from './hooks/useGroupRealtime';
import { Logo } from './components/Logo';
import { GroupLoginScreen } from './components/GroupLoginScreen';
import { ProfileSelectScreen } from './components/ProfileSelectScreen';
import { BottomNav } from './components/BottomNav';
import { ScheduleTab } from './components/ScheduleTab';
import { HomeworkTab } from './components/HomeworkTab';
import { AttendanceTab } from './components/AttendanceTab';
import { SettingsTab } from './components/SettingsTab';
import type {
  AppTab,
  AttendanceRecord,
  GroupSession,
  HomeworkItem,
  Profile,
  ScheduleItem,
} from './types/database';

export const App: React.FC = () => {
  const [groupSession, setGroupSession] = useState<GroupSession | null>(() => loadGroupSession());
  const [adminToken, setAdminToken] = useState<string | null>(() => loadAdminToken());
  const [profileId, setProfileId] = useState<string | null>(() => loadProfileId());
  const [activeTab, setActiveTab] = useState<AppTab>('schedule');

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const isAdmin = Boolean(adminToken);

  const supabase = useMemo(
    () => createScopedSupabase(groupSession?.token, adminToken),
    [groupSession?.token, adminToken],
  );

  const currentProfile = useMemo(
    () => profiles.find((p) => p.id === profileId) || null,
    [profiles, profileId],
  );

  const fetchAllGroupData = useCallback(async () => {
    if (!groupSession) return;
    setLoading(true);

    const [pRes, sRes, hRes, aRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('group_id', groupSession.group_id),
      supabase.from('schedule_items').select('*').eq('group_id', groupSession.group_id),
      supabase.from('homework').select('*').eq('group_id', groupSession.group_id),
      supabase.from('attendance').select('*').eq('group_id', groupSession.group_id),
    ]);

    if (pRes.data) setProfiles(pRes.data as Profile[]);
    if (sRes.data) setSchedule(sRes.data as ScheduleItem[]);
    if (hRes.data) setHomework(hRes.data as HomeworkItem[]);
    if (aRes.data) setAttendance(aRes.data as AttendanceRecord[]);

    setLoading(false);
  }, [supabase, groupSession]);

  useEffect(() => {
    fetchAllGroupData();
  }, [fetchAllGroupData]);

  const { notifyGroupChanged } = useGroupRealtime({
    supabase,
    groupId: groupSession?.group_id ?? null,
    onSync: fetchAllGroupData,
  });

  const handleMutated = useCallback(async () => {
    await fetchAllGroupData();
    await notifyGroupChanged();
  }, [fetchAllGroupData, notifyGroupChanged]);

  const handleGroupLogin = (session: GroupSession) => {
    saveGroupSession(session);
    saveProfileId(null);
    setGroupSession(session);
    setProfileId(null);
  };

  const handleLogoutGroup = () => {
    saveGroupSession(null);
    saveProfileId(null);
    setGroupSession(null);
    setProfileId(null);
    setProfiles([]);
    setSchedule([]);
    setHomework([]);
    setAttendance([]);
  };

  const handleSelectProfile = (p: Profile) => {
    saveProfileId(p.id);
    setProfileId(p.id);
    setActiveTab('schedule');
  };

  const handleAdminAuthenticated = (token: string) => {
    saveAdminToken(token);
    setAdminToken(token);
  };

  const handleAdminLogout = () => {
    saveAdminToken(null);
    setAdminToken(null);
  };

  // Экран 1: Вход в одну из 5 учебных групп
  if (!groupSession) {
    return <GroupLoginScreen onSuccess={handleGroupLogin} />;
  }

  // Экран 2: Выбор профиля внутри группы (админ может работать и без выбора профиля)
  if (!currentProfile && !isAdmin) {
    return (
      <ProfileSelectScreen
        groupName={groupSession.group_name}
        profiles={profiles}
        loading={loading}
        onSelect={handleSelectProfile}
        onLogoutGroup={handleLogoutGroup}
      />
    );
  }

  // Основное приложение
  return (
    <div className="min-h-[100dvh] bg-bg-primary text-ink-primary flex flex-col">
      {/* Шапка */}
      <header
        className="sticky top-0 z-20 bg-bg-surface border-b border-line px-4 py-3"
        style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}
      >
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Logo size={40} className="shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-base text-ink-primary truncate">
                {groupSession.group_name}
              </div>
              <div className="text-xs text-ink-secondary truncate">
                {isAdmin
                  ? 'Администратор'
                  : currentProfile
                    ? `${currentProfile.full_name} • ${ROLE_LABELS[currentProfile.role]}`
                    : ''}
              </div>
            </div>
          </div>

          <span className="text-[11px] font-bold px-2 py-1 rounded bg-accent-muted text-accent-bright border border-accent shrink-0">
            LIVE
          </span>
        </div>
      </header>

      {/* Контент активной вкладки (переключение мгновенное, без анимаций) */}
      <main
        className="flex-1 w-full max-w-2xl mx-auto px-4 pt-4"
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 84px)' }}
      >
        {activeTab === 'schedule' && (
          <ScheduleTab
            supabase={supabase}
            groupId={groupSession.group_id}
            items={schedule}
            canEdit={canEditSchedule(currentProfile, isAdmin)}
            onMutated={handleMutated}
          />
        )}

        {activeTab === 'homework' && (
          <HomeworkTab
            supabase={supabase}
            groupId={groupSession.group_id}
            currentProfile={currentProfile}
            schedule={schedule}
            homework={homework}
            profiles={profiles}
            canManage={canManageHomework(currentProfile, isAdmin)}
            onMutated={handleMutated}
          />
        )}

        {activeTab === 'attendance' && (
          <AttendanceTab
            supabase={supabase}
            groupId={groupSession.group_id}
            currentProfile={currentProfile}
            profiles={profiles}
            schedule={schedule}
            attendance={attendance}
            canMark={canMarkAttendance(currentProfile, isAdmin)}
            onMutated={handleMutated}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            supabase={supabase}
            groupSession={groupSession}
            currentProfile={currentProfile}
            profiles={profiles}
            isAdmin={isAdmin}
            onAdminAuthenticated={handleAdminAuthenticated}
            onAdminLogout={handleAdminLogout}
            onSwitchProfile={() => {
              saveProfileId(null);
              setProfileId(null);
            }}
            onLogoutGroup={handleLogoutGroup}
            onSwitchGroupAsAdmin={handleGroupLogin}
            onMutated={handleMutated}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
    </div>
  );
};

export default App;
