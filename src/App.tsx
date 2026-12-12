import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Wrench, PowerOff, ArrowLeft } from 'lucide-react';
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
import {
  MaintenanceScreen,
  type MaintenanceStatus,
} from './components/MaintenanceScreen';
import type {
  AppTab,
  AttendanceRecord,
  AuthSession,
  GroupRecord,
  HomeworkItem,
  Profile,
  ScheduleItem,
} from './types/database';

type ScheduleItemWithMeta = ScheduleItem & {
  source?: string | null;
  lesson_number?: number | null;
};

const EMPTY_MAINTENANCE: MaintenanceStatus = {
  enabled: false,
  starts_at: null,
  ends_at: null,
  message: '',
};

function formatShortRuDateTime(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const App: React.FC = () => {
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => loadAuthSession());
  const [groups, setGroups] = useState<GroupRecord[]>([]);
  const [adminGroupId, setAdminGroupId] = useState<string | null>(() => loadAdminActiveGroupId());
  const [activeTab, setActiveTab] = useState<AppTab>('schedule');
  const [uiSettings, setUiSettings] = useState<UiSettings>(() => loadUiSettings());

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [scheduleMode, setScheduleMode] = useState<'manual' | 'auto'>('manual');
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);

  const [maintenance, setMaintenance] = useState<MaintenanceStatus>(EMPTY_MAINTENANCE);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [showAdminLoginOverlay, setShowAdminLoginOverlay] = useState(false);
  const [maintenanceNotice, setMaintenanceNotice] = useState<string | null>(null);
  const [disablingMaintenance, setDisablingMaintenance] = useState(false);

  useEffect(() => subscribeUiSettings(setUiSettings), []);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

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

  // Загрузка статуса технических работ
  const fetchMaintenance = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_maintenance_status');
    if (!error && data && typeof data === 'object') {
      setMaintenance({
        enabled: Boolean(data.enabled),
        starts_at: data.starts_at ?? null,
        ends_at: data.ends_at ?? null,
        message: typeof data.message === 'string' ? data.message : '',
        updated_at: data.updated_at ?? null,
      });
    }
  }, [supabase]);

  useEffect(() => {
    fetchMaintenance();
  }, [fetchMaintenance]);

  // Мгновенное переключение режима техработ в реальном времени у всех пользователей
  useEffect(() => {
    const channel = supabase
      .channel('app_settings_maintenance')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings', filter: 'id=eq.global' },
        () => {
          fetchMaintenance();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchMaintenance]);

  const startMs = maintenance.starts_at ? new Date(maintenance.starts_at).getTime() : null;
  const endMs = maintenance.ends_at ? new Date(maintenance.ends_at).getTime() : null;

  const isMaintenanceActive =
    maintenance.enabled &&
    (startMs === null || nowTick >= startMs) &&
    (endMs === null || nowTick < endMs);

  const isMaintenanceScheduled =
    maintenance.enabled && startMs !== null && nowTick < startMs;

  const handleDisableMaintenanceQuick = async () => {
    setDisablingMaintenance(true);
    try {
      const { data } = await supabase.rpc('admin_set_maintenance', {
        p_enabled: false,
        p_starts_at: null,
        p_ends_at: null,
        p_message: null,
      });
      if (data?.ok && data.status) {
        setMaintenance(data.status as MaintenanceStatus);
      } else {
        await fetchMaintenance();
      }
    } finally {
      setDisablingMaintenance(false);
    }
  };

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

    const [pRes, sRes, hRes, aRes, modeRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('group_id', activeGroup.id),
      supabase.from('schedule_items').select('*').eq('group_id', activeGroup.id),
      supabase.from('homework').select('*').eq('group_id', activeGroup.id),
      supabase.from('attendance').select('*').eq('group_id', activeGroup.id),
      supabase.rpc('get_group_schedule_settings', { p_group_id: activeGroup.id }),
    ]);

    if (pRes.data) setProfiles(pRes.data as Profile[]);
    if (sRes.data) setSchedule(sRes.data as ScheduleItem[]);
    if (hRes.data) setHomework(hRes.data as HomeworkItem[]);
    if (aRes.data) setAttendance(aRes.data as AttendanceRecord[]);

    const rawMode = Array.isArray(modeRes.data)
      ? modeRes.data[0]?.schedule_mode
      : modeRes.data?.schedule_mode;
    if (rawMode === 'auto' || rawMode === 'manual') {
      setScheduleMode(rawMode);
    } else {
      setScheduleMode('manual');
    }
  }, [supabase, authSession?.token, activeGroup]);

  useEffect(() => {
    fetchAllGroupData();
  }, [fetchAllGroupData]);

  // Отфильтрованное по активному режиму и отсортированное по дню недели -> паре расписание
  const activeSchedule = useMemo<ScheduleItem[]>(() => {
    const list = schedule as ScheduleItemWithMeta[];
    const filtered = list.filter((item) =>
      scheduleMode === 'auto'
        ? item.source === 'kubsu'
        : item.source !== 'kubsu',
    );

    return [...filtered].sort((a, b) => {
      if (a.day_of_week !== b.day_of_week) {
        return a.day_of_week - b.day_of_week;
      }
      const numA = a.lesson_number ?? 99;
      const numB = b.lesson_number ?? 99;
      if (numA !== numB) {
        return numA - numB;
      }
      return a.start_time.localeCompare(b.start_time);
    });
  }, [schedule, scheduleMode]);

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
    if (isMaintenanceActive && !isAdminAccount(session.account)) {
      setShowAdminLoginOverlay(false);
      setMaintenanceNotice(
        'Во время технических работ вход разрешён только администраторам. Пожалуйста, зайдите позже.',
      );
      return;
    }
    setMaintenanceNotice(null);
    setShowAdminLoginOverlay(false);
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
    setScheduleMode('manual');
    setHomework([]);
    setAttendance([]);
  };

  const handleAdminSelectGroup = (g: GroupRecord) => {
    saveAdminActiveGroupId(g.id);
    setAdminGroupId(g.id);
  };

  const hasBackdrop = uiSettings.wallpaper !== 'none' || uiSettings.effect !== 'none';

  // Блокировка сайта во время активных техработ для всех, кроме администраторов
  if (isMaintenanceActive && !isAdmin) {
    if (showAdminLoginOverlay) {
      return (
        <>
          <AppBackdrop settings={uiSettings} />
          <div className="relative z-10 min-h-[100dvh] bg-bg-primary">
            <div className="max-w-md mx-auto px-4 pt-4">
              <button
                type="button"
                onClick={() => setShowAdminLoginOverlay(false)}
                className="touch-target px-3 py-2 rounded-lg bg-bg-surface border border-line text-xs font-semibold text-ink-secondary hover:text-ink-primary flex items-center gap-1.5"
              >
                <ArrowLeft size={15} />
                <span>Назад к экрану техработ</span>
              </button>
            </div>
            <GroupLoginScreen onSuccess={handleLoginSuccess} />
          </div>
        </>
      );
    }

    return (
      <MaintenanceScreen
        status={maintenance}
        onRefresh={fetchMaintenance}
        onAdminLoginClick={() => {
          setMaintenanceNotice(null);
          setShowAdminLoginOverlay(true);
        }}
        showAdminLoginButton={true}
        nonAdminNotice={maintenanceNotice}
      />
    );
  }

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

        {/* Плашка для админа при включённых техработах */}
        {isAdmin && maintenance.enabled && (
          <div className="bg-accent-muted border-b border-accent px-4 py-2.5">
            <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
                <Wrench size={15} className="text-accent-bright shrink-0" />
                <span>
                  {isMaintenanceActive
                    ? 'Техработы активны (доступ только админам)'
                    : 'Запланированы техработы'}
                  {maintenance.ends_at ? ` до ${formatShortRuDateTime(maintenance.ends_at)}` : ''}
                </span>
              </div>
              <button
                type="button"
                disabled={disablingMaintenance}
                onClick={handleDisableMaintenanceQuick}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <PowerOff size={13} />
                <span>{disablingMaintenance ? 'Отключение...' : 'Отключить техработы'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Предупреждение для пользователей, если техработы запланированы на будущее */}
        {!isAdmin && isMaintenanceScheduled && (
          <div className="bg-bg-elevated border-b border-line px-4 py-2 text-center text-xs text-ink-secondary">
            ⚠️ Запланированы технические работы:{' '}
            <span className="text-ink-primary font-semibold">
              с {formatShortRuDateTime(maintenance.starts_at)}
              {maintenance.ends_at ? ` по ${formatShortRuDateTime(maintenance.ends_at)}` : ''}
            </span>
          </div>
        )}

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
              accountId={account.id}
              currentProfile={null}
              schedule={activeSchedule}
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
              schedule={activeSchedule}
              attendance={attendance}
              canMark={canMarkAttendance(account, activeGroup.id)}
              isStudent={account.role === 'student'}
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
              maintenance={maintenance}
              onMaintenanceChange={setMaintenance}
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
