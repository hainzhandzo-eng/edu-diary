import { useEffect, useRef } from 'react';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

interface UseGroupRealtimeOptions {
  supabase: SupabaseClient;
  groupId: string | null;
  onSync: () => void;
}

/**
 * Подписка на реальное время для конкретной группы (group_id):
 * 1) postgres_changes для таблиц schedule_items, homework, attendance, profiles
 * 2) broadcast-канал group-sync:<group_id> для мгновенной доставки при кастомных RLS-заголовках
 */
export function useGroupRealtime({ supabase, groupId, onSync }: UseGroupRealtimeOptions) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;

  useEffect(() => {
    if (!groupId) return;

    const channel = supabase
      .channel(`group-sync:${groupId}`, {
        config: { broadcast: { self: false } },
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'schedule_items', filter: `group_id=eq.${groupId}` },
        () => onSyncRef.current(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'homework', filter: `group_id=eq.${groupId}` },
        () => onSyncRef.current(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'attendance', filter: `group_id=eq.${groupId}` },
        () => onSyncRef.current(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles', filter: `group_id=eq.${groupId}` },
        () => onSyncRef.current(),
      )
      .on('broadcast', { event: 'group-updated' }, () => {
        onSyncRef.current();
      })
      .subscribe();

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [supabase, groupId]);

  const notifyGroupChanged = async () => {
    if (!channelRef.current) return;
    await channelRef.current.send({
      type: 'broadcast',
      event: 'group-updated',
      payload: { ts: Date.now() },
    });
  };

  return { notifyGroupChanged };
}
