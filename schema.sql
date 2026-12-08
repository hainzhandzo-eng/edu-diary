-- ============================================================================
-- Электронный дневник и журнал для 5 учебных групп (Supabase PostgreSQL)
-- Стек: PostgreSQL + pgcrypto + Row Level Security + Supabase Realtime
-- ============================================================================

-- 1. Расширения
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- 2. Вспомогательные служебные таблицы (закрыты от прямого доступа через RLS)
CREATE TABLE IF NOT EXISTS public.app_secrets (
  key TEXT PRIMARY KEY,
  value_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Хеш 10-значного пароля администратора хранится ТОЛЬКО на сервере в bcrypt
INSERT INTO public.app_secrets (key, value_hash)
VALUES ('admin_password', extensions.crypt('65901323aS', extensions.gen_salt('bf', 10)))
ON CONFLICT (key) DO UPDATE
SET value_hash = EXCLUDED.value_hash,
    updated_at = now();

-- 3. Основные таблицы приложения
CREATE TABLE IF NOT EXISTS public.groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  login TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student'
    CHECK (role IN ('student', 'responsible', 'headman', 'admin')),
  can_manage_homework BOOLEAN NOT NULL DEFAULT false,
  can_mark_attendance BOOLEAN NOT NULL DEFAULT false,
  can_edit_schedule BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.schedule_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  subject TEXT NOT NULL,
  start_time TIME NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 90 CHECK (duration_minutes > 0 AND duration_minutes <= 600),
  end_time TIME NOT NULL,
  room TEXT NULL
);

CREATE TABLE IF NOT EXISTS public.homework (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  schedule_item_id UUID NOT NULL REFERENCES public.schedule_items(id) ON DELETE CASCADE,
  due_date DATE NOT NULL,
  content_html TEXT NOT NULL DEFAULT '',
  updated_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  schedule_item_id UUID NOT NULL REFERENCES public.schedule_items(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  lesson_date DATE NOT NULL,
  is_absent BOOLEAN NOT NULL DEFAULT false,
  note TEXT NULL,
  marked_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT attendance_unique_slot UNIQUE (schedule_item_id, student_id, lesson_date)
);

-- Серверные таблицы сессий для изоляции групп и админ-доступа
CREATE TABLE IF NOT EXISTS public.group_sessions (
  token UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '30 days')
);

CREATE TABLE IF NOT EXISTS public.admin_sessions (
  token UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '12 hours')
);

-- Индексы для быстрых запросов по group_id
CREATE INDEX IF NOT EXISTS idx_profiles_group ON public.profiles(group_id);
CREATE INDEX IF NOT EXISTS idx_schedule_group_day ON public.schedule_items(group_id, day_of_week, start_time);
CREATE INDEX IF NOT EXISTS idx_homework_group_due ON public.homework(group_id, due_date);
CREATE INDEX IF NOT EXISTS idx_attendance_group_date ON public.attendance(group_id, lesson_date, schedule_item_id);

-- Авторасчёт end_time на уровне БД, если не передано вручную
CREATE OR REPLACE FUNCTION public.calc_schedule_end_time()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.end_time IS NULL THEN
    NEW.end_time := (NEW.start_time + make_interval(mins => NEW.duration_minutes))::TIME;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_schedule_end_time ON public.schedule_items;
CREATE TRIGGER trg_schedule_end_time
BEFORE INSERT OR UPDATE ON public.schedule_items
FOR EACH ROW EXECUTE FUNCTION public.calc_schedule_end_time();

-- Автообновление updated_at для homework
CREATE OR REPLACE FUNCTION public.touch_homework_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_homework_updated_at ON public.homework;
CREATE TRIGGER trg_homework_updated_at
BEFORE INSERT OR UPDATE ON public.homework
FOR EACH ROW EXECUTE FUNCTION public.touch_homework_updated_at();

