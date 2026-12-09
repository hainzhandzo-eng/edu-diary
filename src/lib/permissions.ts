import type { AccountRecord, UserRole } from '../types/database';

export const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Студент',
  responsible: 'Ответственный',
  headman: 'Староста',
  admin: 'Администратор',
};

export function isAdminAccount(account: AccountRecord | null): boolean {
  return account?.role === 'admin';
}

export function canManageHomework(account: AccountRecord | null, groupId: string): boolean {
  if (!account) return false;
  if (account.role === 'admin') return true;
  if (account.group_id !== groupId) return false;
  return (
    account.role === 'headman' ||
    account.role === 'responsible' ||
    account.can_manage_homework
  );
}

export function canMarkAttendance(account: AccountRecord | null, groupId: string): boolean {
  if (!account) return false;
  if (account.role === 'admin') return true;
  if (account.group_id !== groupId) return false;
  return account.role === 'headman' || account.can_mark_attendance;
}

export function canEditSchedule(account: AccountRecord | null, groupId: string): boolean {
  if (!account) return false;
  if (account.role === 'admin') return true;
  if (account.group_id !== groupId) return false;
  return account.role === 'headman' || account.can_edit_schedule;
}
