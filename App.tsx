import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Settings,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  SESSION_STORAGE_KEY,
  getSupabaseClient,
  setSupabaseSessionToken,
} from './lib/supabase';
import { StoredSession, computePermissions } from './types/database';
import { useGroupRealtime } from './hooks/useGroupRealtime';
import { roleLabelRu } from './lib/dateUtils';
import { AppLogo } from './components/AppLogo';
import { GroupLoginScreen } from './components/GroupLoginScreen';
import { ProfileSelector } from './components/ProfileSelector';
import { ScheduleTab } from './components/ScheduleTab';
import { HomeworkTab } from './components/HomeworkTab';
import { AttendanceTab } from './components/AttendanceTab';
import { PermissionsTab } from './components/PermissionsTab';
import { SettingsTab } from './components/SettingsTab';

type TabId = 'schedule' | 'homework' | 'attendance' | 'permissions' | 'settings';

function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

function saveStoredSession(session: StoredSession | null): void {
  if (!session) {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } else {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  }
}

export const App: React.FC = () => {
  const [session, setSession] = useState<StoredSession | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('schedule');

  // Восстановление и серверная валидация сохранённой сессии при старте
  useEffect(() => {
    const init = async () => {
      const saved = loadStoredSession();
      if (!saved?.token) {
        setBooting(false);
        return;
      }
      setSupabaseSessionToken(saved.token);
      try {
        const supabase = getSupabaseClient();
        const { data } = await supabase.rpc('get_current_session');
        if (data?.ok) {
          const verified: StoredSession = {
            token: saved.token,
            groupId: data.group_id ?? saved.groupId,
            groupName: data.group_name ?? saved.groupName,
            profileId: data.profile_id ?? saved.profileId,
            isAdmin: Boolean(data.is_admin),
          };
          setSession(verified);
          saveStoredSession(verified);
          if (verified.isAdmin && !verified.groupId) {
            setActiveTab('settings');
          }
        } else {
          setSupabaseSessionToken(null);
          saveStoredSession(null);
        }
      } catch {
        setSupabaseSessionToken(null);
        saveStoredSession(null);
      } finally {
        setBooting(false);
      }
    };
    void init();
  }, []);

  const groupData = useGroupRealtime(session?.groupId ?? null);

  const currentProfile = useMemo(() => {
    if (!session?.profileId) return null;
    return groupData.profiles.find((p) => p.id === session.profileId) ?? null;
  }, [groupData.profiles, session?.profileId]);

  const perms = useMemo(
    () => computePermissions(currentProfile, Boolean(session?.isAdmin)),
    [currentProfile, session?.isAdmin]
  );

  // Если староста отозвал право в реальном времени, переключаем с недоступной вкладки
  useEffect(() => {
    if (activeTab === 'attendance' && !perms.canMarkAttendance) {
      setActiveTab('schedule');
    }
    if (activeTab === 'permissions' && !perms.canDelegatePermissions) {
      setActiveTab('schedule');
    }
  }, [activeTab, perms.canMarkAttendance, perms.canDelegatePermissions]);

  const handleGroupAuthenticated = (payload: {
    token: string;
    groupId: string;
    groupName: string;
  }) => {
    setSupabaseSessionToken(payload.token);
    const next: StoredSession = {
      token: payload.token,
      groupId: payload.groupId,
      groupName: payload.groupName,
      profileId: null,
      isAdmin: false,
    };
    setSession(next);
    saveStoredSession(next);
    setActiveTab('schedule');
  };

  const handleAdminAuthenticated = (token: string) => {
    setSupabaseSessionToken(token);
    const next: StoredSession = {
      token,
      groupId: session?.groupId ?? null,
      groupName: session?.groupName ?? null,
      profileId: null,
      isAdmin: true,
    };
    setSession(next);
    saveStoredSession(next);
    setActiveTab('settings');
  };

  const handleSelectProfile = (profileId: string) => {
    if (!session) return;
    const next: StoredSession = { ...session, profileId };
    setSession(next);
    saveStoredSession(next);
    setActiveTab('schedule');
  };

  const handleSwitchProfile = () => {
    if (!session) return;
    const next: StoredSession = { ...session, profileId: null };
    setSession(next);
    saveStoredSession(next);
  };

  const handleSelectActiveGroup = (groupId: string, groupName: string) => {
    if (!session) return;
    const next: StoredSession = { ...session, groupId, groupName };
    setSession(next);
    saveStoredSession(next);
  };

  const handleLogout = async () => {
    try {
      const supabase = getSupabaseClient();
      await supabase.rpc('logout_session');
    } catch {
      // Игнорируем сетевые ошибки при выходе
    }
    setSupabaseSessionToken(null);
    saveStoredSession(null);
    setSession(null);
    setActiveTab('schedule');
  };

  if (booting) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--bg-primary)] text-[var(--text-secondary)]">
        Загрузка дневника...
      </div>
    );
  }

  // Экран 1: Вход в группу или вход администратора
  if (!session) {
    return (
      <GroupLoginScreen
        onGroupAuthenticated={handleGroupAuthenticated}
        onAdminAuthenticated={({ token }) => handleAdminAuthenticated(token)}
      />
    );
  }

  // Экран 2: Выбор профиля внутри группы (для не-админа)
  if (!session.isAdmin && !session.profileId) {
    return (
      <ProfileSelector
        groupName={session.groupName || 'Группа'}
        profiles={groupData.profiles}
        loading={groupData.loading}
        onSelectProfile={handleSelectProfile}
        onLogout={() => void handleLogout()}
      />
    );
  }

  // Формируем список доступных вкладок по текущим правам
  const navItems: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'schedule', label: 'Пары', icon: <CalendarDays size={20} /> },
    { id: 'homework', label: 'ДЗ', icon: <BookOpen size={20} /> },
  ];
  if (perms.canMarkAttendance) {
    navItems.push({
      id: 'attendance',
      label: 'Журнал',
      icon: <ClipboardCheck size={20} />,
    });
  }
  if (perms.canDelegatePermissions) {
    navItems.push({
      id: 'permissions',
      label: 'Права',
      icon: <ShieldCheck size={20} />,
    });
  }
  navItems.push({
    id: 'settings',
    label: 'Настройки',
    icon: <Settings size={20} />,
  });

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* Верхняя шапка */}
      <header className="sticky top-0 z-30 safe-top bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
        <div className="max-w-2xl mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <AppLogo size={38} className="shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight truncate">
                {session.groupName || 'Панель администратора'}
              </div>
              <div className="text-xs text-[var(--text-secondary)] truncate">
                {session.isAdmin
                  ? 'Администратор'
                  : currentProfile
                  ? `${currentProfile.full_name} • ${roleLabelRu(currentProfile.role)}`
                  : ''}
              </div>
            </div>
          </div>

          <div
            title={
              groupData.realtimeConnected
                ? 'Синхронизация в реальном времени активна'
                : 'Подключение...'
            }
            className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 shrink-0 ${
              groupData.realtimeConnected
                ? 'bg-[#102A18] text-[#4ADE80]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
            }`}
          >
            {groupData.realtimeConnected ? <Wifi size={14} /> : <WifiOff size={14} />}
            <span className="hidden sm:inline">Live</span>
          </div>
        </div>
      </header>

      {/* Основной контент (резкое переключение вкладок без анимаций) */}
      <main className="flex-1 w-full max-w-2xl mx-auto px-3 pt-4 pb-24">
        {groupData.error && (
          <div className="mb-4 p-3 rounded-[var(--radius-sm)] bg-[var(--accent-muted)] border border-[var(--accent-primary)] text-sm text-white">
            {groupData.error}
          </div>
        )}

        {activeTab === 'schedule' && session.groupId && (
          <ScheduleTab
            groupId={session.groupId}
            schedule={groupData.schedule}
            canEdit={perms.canEditSchedule}
            onRefresh={() => groupData.refreshTable('schedule_items')}
          />
        )}

        {activeTab === 'homework' && session.groupId && (
          <HomeworkTab
            groupId={session.groupId}
            currentProfile={currentProfile}
            schedule={groupData.schedule}
            homework={groupData.homework}
            profiles={groupData.profiles}
            canManage={perms.canManageHomework}
            onRefresh={() => groupData.refreshTable('homework')}
          />
        )}

        {activeTab === 'attendance' &&
          session.groupId &&
          perms.canMarkAttendance && (
            <AttendanceTab
              groupId={session.groupId}
              currentProfile={currentProfile}
              profiles={groupData.profiles}
              schedule={groupData.schedule}
              attendance={groupData.attendance}
              onRefresh={() => groupData.refreshTable('attendance')}
            />
          )}

        {activeTab === 'permissions' &&
          session.groupId &&
          perms.canDelegatePermissions && (
            <PermissionsTab
              groupId={session.groupId}
              profiles={groupData.profiles}
              onRefresh={() => groupData.refreshTable('profiles')}
            />
          )}

        {activeTab === 'settings' && (
          <SettingsTab
            groupId={session.groupId}
            groupName={session.groupName}
            currentProfile={currentProfile}
            isAdmin={session.isAdmin}
            onSwitchProfile={handleSwitchProfile}
            onLogout={() => void handleLogout()}
            onAdminAuthenticated={handleAdminAuthenticated}
            onSelectActiveGroup={handleSelectActiveGroup}
            onRefreshCurrentGroup={groupData.refreshAll}
          />
        )}

        {activeTab !== 'settings' && !session.groupId && (
          <div className="p-6 text-center rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
            Выберите учебную группу во вкладке «Настройки».
          </div>
        )}
      </main>

      {/* Нижняя навигация (Mobile-First, 44px+ тач-цели, safe-area) */}
      <nav
        aria-label="Основная навигация"
        className="fixed bottom-0 inset-x-0 z-30 safe-bottom bg-[var(--bg-surface)] border-t border-[var(--border-subtle)]"
      >
        <div
          className="max-w-2xl mx-auto grid"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[56px] py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  active
                    ? 'text-[var(--accent-bright)] bg-[var(--accent-muted)] border-t-2 border-[var(--accent-bright)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {item.icon}
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
