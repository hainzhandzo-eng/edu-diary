import { useCallback, useEffect, useState } from 'react';
import { getSupabaseClient } from '../lib/supabase';
import {
  AttendanceRecord,
  HomeworkItem,
  Profile,
  ScheduleItem,
} from '../types/database';

interface GroupDataState {
  profiles: Profile[];
  schedule: ScheduleItem[];
  homework: HomeworkItem[];
  attendance: AttendanceRecord[];
  loading: boolean;
  error: string | null;
  realtimeConnected: boolean;
  refreshAll: () => Promise<void>;
  refreshTable: (
    table: 'profiles' | 'schedule_items' | 'homework' | 'attendance'
  ) => Promise<void>;
}

/**
 * Хук загрузки и мгновенной синхронизации данных группы через Supabase Realtime.
 * Подписывается на postgres_changes (фильтр по group_id) и broadcast-канал группы.
 */
export function useGroupRealtime(groupId: string | null): GroupDataState {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState<boolean>(false);

  const fetchProfiles = useCallback(async () => {
    if (!groupId) return;
    const supabase = getSupabaseClient();
    const { data, error: err } = await supabase
      .from('profiles')
      .select('*')
      .eq('group_id', groupId)
      .order('role', { ascending: true })
      .order('full_name', { ascending: true });
    if (err) throw err;
    setProfiles((data as Profile[]) || []);
  }, [groupId]);

  const fetchSchedule = useCallback(async () => {
    if (!groupId) return;
    const supabase = getSupabaseClient();
    const { data, error: err } = await supabase
      .from('schedule_items')
      .select('*')
      .eq('group_id', groupId)
      .order('day_of_week', { ascending: true })
      .order('start_time', { ascending: true });
    if (err) throw err;
    setSchedule((data as ScheduleItem[]) || []);
  }, [groupId]);

  const fetchHomework = useCallback(async () => {
    if (!groupId) return;
    const supabase = getSupabaseClient();
    const { data, error: err } = await supabase
      .from('homework')
      .select('*')
      .eq('group_id', groupId)
      .order('due_date', { ascending: true });
    if (err) throw err;
    setHomework((data as HomeworkItem[]) || []);
  }, [groupId]);

  const fetchAttendance = useCallback(async () => {
    if (!groupId) return;
    const supabase = getSupabaseClient();
    const { data, error: err } = await supabase
      .from('attendance')
      .select('*')
      .eq('group_id', groupId)
      .order('lesson_date', { ascending: false });
    if (err) throw err;
    setAttendance((data as AttendanceRecord[]) || []);
  }, [groupId]);

  const refreshTable = useCallback(
    async (table: 'profiles' | 'schedule_items' | 'homework' | 'attendance') => {
      try {
        if (table === 'profiles') await fetchProfiles();
        else if (table === 'schedule_items') await fetchSchedule();
        else if (table === 'homework') await fetchHomework();
        else if (table === 'attendance') await fetchAttendance();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Ошибка синхронизации данных');
      }
    },
    [fetchProfiles, fetchSchedule, fetchHomework, fetchAttendance]
  );

  const refreshAll = useCallback(async () => {
    if (!groupId) {
      setProfiles([]);
      setSchedule([]);
      setHomework([]);
      setAttendance([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await Promise.all([
        fetchProfiles(),
        fetchSchedule(),
        fetchHomework(),
        fetchAttendance(),
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить данные группы');
    } finally {
      setLoading(false);
    }
  }, [groupId, fetchProfiles, fetchSchedule, fetchHomework, fetchAttendance]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!groupId) {
      setRealtimeConnected(false);
      return;
    }

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`group-sync:${groupId}`, {
        config: { broadcast: { self: false } },
      })
      // 1. Слушаем изменения Postgres напрямую (если включён realtime)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'schedule_items',
          filter: `group_id=eq.${groupId}`,
        },
        () => {
          void refreshTable('schedule_items');
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'homework',
          filter: `group_id=eq.${groupId}`,
        },
        () => {
          void refreshTable('homework');
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'attendance',
          filter: `group_id=eq.${groupId}`,
        },
        () => {
          void refreshTable('attendance');
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'profiles',
          filter: `group_id=eq.${groupId}`,
        },
        () => {
          void refreshTable('profiles');
        }
      )
      // 2. Гарантированная мгновенная синхронизация поверх строгих x-session-token RLS
      .on('broadcast', { event: 'sync' }, (payload) => {
        const table = payload?.payload?.table as
          | 'profiles'
          | 'schedule_items'
          | 'homework'
          | 'attendance'
          | undefined;
        if (table) {
          void refreshTable(table);
        } else {
          void refreshAll();
        }
      })
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED');
      });

    return () => {
      setRealtimeConnected(false);
      void supabase.removeChannel(channel);
    };
  }, [groupId, refreshTable, refreshAll]);

  return {
    profiles,
    schedule,
    homework,
    attendance,
    loading,
    error,
    realtimeConnected,
    refreshAll,
    refreshTable,
  };
}