-- 4. Функции извлечения текущей сессии из заголовков HTTP-запроса
CREATE OR REPLACE FUNCTION public.get_request_header(header_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  headers_json JSONB;
BEGIN
  headers_json := COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::JSONB;
  RETURN headers_json ->> lower(header_name);
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_group_id()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  raw_token TEXT;
  v_group_id UUID;
BEGIN
  raw_token := public.get_request_header('x-group-token');
  IF raw_token IS NULL OR raw_token = '' THEN
    RETURN NULL;
  END IF;

  SELECT gs.group_id
    INTO v_group_id
    FROM public.group_sessions gs
   WHERE gs.token = raw_token::UUID
     AND gs.expires_at > now();

  RETURN v_group_id;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_valid_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  raw_token TEXT;
  v_exists BOOLEAN;
BEGIN
  raw_token := public.get_request_header('x-admin-token');
  IF raw_token IS NULL OR raw_token = '' THEN
    RETURN FALSE;
  END IF;

  SELECT EXISTS (
    SELECT 1
      FROM public.admin_sessions s
     WHERE s.token = raw_token::UUID
       AND s.expires_at > now()
  ) INTO v_exists;

  RETURN COALESCE(v_exists, FALSE);
EXCEPTION WHEN OTHERS THEN
  RETURN FALSE;
END;
$$;

-- 5. Включение Row Level Security (RLS) и политики изоляции по group_id
ALTER TABLE public.app_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homework ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

-- Прямой доступ к app_secrets, group_sessions, admin_sessions полностью закрыт (политик нет).
-- Запрещаем чтение password_hash через PostgREST для anon/authenticated
REVOKE SELECT ON public.groups FROM anon, authenticated;
GRANT SELECT (id, name, login, created_at) ON public.groups TO anon, authenticated;

-- Политики для groups
DROP POLICY IF EXISTS "groups_isolation_select" ON public.groups;
CREATE POLICY "groups_isolation_select" ON public.groups
  FOR SELECT
  USING (id = public.current_group_id() OR public.is_valid_admin());

-- Политики для profiles
DROP POLICY IF EXISTS "profiles_isolation_all" ON public.profiles;
CREATE POLICY "profiles_isolation_all" ON public.profiles
  FOR ALL
  USING (group_id = public.current_group_id() OR public.is_valid_admin())
  WITH CHECK (group_id = public.current_group_id() OR public.is_valid_admin());

-- Политики для schedule_items
DROP POLICY IF EXISTS "schedule_isolation_all" ON public.schedule_items;
CREATE POLICY "schedule_isolation_all" ON public.schedule_items
  FOR ALL
  USING (group_id = public.current_group_id() OR public.is_valid_admin())
  WITH CHECK (group_id = public.current_group_id() OR public.is_valid_admin());

-- Политики для homework
DROP POLICY IF EXISTS "homework_isolation_all" ON public.homework;
CREATE POLICY "homework_isolation_all" ON public.homework
  FOR ALL
  USING (group_id = public.current_group_id() OR public.is_valid_admin())
  WITH CHECK (group_id = public.current_group_id() OR public.is_valid_admin());

-- Политики для attendance
DROP POLICY IF EXISTS "attendance_isolation_all" ON public.attendance;
CREATE POLICY "attendance_isolation_all" ON public.attendance
  FOR ALL
  USING (group_id = public.current_group_id() OR public.is_valid_admin())
  WITH CHECK (group_id = public.current_group_id() OR public.is_valid_admin());

-- 6. Серверные RPC-функции (SECURITY DEFINER)

-- 6.1 Keep-alive ping для GitHub Actions (без доступа к пользовательским данным)
CREATE OR REPLACE FUNCTION public.keep_alive_ping()
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('status', 'ok', 'ts', now());
$$;

-- 6.2 Вход в учебную группу по логину и паролю
CREATE OR REPLACE FUNCTION public.login_group(p_login TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_group RECORD;
  v_token UUID;
BEGIN
  SELECT id, name, password_hash
    INTO v_group
    FROM public.groups
   WHERE lower(login) = lower(trim(p_login));

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Неверный логин или пароль группы');
  END IF;

  IF extensions.crypt(p_password, v_group.password_hash) <> v_group.password_hash THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Неверный логин или пароль группы');
  END IF;

  -- Очистка просроченных сессий
  DELETE FROM public.group_sessions WHERE expires_at < now();

  INSERT INTO public.group_sessions (group_id)
  VALUES (v_group.id)
  RETURNING token INTO v_token;

  RETURN jsonb_build_object(
    'ok', true,
    'token', v_token,
    'group_id', v_group.id,
    'group_name', v_group.name
  );
END;
$$;

-- 6.3 Серверная проверка пароля администратора через pgcrypto
CREATE OR REPLACE FUNCTION public.verify_admin_password(input_pass TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
  v_token UUID;
BEGIN
  SELECT value_hash INTO v_hash
    FROM public.app_secrets
   WHERE key = 'admin_password';

  IF v_hash IS NULL OR input_pass IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Неверный пароль администратора');
  END IF;

  IF extensions.crypt(input_pass, v_hash) <> v_hash THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Неверный пароль администратора');
  END IF;

  DELETE FROM public.admin_sessions WHERE expires_at < now();

  INSERT INTO public.admin_sessions DEFAULT VALUES
  RETURNING token INTO v_token;

  RETURN jsonb_build_object(
    'ok', true,
    'token', v_token
  );
END;
$$;

-- 6.4 Делегирование прав старостой (только внутри своей группы)
CREATE OR REPLACE FUNCTION public.headman_update_permissions(
  p_actor_id UUID,
  p_target_id UUID,
  p_can_manage_homework BOOLEAN,
  p_can_mark_attendance BOOLEAN,
  p_can_edit_schedule BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id UUID;
  v_actor RECORD;
  v_target RECORD;
BEGIN
  v_group_id := public.current_group_id();

  IF NOT public.is_valid_admin() THEN
    IF v_group_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Нет активной сессии группы');
    END IF;

    SELECT id, group_id, role INTO v_actor
      FROM public.profiles
     WHERE id = p_actor_id;

    IF NOT FOUND OR v_actor.group_id <> v_group_id OR v_actor.role <> 'headman' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Недостаточно прав: требуется роль Старосты');
    END IF;
  END IF;

  SELECT id, group_id, role INTO v_target
    FROM public.profiles
   WHERE id = p_target_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Профиль не найден');
  END IF;

  IF NOT public.is_valid_admin() AND v_target.group_id <> v_group_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Нельзя менять права участника другой группы');
  END IF;

  IF v_target.role NOT IN ('student', 'responsible') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Доп. права выдаются только Студентам и Ответственным');
  END IF;

  UPDATE public.profiles
     SET can_manage_homework = p_can_manage_homework,
         can_mark_attendance = p_can_mark_attendance,
         can_edit_schedule = p_can_edit_schedule
   WHERE id = p_target_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 6.5 Админ-RPC: список всех 5 групп (без password_hash)
CREATE OR REPLACE FUNCTION public.admin_list_groups()
RETURNS TABLE (id UUID, name TEXT, login TEXT, created_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_valid_admin() THEN
    RAISE EXCEPTION 'Доступ запрещён: требуется авторизация администратора';
  END IF;

  RETURN QUERY
  SELECT g.id, g.name, g.login, g.created_at
    FROM public.groups g
   ORDER BY g.name ASC;
END;
$$;

-- 6.6 Админ-RPC: смена имени, логина и/или пароля группы
CREATE OR REPLACE FUNCTION public.admin_update_group_credentials(
  p_group_id UUID,
  p_name TEXT,
  p_login TEXT,
  p_new_password TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NOT public.is_valid_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Доступ запрещён');
  END IF;

  UPDATE public.groups
     SET name = trim(p_name),
         login = lower(trim(p_login)),
         password_hash = CASE
           WHEN p_new_password IS NOT NULL AND length(trim(p_new_password)) > 0
             THEN extensions.crypt(p_new_password, extensions.gen_salt('bf', 10))
           ELSE password_hash
         END
   WHERE id = p_group_id;

  RETURN jsonb_build_object('ok', true);
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('ok', false, 'error', 'Логин уже занят другой группой');
END;
$$;

-- 6.7 Админ-RPC: выдача групповой сессии для быстрого переключения в любую группу
CREATE OR REPLACE FUNCTION public.admin_enter_group(p_group_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group RECORD;
  v_token UUID;
BEGIN
  IF NOT public.is_valid_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Доступ запрещён');
  END IF;

  SELECT id, name INTO v_group FROM public.groups WHERE id = p_group_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Группа не найдена');
  END IF;

  INSERT INTO public.group_sessions (group_id)
  VALUES (v_group.id)
  RETURNING token INTO v_token;

  RETURN jsonb_build_object(
    'ok', true,
    'token', v_token,
    'group_id', v_group.id,
    'group_name', v_group.name
  );
END;
$$;

-- 6.8 Админ-RPC: список всех профилей по всем группам
CREATE OR REPLACE FUNCTION public.admin_list_all_profiles()
RETURNS TABLE (
  id UUID,
  group_id UUID,
  full_name TEXT,
  role TEXT,
  can_manage_homework BOOLEAN,
  can_mark_attendance BOOLEAN,
  can_edit_schedule BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_valid_admin() THEN
    RAISE EXCEPTION 'Доступ запрещён';
  END IF;

  RETURN QUERY
  SELECT p.id, p.group_id, p.full_name, p.role,
         p.can_manage_homework, p.can_mark_attendance, p.can_edit_schedule
    FROM public.profiles p
   ORDER BY p.group_id, p.role, p.full_name;
END;
$$;

-- 6.9 Админ-RPC: создание / редактирование / перенос пользователя между группами
CREATE OR REPLACE FUNCTION public.admin_upsert_profile(
  p_id UUID,
  p_group_id UUID,
  p_full_name TEXT,
  p_role TEXT,
  p_can_manage_homework BOOLEAN DEFAULT false,
  p_can_mark_attendance BOOLEAN DEFAULT false,
  p_can_edit_schedule BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF NOT public.is_valid_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Доступ запрещён');
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.profiles (
      group_id, full_name, role,
      can_manage_homework, can_mark_attendance, can_edit_schedule
    )
    VALUES (
      p_group_id, trim(p_full_name), p_role,
      p_can_manage_homework, p_can_mark_attendance, p_can_edit_schedule
    )
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.profiles
       SET group_id = p_group_id,
           full_name = trim(p_full_name),
           role = p_role,
           can_manage_homework = p_can_manage_homework,
           can_mark_attendance = p_can_mark_attendance,
           can_edit_schedule = p_can_edit_schedule
     WHERE id = p_id
     RETURNING id INTO v_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

-- 6.10 Админ-RPC: удаление пользователя
CREATE OR REPLACE FUNCTION public.admin_delete_profile(p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_valid_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Доступ запрещён');
  END IF;

  DELETE FROM public.profiles WHERE id = p_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Права на вызов RPC для клиента (anon / authenticated)
GRANT EXECUTE ON FUNCTION public.keep_alive_ping() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.login_group(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_admin_password(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.headman_update_permissions(UUID, UUID, BOOLEAN, BOOLEAN, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_groups() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_group_credentials(UUID, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_enter_group(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_all_profiles() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_upsert_profile(UUID, UUID, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_profile(UUID) TO anon, authenticated;

-- 7. Активация Supabase Realtime (publication supabase_realtime)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND tablename = 'schedule_items'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.schedule_items;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND tablename = 'homework'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.homework;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND tablename = 'attendance'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND tablename = 'profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
  END IF;
END;
$$;

-- 8. Начальное заполнение (Seed): ровно 5 учебных групп + стартовые профили и расписание
INSERT INTO public.groups (name, login, password_hash)
VALUES
  ('Группа 1', 'group1', extensions.crypt('group1pass', extensions.gen_salt('bf', 10))),
  ('Группа 2', 'group2', extensions.crypt('group2pass', extensions.gen_salt('bf', 10))),
  ('Группа 3', 'group3', extensions.crypt('group3pass', extensions.gen_salt('bf', 10))),
  ('Группа 4', 'group4', extensions.crypt('group4pass', extensions.gen_salt('bf', 10))),
  ('Группа 5', 'group5', extensions.crypt('group5pass', extensions.gen_salt('bf', 10)))
ON CONFLICT (login) DO NOTHING;

-- Стартовые профили для каждой группы (чтобы сразу проверить все роли)
DO $$
DECLARE
  g RECORD;
  v_g1_id UUID;
BEGIN
  FOR g IN SELECT id, name, login FROM public.groups ORDER BY login LOOP
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE group_id = g.id) THEN
      INSERT INTO public.profiles (group_id, full_name, role, can_manage_homework, can_mark_attendance, can_edit_schedule)
      VALUES
        (g.id, 'Староста (' || g.name || ')', 'headman', true, true, true),
        (g.id, 'Ответственный (' || g.name || ')', 'responsible', true, false, false),
        (g.id, 'Иванов Алексей', 'student', false, false, false),
        (g.id, 'Смирнова Мария', 'student', false, false, false),
        (g.id, 'Петров Дмитрий', 'student', false, false, false);
    END IF;
  END LOOP;

  SELECT id INTO v_g1_id FROM public.groups WHERE login = 'group1';
  IF v_g1_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.schedule_items WHERE group_id = v_g1_id) THEN
    INSERT INTO public.schedule_items (group_id, day_of_week, subject, start_time, duration_minutes, end_time, room)
    VALUES
      (v_g1_id, 1, 'Высшая математика', '09:00', 90, '10:30', 'Ауд. 305'),
      (v_g1_id, 1, 'Программирование', '10:45', 90, '12:15', 'Лаб. 204'),
      (v_g1_id, 2, 'Базы данных', '09:00', 90, '10:30', 'Лаб. 210'),
      (v_g1_id, 3, 'Английский язык', '12:30', 90, '14:00', 'Ауд. 112');
  END IF;
END;
$$;
