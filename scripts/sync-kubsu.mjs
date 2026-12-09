/**
 * Универсальный синхронизатор расписания КубГУ (cube.nlabs.su) -> Supabase
 * Работает и с CSS Grid (div), и с HTML-таблицами (table), по координатам колонок и строк.
 */

import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('ERROR: Задайте SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const KUBSU_BELL_SCHEDULE = {
  1: { start: '08:00', end: '09:30' },
  2: { start: '09:40', end: '11:10' },
  3: { start: '11:40', end: '13:10' },
  4: { start: '13:20', end: '14:50' },
  5: { start: '15:00', end: '16:30' },
  6: { start: '16:40', end: '18:10' },
  7: { start: '18:20', end: '19:50' },
  8: { start: '20:00', end: '21:30' },
};

function calcDurationMinutes(start, end) {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return 90;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : 90;
}

function makeExternalKey(dayOfWeek, lessonNumber, subject, lessonType) {
  const normSubj = subject.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 60);
  const normType = (lessonType || '').toLowerCase().trim();
  return `kubsu:d${dayOfWeek}:n${lessonNumber}:${normType}:${normSubj}`;
}

async function scrapeGroupSchedule(page, externalGroupId) {
  const url = `https://cube.nlabs.su/timetable/groups/${externalGroupId}/lessons?view=calendar`;
  console.log(`→ Загрузка ${url}`);

  await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });

  // Ждём появления сетки расписания (дни недели или время пар), не привязываясь к <table>
  await page.waitForFunction(
    () => /понедельник|вторник|08:00|09:40/i.test(document.body?.innerText || ''),
    { timeout: 30000 }
  );
  await page.waitForTimeout(1200);

  const rawLessons = await page.evaluate(() => {
    const dayMatchers = [
      { day: 1, re: /^понедельник\b/i },
      { day: 2, re: /^вторник\b/i },
      { day: 3, re: /^среда\b/i },
      { day: 4, re: /^четверг\b/i },
      { day: 5, re: /^пятница\b/i },
      { day: 6, re: /^суббота\b/i },
      { day: 7, re: /^воскресенье\b/i },
    ];

    const slotStarts = [
      { num: 1, start: '08:00', end: '09:30' },
      { num: 2, start: '09:40', end: '11:10' },
      { num: 3, start: '11:40', end: '13:10' },
      { num: 4, start: '13:20', end: '14:50' },
      { num: 5, start: '15:00', end: '16:30' },
      { num: 6, start: '16:40', end: '18:10' },
      { num: 7, start: '18:20', end: '19:50' },
      { num: 8, start: '20:00', end: '21:30' },
    ];

    const allEls = Array.from(document.querySelectorAll('*'));

    // 1. Находим колонки дней недели по их координатам X
    const dayCols = [];
    for (const dm of dayMatchers) {
      const matches = allEls.filter((el) => {
        if (el.children.length > 2) return false;
        const txt = (el.innerText || '').trim();
        return dm.re.test(txt) && txt.length < 40;
      });
      if (matches.length > 0) {
        const best = matches.sort(
          (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top
        )[0];
        const r = best.getBoundingClientRect();
        if (r.width > 40) {
          dayCols.push({ day: dm.day, left: r.left, right: r.right, cx: (r.left + r.right) / 2 });
        }
      }
    }

    // 2. Находим строки пар (1..8) по времени начала (08:00..20:00) и их координатам Y
    const lessonRows = [];
    for (const slot of slotStarts) {
      const matches = allEls.filter((el) => {
        if (el.children.length > 3) return false;
        const txt = (el.innerText || '').trim();
        return txt.includes(slot.start) && txt.length < 30;
      });
      if (matches.length > 0) {
        // Берём самый левый элемент (столбец времени)
        const best = matches.sort(
          (a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left
        )[0];
        const r = best.getBoundingClientRect();
        lessonRows.push({
          num: slot.num,
          start: slot.start,
          end: slot.end,
          top: r.top,
          bottom: r.bottom,
          cy: (r.top + r.bottom) / 2,
        });
      }
    }

    if (dayCols.length === 0 || lessonRows.length === 0) {
      return {
        debug: {
          dayColsCount: dayCols.length,
          lessonRowsCount: lessonRows.length,
          snippet: (document.body?.innerText || '').slice(0, 400),
        },
        items: [],
      };
    }

    const minX = Math.min(...dayCols.map((c) => c.left)) - 15;
    const minY = Math.min(...lessonRows.map((r) => r.top)) - 30;

    // 3. Ищем карточки занятий внутри сетки (содержат бейдж ЛК/ПР/ЛР или кликабельный блок)
    const cardEls = allEls.filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 60 || r.height < 28 || r.width > 420 || r.height > 260) return false;
      if (r.left < minX || r.top < minY) return false;
      const txt = (el.innerText || '').trim();
      if (!txt || /^(нет занятий|ксрс)$/i.test(txt)) return false;
      // Карточка содержит тип занятия (ЛК/ПР/ЛР/...) и название
      return /\b(ЛК|ПР|ЛР|ЭКЗ|ЗАЧ|КОНС)\b/.test(txt);
    });

    // Оставляем самые компактные (внутренние) карточки, чтобы не дублировать контейнеры
    const leafCards = cardEls.filter(
      (el) => !cardEls.some((other) => other !== el && el.contains(other))
    );

    const items = [];
    for (const card of leafCards) {
      const r = card.getBoundingClientRect();
      const cx = (r.left + r.right) / 2;
      const cy = (r.top + r.bottom) / 2;

      // Ближайший день недели по X
      const nearestCol = dayCols.reduce((best, col) =>
        Math.abs(col.cx - cx) < Math.abs(best.cx - cx) ? col : best
      );

      // Ближайший номер пары по Y
      const nearestRow = lessonRows.reduce((best, row) =>
        Math.abs(row.cy - cy) < Math.abs(best.cy - cy) ? row : best
      );

      const rawLines = (card.innerText || '')
        .split('\n')
        .map((l) => l.replace(/\s+/g, ' ').trim())
        .filter(Boolean);

      let lessonType = null;
      const restLines = [];
      for (const line of rawLines) {
        if (/^(ЛК|ПР|ЛР|ЭКЗ|ЗАЧ|КОНС)$/i.test(line)) {
          lessonType = line.toUpperCase();
        } else if (!/^(нет занятий|ксрс)$/i.test(line)) {
          restLines.push(line);
        }
      }

      if (restLines.length === 0) continue;

      let teacher = null;
      const subjectParts = [];
      for (let i = 0; i < restLines.length; i++) {
        const line = restLines[i];
        const looksLikeTeacher =
          /^[А-ЯЁA-Z][а-яёa-z-]+\s+[А-ЯЁA-Z]\.\s*[А-ЯЁA-Z]\.?/.test(line) ||
          (i === restLines.length - 1 && restLines.length >= 2);
        if (looksLikeTeacher && !teacher) {
          teacher = line;
        } else {
          subjectParts.push(line);
        }
      }

      const subject = (subjectParts.join(' ') || restLines[0]).trim();
      const titleAttr =
        card.getAttribute('title') ||
        card.querySelector('[title]')?.getAttribute('title') ||
        '';

      items.push({
        day_of_week: nearestCol.day,
        lesson_number: nearestRow.num,
        start_time: nearestRow.start,
        end_time: nearestRow.end,
        lesson_type: lessonType,
        subject: titleAttr && titleAttr.length > subject.length ? titleAttr.trim() : subject,
        teacher: teacher || null,
      });
    }

    return {
      debug: { dayColsCount: dayCols.length, lessonRowsCount: lessonRows.length },
      items,
    };
  });

  if (rawLessons.items.length === 0) {
    console.log('Диагностика страницы:', JSON.stringify(rawLessons.debug));
  }

  const seenKeys = new Set();
  const normalized = [];

  for (const item of rawLessons.items) {
    const fallback = KUBSU_BELL_SCHEDULE[item.lesson_number] || {
      start: '08:00',
      end: '09:30',
    };
    const start_time = item.start_time || fallback.start;
    const end_time = item.end_time || fallback.end;
    const duration_minutes = calcDurationMinutes(start_time, end_time);
    const external_key = makeExternalKey(
      item.day_of_week,
      item.lesson_number,
      item.subject,
      item.lesson_type
    );

    if (seenKeys.has(external_key)) continue;
    seenKeys.add(external_key);

    normalized.push({
      day_of_week: item.day_of_week,
      lesson_number: item.lesson_number,
      subject: item.subject,
      lesson_type: item.lesson_type,
      teacher: item.teacher,
      start_time,
      end_time,
      duration_minutes,
      room: null,
      source: 'kubsu',
      external_key,
    });
  }

  return normalized;
}

