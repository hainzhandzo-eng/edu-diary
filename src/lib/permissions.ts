import type { AccountRecord, UserRole } from '../types/database';

export const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Студент',
  responsible: 'Ответственный',
  headman: 'Староста',
  tester: 'Тестировщик',
  junior_admin: 'Младший админ',
  admin: 'Старший админ',
};

/** Старший администратор (полный доступ: техработы, устройства, любые учётки) */
export function isSeniorAdmin(account: AccountRecord | null): boolean {
  return account?.role === 'admin';
}

/** Старший или младший администратор */
export function isAnyAdmin(account: AccountRecord | null): boolean {
  return account?.role === 'admin' || account?.role === 'junior_admin';
}

/** Оставлено для обратной совместимости: возвращает true для Старшего админа */
export function isAdminAccount(account: AccountRecord | null): boolean {
  return account?.role === 'admin';
}

/** Может переключаться между всеми группами (админы + тестировщики) */
export function canSwitchGroups(account: AccountRecord | null): boolean {
  return (
    account?.role === 'admin' ||
    account?.role === 'junior_admin' ||
    account?.role === 'tester'
  );
}

/** Может заходить на сайт во время технических работ */
export function canBypassMaintenance(account: AccountRecord | null): boolean {
  return canSwitchGroups(account);
}

export function isGlobalRole(role: UserRole): boolean {
  return role === 'admin' || role === 'junior_admin' || role === 'tester';
}

export function canManageHomework(account: AccountRecord | null, groupId: string): boolean {
  if (!account) return false;
  if (isAnyAdmin(account)) return true;
  if (account.role === 'tester') return false;
  if (account.group_id !== groupId) return false;
  return account.role === 'headman' || account.can_manage_homework;
}

export function canMarkAttendance(account: AccountRecord | null, groupId: string): boolean {
  if (!account) return false;
  if (isAnyAdmin(account)) return true;
  if (account.role === 'tester') return false;
  if (account.group_id !== groupId) return false;
  return account.role === 'headman' || account.can_mark_attendance;
}

export function canEditSchedule(account: AccountRecord | null, groupId: string): boolean {
  if (!account) return false;
  if (isAnyAdmin(account)) return true;
  if (account.role === 'tester') return false;
  if (account.group_id !== groupId) return false;
  return account.role === 'headman' || account.can_edit_schedule;
}
