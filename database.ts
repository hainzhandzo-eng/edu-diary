export type UserRole = 'student' | 'responsible' | 'headman' | 'admin';

export interface Group {
  id: string;
  name: string;
  login: string;
  external_group_id: string | null;
  last_synced_at: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  group_id: string;
  full_name: string;
  role: UserRole;
  can_manage_homework: boolean;
  can_mark_attendance: boolean;
  can_edit_schedule: boolean;
  created_at?: string;
}

export interface ScheduleItem {
  id: string;
  group_id: string;
  day_of_week: number; // 1 = Пн .. 7 = Вс
  lesson_number: number | null; // 1..8 (порядок пары)
  subject: string;
  lesson_type: string | null; // ЛК, ПР, ЛР
  teacher: string | null; // Кто ведёт
  start_time: string; // HH:MM:SS or HH:MM
  duration_minutes: number;
  end_time: string; // HH:MM:SS or HH:MM
  room: string | null;
  source?: 'manual' | 'kubsu';
  external_key?: string | null;
}

export interface HomeworkItem {
  id: string;
  group_id: string;
  schedule_item_id: string;
  due_date: string; // YYYY-MM-DD
  content_html: string;
  updated_by: string | null;
  updated_at: string;
}

export interface AttendanceRecord {
  id: string;
  group_id: string;
  schedule_item_id: string;
  student_id: string;
  lesson_date: string; // YYYY-MM-DD
  is_absent: boolean;
  note: string | null;
  marked_by: string | null;
}

export interface StoredSession {
  token: string;
  groupId: string | null;
  groupName: string | null;
  profileId: string | null;
  isAdmin: boolean;
}

export interface EffectivePermissions {
  canManageHomework: boolean;
  canMarkAttendance: boolean;
  canEditSchedule: boolean;
  canDelegatePermissions: boolean;
  isAdmin: boolean;
}

export function computePermissions(
  profile: Profile | null,
  isAdmin: boolean
): EffectivePermissions {
  if (isAdmin || profile?.role === 'admin') {
    return {
      canManageHomework: true,
      canMarkAttendance: true,
      canEditSchedule: true,
      canDelegatePermissions: true,
      isAdmin: true,
    };
  }
  if (!profile) {
    return {
      canManageHomework: false,
      canMarkAttendance: false,
      canEditSchedule: false,
      canDelegatePermissions: false,
      isAdmin: false,
    };
  }
  const isHeadman = profile.role === 'headman';
  const isResponsible = profile.role === 'responsible';
  return {
    canManageHomework: isHeadman || isResponsible || profile.can_manage_homework,
    canMarkAttendance: isHeadman || profile.can_mark_attendance,
    canEditSchedule: isHeadman || profile.can_edit_schedule,
    canDelegatePermissions: isHeadman,
    isAdmin: false,
  };
}
