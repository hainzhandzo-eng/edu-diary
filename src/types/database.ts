export type UserRole = 'student' | 'responsible' | 'headman' | 'admin';

export interface GroupRecord {
  id: string;
  name: string;
  login?: string;
}

export interface AccountRecord {
  id: string;
  login: string;
  full_name: string;
  group_id: string | null;
  group_name?: string | null;
  role: UserRole;
  can_manage_homework: boolean;
  can_mark_attendance: boolean;
  can_edit_schedule: boolean;
  is_active: boolean;
  created_at?: string;
}

export interface AuthSession {
  token: string;
  account: AccountRecord;
}

export interface Profile {
  id: string;
  group_id: string;
  full_name: string;
  role: UserRole;
  can_manage_homework: boolean;
  can_mark_attendance: boolean;
  can_edit_schedule: boolean;
}

export interface ScheduleItem {
  id: string;
  group_id: string;
  day_of_week: number;
  subject: string;
  start_time: string;
  duration_minutes: number;
  end_time: string;
  room: string | null;
  teacher_name?: string | null;
}

export interface HomeworkItem {
  id: string;
  group_id: string;
  schedule_item_id: string;
  target_date: string;
  content_html: string;
  updated_by: string | null;
  updated_at: string;
}

export interface AttendanceRecord {
  id: string;
  group_id: string;
  schedule_item_id: string;
  student_profile_id: string;
  lesson_date: string;
  is_present: boolean;
  note: string | null;
  marked_by: string | null;
}

export type AppTab = 'schedule' | 'homework' | 'attendance' | 'settings';
