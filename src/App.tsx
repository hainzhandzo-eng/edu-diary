import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createScopedSupabase,
  loadAdminActiveGroupId,
  loadAuthSession,
  saveAdminActiveGroupId,
  saveAuthSession,
} from './lib/supabase';
import {
  ROLE_LABELS,
  canEditSchedule,
  canManageHomework,
  canMarkAttendance,
  isAdminAccount,
} from './lib/permissions';
import {
  loadUiSettings,
  saveUiSettings,
  subscribeUiSettings,
  type UiSettings,
} from './lib/theme';
import { useGroupRealtime } from './hooks/useGroupRealtime';
import { Logo } from './components/Logo';
import { AppBackdrop } from './components/AppBackdrop';
import { GroupLoginScreen } from './components/GroupLoginScreen';
import { BottomNav } from './components/BottomNav';
import { ScheduleTab } from './components/ScheduleTab';
import { HomeworkTab } from './components/HomeworkTab';
import { AttendanceTab } from './components/AttendanceTab';
import { SettingsTab } from './components/SettingsTab';
import type {
  AppTab,
  AttendanceRecord,
  AuthSession,
  GroupRecord,
  HomeworkItem,
  Profile,
  ScheduleItem,
} from './types/database';

export const App: React.FC = () => {
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => loadAuthSession());
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [adminGroupId, setAdminGroupId] = useState<string | null>(() => loadAdminActiveGroupId());
  const [activeTab, setActiveTab] = useState<AppTab>('schedule');
  const [uiSettings, setUiSettings] = useState<UiSettings>(() => loadUiSettings());

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);

  useEffect(() => subscribeUiSettings(setUiSettings), []);

  const handleUiSettingsChange = useCallback((next: UiSettings) => {
    setUiSettings(next);
    saveUiSettings(next);
  }, []);

  const supabase = useMemo(
    () => createScopedSupabase(authSession?.token),
    [authSession?.token],
  );

  const account = authSession?.account ?? null;
  const isAdmin = isAdminAccount(account);

  // Проверка и обновление сессии/прав с сервера
  useEffect(() => {
    if (!authSession?.token) return;
    let active = true;
    (async () => {
      const { data } = await supabase.rpc('get_my_account');
      if (!active) return;
      if (data?.ok && data.account) {
        const refreshed: AuthSession = { token: authSession.token, account: data.account };
        saveAuthSession(refreshed);
        setAuthSession(refreshed);
      } else if (data && data.ok === false) {
        saveAuthSession(null);
        setAuthSession(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [supabase]);

  // Загружаем доступные группы (у обычного пользователя — его группа, у админа — все 5)
  useEffect(() => {
    if (!authSession?.token) {
      setGroups([]);
      return;
    }
    let active = true;
    (async () => {
      const { data } = await supabase
        .from('groups')
        .select('id, name')
        .order('name', { ascending: true });
      if (active && data) {
        setGroups(data as GroupRecord[]);
      }
    })();
    return () => {
      active = false;
    };
  }, [supabase, authSession?.token]);

  const activeGroup = useMemo<GroupRecord | null>(() => {
    if (!account) return null;
    if (isAdmin) {
      return groups.find((g) => g.id === adminGroupId) ?? groups[0] ?? null;
    }
    if (account.group_id) {
      return (
        groups.find((g) => g.id === account.group_id) ?? {
          id: account.group_id,
          name: account.group_name || 'Учебная группа',
        }
      );
    }
    return null;
  }, [account, isAdmin, groups, adminGroupId]);

  const fetchAllGroupData = useCallback(async () => {
    if (!authSession?.token || !activeGroup) return;

    const [pRes, sRes, hRes, aRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('group_id', activeGroup.id),
      supabase.from('schedule_items').select('*').eq('group_id', activeGroup.id),
      supabase.from('homework').select('*').eq('group_id', activeGroup.id),
      supabase.from('attendance').select('*').eq('group_id', activeGroup.id),
    ]);

    if (pRes.data) setProfiles(pRes.data as Profile[]);
    if (sRes.data) setSchedule(sRes.data as ScheduleItem[]);
    if (hRes.data) setHomework(hRes.data as HomeworkItem[]);
    if (aRes.data) setAttendance(aRes.data as AttendanceRecord[]);
  }, [supabase, authSession?.token, activeGroup]);

  useEffect(() => {
    fetchAllGroupData();
  }, [fetchAllGroupData]);

  const { notifyGroupChanged } = useGroupRealtime({
    supabase,
    groupId: activeGroup?.id ?? null,
    onSync: fetchAllGroupData,
  });

  const handleMutated = useCallback(async () => {
    await fetchAllGroupData();
    await notifyGroupChanged();
  }, [fetchAllGroupData, notifyGroupChanged]);

  const handleLoginSuccess = (session: AuthSession) => {
    saveAuthSession(session);
    setAuthSession(session);
    setActiveTab('schedule');
  };

  const handleLogout = async () => {
    try {
      await supabase.rpc('logout_account');
    } catch {
      // ignore
    }
    saveAuthSession(null);
    setAuthSession(null);
    setProfiles([]);
    setSchedule([]);
    setHomework([]);
    setAttendance([]);
  };

  const handleAdminSelectGroup = (g: GroupRecord) => {
    saveAdminActiveGroupId(g.id);
    setAdminGroupId(g.id);
  };

  const hasBackdrop = uiSettings.wallpaper !== 'none' || uiSettings.effect !== 'none';

  if (!authSession || !account) {
    return (
      <>
        <AppBackdrop settings={uiSettings} />
        <div className="relative z-10">
          <GroupLoginScreen onSuccess={handleLoginSuccess} />
        </div>
      </>
    );
  }

  return (
    <>
      <AppBackdrop settings={uiSettings} />
      <div
        className={`relative z-10 min-h-[100dvh] text-ink-primary flex flex-col ${
          hasBackdrop ? 'bg-transparent' : 'bg-bg-primary'
        }`}
      >
        <header
          className="sticky top-0 z-20 bg-bg-surface border-b border-line px-4 py-3"
          style={{ paddingTop: 'calc(var(--safe-top) + 10px)' }}
        >
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Logo size={40} className="shrink-0" />
              <div className="min-w-0">
                <div className="font-bold text-base text-ink-primary truncate">
                  {activeGroup?.name || 'Электронный дневник'}
                </div>
                <div className="text-xs text-ink-secondary truncate">
                  {account.full_name} • {ROLE_LABELS[account.role]}
                </div>
              </div>
            </div>
          </div>
        </header>

        <main
          className="flex-1 w-full max-w-2xl mx-auto px-4 pt-4"
          style={{ paddingBottom: 'calc(var(--safe-bottom) + 84px)' }}
        >
          {activeTab === 'schedule' && activeGroup && (
            <ScheduleTab
              supabase={supabase}
              groupId={activeGroup.id}
              items={schedule}
              canEdit={canEditSchedule(account, activeGroup.id)}
              onMutated={handleMutated}
            />
          )}

          {activeTab === 'homework' && activeGroup && (
            <HomeworkTab
              supabase={supabase}
              groupId={activeGroup.id}
              currentProfile={null}
              schedule={schedule}
              homework={homework}
              profiles={profiles}
              canManage={canManageHomework(account, activeGroup.id)}
              onMutated={handleMutated}
            />
          )}

          {activeTab === 'attendance' && activeGroup && (
            <AttendanceTab
              supabase={supabase}
              groupId={activeGroup.id}
              currentProfile={null}
              profiles={profiles}
              schedule={schedule}
              attendance={attendance}
              canMark={canMarkAttendance(account, activeGroup.id)}
              onMutated={handleMutated}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              supabase={supabase}
              account={account}
              groups={groups}
              activeGroup={activeGroup}
              onSelectGroup={handleAdminSelectGroup}
              profiles={profiles}
              uiSettings={uiSettings}
              onUiSettingsChange={handleUiSettingsChange}
              onLogout={handleLogout}
              onMutated={handleMutated}
            />
          )}
        </main>

        <BottomNav activeTab={activeTab} onChange={setActiveTab} />
      </div>
    </>
  );
};

export default App;
