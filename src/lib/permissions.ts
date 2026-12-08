import type { Profile, UserRole } from '../types/database';

export const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Студент',
  responsible: 'Ответственный',
  headman: 'Староста',
  admin: 'Администратор',
};

export function canManageHomework(profile: Profile | null, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  if (!profile) return false;
  return (
    profile.role === 'headman' ||
    profile.role === 'responsible' ||
    profile.role === 'admin' ||
    profile.can_manage_homework
  );
}

export function canMarkAttendance(profile: Profile | null, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  if (!profile) return false;
  return (
    profile.role === 'headman' ||
    profile.role === 'admin' ||
    profile.can_mark_attendance
  );
}

export function canEditSchedule(profile: Profile | null, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  if (!profile) return false;
  return (
    profile.role === 'headman' ||
    profile.role === 'admin' ||
    profile.can_edit_schedule
  );
}

export function canDelegatePermissions(profile: Profile | null, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  return profile?.role === 'headman';
}
