/// <reference types="vite/client" />
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AuthSession } from '../types/database';

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  'https://vgkfvxvdcovlamqtdvzv.supabase.co';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZna2Z2eHZkY292bGFtcXRkdnp2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NDE5OTYsImV4cCI6MjExMjMxNzk5Nn0.Dm3EP34-9SP8SifSoYpd_AYltKY2Ljl-9lSdqvLphaU';

const STORAGE_AUTH_SESSION = 'edu_diary_auth_session_v2';
const STORAGE_ADMIN_GROUP_ID = 'edu_diary_admin_active_group_v2';

export function loadAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_AUTH_SESSION);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(session: AuthSession | null): void {
  if (!session) {
    localStorage.removeItem(STORAGE_AUTH_SESSION);
  } else {
    localStorage.setItem(STORAGE_AUTH_SESSION, JSON.stringify(session));
  }
}

export function loadAdminActiveGroupId(): string | null {
  return localStorage.getItem(STORAGE_ADMIN_GROUP_ID);
}

export function saveAdminActiveGroupId(groupId: string | null): void {
  if (!groupId) {
    localStorage.removeItem(STORAGE_ADMIN_GROUP_ID);
  } else {
    localStorage.setItem(STORAGE_ADMIN_GROUP_ID, groupId);
  }
}

export function getClientDeviceLabel(): string {
  try {
    const ua = navigator.userAgent || '';
    const isTg = Boolean((window as unknown as { Telegram?: { WebApp?: unknown } }).Telegram?.WebApp);
    const os = /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Mac OS X/i.test(ua)
            ? 'macOS'
            : /Linux/i.test(ua)
              ? 'Linux'
              : 'Устройство';
    const browser = isTg
      ? 'Telegram Mini App'
      : /Edg/i.test(ua)
        ? 'Edge'
        : /Chrome/i.test(ua)
          ? 'Chrome'
          : /Safari/i.test(ua)
            ? 'Safari'
            : /Firefox/i.test(ua)
              ? 'Firefox'
              : 'Браузер';
    return `${os} • ${browser}`;
  } catch {
    return 'Веб-браузер';
  }
}

export function createScopedSupabase(authToken?: string | null): SupabaseClient {
  const headers: Record<string, string> = {};
  if (authToken) headers['x-auth-token'] = authToken;

  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
