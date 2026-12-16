export type UserRole =
  | 'student'
  | 'responsible'
  | 'headman'
  | 'tester'
  | 'junior_admin'
  | 'admin';
export interface GroupRecord {
  id: string;
  name: string;
  login?: string;
  created_at?: string;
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

export interface HomeworkAttachment {
  id: string;
  name: string;
  size: number;
  mime_type: string;
  url: string;
  download_url: string;
  uploaded_at: string;
}

export interface HomeworkItem {
  id: string;
  group_id: string;
  schedule_item_id: string;
  due_date: string;
  content_html: string;
  attachments?: HomeworkAttachment[] | null;
  updated_by: string | null;
  updated_at: string;
}

export interface AttendanceRecord {
  id: string;
  group_id: string;
  schedule_item_id: string;
  student_id: string;
  lesson_date: string;
  is_absent: boolean;
  note: string | null;
  marked_by: string | null;
}

export interface GroupSession {
  token: string;
  group_id: string;
  group_name: string;
}

export type AppTab = 'schedule' | 'homework' | 'attendance' | 'settings';
