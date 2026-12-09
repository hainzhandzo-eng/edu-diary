import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const SESSION_STORAGE_KEY = 'diary_session_v1';

let currentToken: string | null = null;
let clientInstance: SupabaseClient | null = null;

function buildClient(token: string | null): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
      'Не заданы переменные окружения VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY.'
    );
  }
  const headers: Record<string, string> = {};
  if (token) {
    headers['x-session-token'] = token;
  }
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    realtime: {
      params: { eventsPerSecond: 10 },
    },
  });
}

export function getSupabaseClient(): SupabaseClient {
  if (!clientInstance) {
    clientInstance = buildClient(currentToken);
  }
  return clientInstance;
}

export function setSupabaseSessionToken(token: string | null): SupabaseClient {
  currentToken = token;
  clientInstance = buildClient(token);
  return clientInstance;
}

export async function broadcastGroupSync(
  groupId: string,
  table: 'schedule_items' | 'homework' | 'attendance' | 'profiles'
): Promise<void> {
  const supabase = getSupabaseClient();
  const channelName = `group-sync:${groupId}`;
  const existing = supabase
    .getChannels()
    .find((ch) => ch.topic === `realtime:${channelName}`);

  if (existing) {
    await existing.send({
      type: 'broadcast',
      event: 'sync',
      payload: { table, ts: Date.now() },
    });
  }
}