async function syncGroupToSupabase(group, scrapedLessons) {
  const { data: existingRows, error: fetchErr } = await supabase
    .from('schedule_items')
    .select('id, external_key, source')
    .eq('group_id', group.id)
    .eq('source', 'kubsu');

  if (fetchErr) throw fetchErr;

  const incomingKeys = new Set(scrapedLessons.map((l) => l.external_key));

  if (scrapedLessons.length > 0) {
    const rowsToUpsert = scrapedLessons.map((l) => ({
      group_id: group.id,
      ...l,
    }));

    const { error: upsertErr } = await supabase
      .from('schedule_items')
      .upsert(rowsToUpsert, { onConflict: 'group_id,external_key' });

    if (upsertErr) throw upsertErr;
  }

  const staleIds = (existingRows || [])
    .filter((r) => r.external_key && !incomingKeys.has(r.external_key))
    .map((r) => r.id);

  if (staleIds.length > 0) {
    const { error: delErr } = await supabase
      .from('schedule_items')
      .delete()
      .in('id', staleIds);
    if (delErr) throw delErr;
  }

  await supabase
    .from('groups')
    .update({ last_synced_at: new Date().toISOString() })
    .eq('id', group.id);

  console.log(
    `✓ ${group.name} (ID ${group.external_group_id}): синхронизировано пар: ${scrapedLessons.length}, удалено устаревших: ${staleIds.length}`
  );
}

async function main() {
  const { data: groups, error } = await supabase
    .from('groups')
    .select('id, name, external_group_id')
    .not('external_group_id', 'is', null)
    .order('name', { ascending: true });

  if (error) throw error;
  if (!groups || groups.length === 0) {
    console.log('Нет групп с заданным external_group_id.');
    return;
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  let failed = 0;
  for (const group of groups) {
    try {
      const lessons = await scrapeGroupSchedule(page, group.external_group_id);
      await syncGroupToSupabase(group, lessons);
    } catch (err) {
      failed += 1;
      console.error(`✗ Ошибка для ${group.name} (${group.external_group_id}):`, err);
    }
  }

  await browser.close();

  if (failed > 0) {
    process.exit(1);
  }
  console.log('Синхронизация всех групп успешно завершена.');
}

main().catch((err) => {
  console.error('Критическая ошибка синхронизации:', err);
  process.exit(1);
});
