/// <reference types="vite/client" />
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://vgkfvxvdcovlamqtdvzv.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZna2Z2eHZkY292bGFtcXRkdnp2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NDE5OTYsImV4cCI6MjExMjMxNzk5Nn0.Dm3EP34-9SP8SifSoYpd_AYltKY2Ljl-9lSdqvLphaU';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Отсутствуют VITE_SUPABASE_URL или VITE_SUPABASE_ANON_KEY в .env');
}

const STORAGE_GROUP_SESSION = 'edu_diary_group_session_v1';
const STORAGE_ADMIN_TOKEN = 'edu_diary_admin_token_v1';
const STORAGE_PROFILE_ID = 'edu_diary_profile_id_v1';

export function loadGroupSession(): { token: string; group_id: string; group_name: string } | null {
  try {
    const raw = localStorage.getItem(STORAGE_GROUP_SESSION);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveGroupSession(session: { token: string; group_id: string; group_name: string } | null): void {
  if (!session) {
    localStorage.removeItem(STORAGE_GROUP_SESSION);
  } else {
    localStorage.setItem(STORAGE_GROUP_SESSION, JSON.stringify(session));
  }
}

export function loadAdminToken(): string | null {
  return sessionStorage.getItem(STORAGE_ADMIN_TOKEN);
}

export function saveAdminToken(token: string | null): void {
  if (!token) {
    sessionStorage.removeItem(STORAGE_ADMIN_TOKEN);
  } else {
    sessionStorage.setItem(STORAGE_ADMIN_TOKEN, token);
  }
}

export function loadProfileId(): string | null {
  return localStorage.getItem(STORAGE_PROFILE_ID);
}

export function saveProfileId(id: string | null): void {
  if (!id) {
    localStorage.removeItem(STORAGE_PROFILE_ID);
  } else {
    localStorage.setItem(STORAGE_PROFILE_ID, id);
  }
}

/**
 * Создаёт клиент Supabase с динамическими заголовками x-group-token и x-admin-token
 * для строгой RLS-изоляции по group_id на сервере PostgreSQL.
 */
export function createScopedSupabase(groupToken?: string | null, adminToken?: string | null): SupabaseClient {
  const headers: Record<string, string> = {};
  if (groupToken) headers['x-group-token'] = groupToken;
  if (adminToken) headers['x-admin-token'] = adminToken;

  return createClient(SUPABASE_URL || 'https://placeholder.supabase.co', SUPABASE_ANON_KEY || 'placeholder', {
    global: { headers },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
