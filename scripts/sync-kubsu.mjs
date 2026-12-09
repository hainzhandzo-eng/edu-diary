/**
 * Автоматический синхронизатор расписания КубГУ (cube.nlabs.su) -> Supabase
 * Поддерживает группы РГФ, ФПЛ: 121 (2205), 122 (2295), 123 (2296), 124 (2297), 125 (2298)
 *
 * Запускается бесплатно по расписанию через GitHub Actions (.github/workflows/sync-kubsu.yml)
 * или вручную: node scripts/sync-kubsu.mjs
 *
 * Требуемые переменные окружения:
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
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

// Официальная сетка звонков КубГУ (fallback, если время не удалось прочитать из ячейки)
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

const DAY_NAME_TO_NUM = {
  понедельник: 1,
  пн: 1,
  вторник: 2,
  вт: 2,
  среда: 3,
  ср: 3,
  четверг: 4,
  чт: 4,
  пятница: 5,
  пт: 5,
  суббота: 6,
  сб: 6,
  воскресенье: 7,
  вс: 7,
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

/**
 * Парсит страницу https://cube.nlabs.su/timetable/groups/<externalId>/lessons?view=calendar
 * Извлекает: день недели, номер пары, время, тип (ЛК/ПР/ЛР), полное название и преподавателя.
 */
async function scrapeGroupSchedule(page, externalGroupId) {
  const url = `https://cube.nlabs.su/timetable/groups/${externalGroupId}/lessons?view=calendar`;
  console.log(`→ Загрузка ${url}`);

  await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
  // Ждём появления таблицы расписания
  await page.waitForSelector('table', { timeout: 20000 });
  await page.waitForTimeout(800);

  const rawLessons = await page.evaluate((dayMap) => {
    const table = document.querySelector('table');
    if (!table) return [];

    // Определяем соответствие индекса столбца -> день недели (1..7)
    const headerCells = Array.from(table.querySelectorAll('thead th, thead td'));
    const colToDay = {};
    headerCells.forEach((cell, idx) => {
      const txt = (cell.textContent || '').toLowerCase().trim();
      for (const [key, dayNum] of Object.entries(dayMap)) {
        if (txt.includes(key)) {
          colToDay[idx] = dayNum;
          break;
        }
      }
    });

    const rows = Array.from(table.querySelectorAll('tbody tr'));
    const results = [];

    for (const row of rows) {
      const cells = Array.from(row.querySelectorAll('th, td'));
      if (cells.length < 3) continue;

      // Первый столбец — номер пары (1..8)
      const numMatch = (cells[0].textContent || '').match(/\d+/);
      if (!numMatch) continue;
      const lessonNumber = parseInt(numMatch[0], 10);
      if (lessonNumber < 1 || lessonNumber > 12) continue;

      // Второй столбец — время начала и окончания (например, 08:00 09:30)
      const timeText = cells[1].textContent || '';
      const timeMatches = timeText.match(/\d{1,2}:\d{2}/g) || [];
      const startTime = timeMatches[0] ? timeMatches[0].padStart(5, '0') : null;
      const endTime = timeMatches[1] ? timeMatches[1].padStart(5, '0') : null;

      // Остальные столбцы — дни недели
      for (let colIdx = 2; colIdx < cells.length; colIdx++) {
        const dayOfWeek = colToDay[colIdx] || (colIdx - 1);
        if (dayOfWeek < 1 || dayOfWeek > 7) continue;

        const cell = cells[colIdx];
        const cellFullText = (cell.textContent || '').replace(/\s+/g, ' ').trim();
        if (
          !cellFullText ||
          /^нет занятий$/i.test(cellFullText) ||
          /^ксрс$/i.test(cellFullText)
        ) {
          continue;
        }

        // Ищем отдельные карточки занятий внутри ячейки (может быть 1 или 2 подгруппы)
        const cardCandidates = Array.from(
          cell.querySelectorAll('[role="button"], button, .cursor-pointer, > div > div')
        ).filter((el) => {
          const t = (el.textContent || '').trim();
          return t.length > 2 && !/^(нет занятий|ксрс)$/i.test(t);
        });

        // Берём только листовые/верхние карточки, избегая дублей вложенных div
        const uniqueCards = [];
        for (const el of cardCandidates) {
          const isChildOfExisting = uniqueCards.some((parent) => parent.contains(el));
          if (!isChildOfExisting) {
            uniqueCards.push(el);
          }
        }

        const targets = uniqueCards.length > 0 ? uniqueCards : [cell];

        for (const card of targets) {
          const rawLines = (card.innerText || card.textContent || '')
            .split('\n')
            .map((l) => l.replace(/\s+/g, ' ').trim())
            .filter(Boolean);

          if (rawLines.length === 0) continue;
          if (rawLines.length === 1 && /^(нет занятий|ксрс)$/i.test(rawLines[0])) {
            continue;
          }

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

          // Определяем преподавателя (обычно строка вида «Фамилия И.О.» или последняя строка)
          let teacher = null;
          let subjectParts = [];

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

          results.push({
            day_of_week: dayOfWeek,
            lesson_number: lessonNumber,
            start_time: startTime,
            end_time: endTime,
            lesson_type: lessonType,
            subject: titleAttr && titleAttr.length > subject.length ? titleAttr.trim() : subject,
            teacher: teacher || null,
            needsModalExpand: subject.endsWith('...') || subject.endsWith('…'),
          });
        }
      }
    }

    return results;
  }, DAY_NAME_TO_NUM);

  // Нормализация времени и дедупликация
  const seenKeys = new Set();
  const normalized = [];

  for (const item of rawLessons) {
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

  // 1. Upsert актуальных пар (сохраняем id существующих записей -> ДЗ и посещаемость не теряются!)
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

  // 2. Удаляем только те kubsu-пары, которых больше нет в расписании на сайте
  //    (пары с source = 'manual', добавленные старостой вручную, не трогаем)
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

  // 3. Обновляем метку времени последней синхронизации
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
