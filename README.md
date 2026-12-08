# Электронный дневник и журнал для 5 учебных групп

Готовое PWA-приложение на **React + Vite + TypeScript + Tailwind CSS + Supabase (PostgreSQL, Realtime, RLS)** для бесплатного деплоя на **Cloudflare Pages** с защитой БД от засыпания через **GitHub Actions**.

## Быстрый старт (100% бесплатно)

### Шаг 1. Настройка Supabase
1. Создайте бесплатный проект на [supabase.com](https://supabase.com).
2. Откройте **SQL Editor** → вставьте целиком файл `supabase/schema.sql` → нажмите **Run**.
3. В **Project Settings → API** скопируйте:
   - `Project URL` (`VITE_SUPABASE_URL`)
   - `anon public key` (`VITE_SUPABASE_ANON_KEY`)

### Шаг 2. Локальная проверка (опционально)
```bash
cp .env.example .env
# Вставьте VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в .env
npm install
npm run dev
```

### Шаг 3. Публикация в GitHub и защита от паузы БД
1. Загрузите проект в свой репозиторий GitHub.
2. Откройте **Settings → Secrets and variables → Actions** и добавьте 2 секрета:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
3. Вкладка **Actions → Supabase Keep-Alive → Run workflow** — убедитесь, что запрос вернул HTTP 200 и `{"status":"ok"}`. Далее cron будет запускаться автоматически каждые 5 дней.

### Шаг 4. Бесплатный хостинг на Cloudflare Pages
1. Зайдите в [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Connect to Git**.
2. Выберите ваш репозиторий:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. В разделе **Environment variables** добавьте `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY`.
4. Нажмите **Save and Deploy**.

## Стартовые учётные данные (из seed)
- **Группы 1–5:** логины `group1`..`group5`, пароли `group1pass`..`group5pass` (сразу смените их через панель Администратора).
- **Администратор:** раздел «Настройки» → пароль проверяется на сервере через `verify_admin_password` (`pgcrypto`).
