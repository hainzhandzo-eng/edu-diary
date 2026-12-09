/**
 * Автоматический синхронизатор расписания КубГУ (cube.nlabs.su) -> Supabase
 * Динамически считывает колонки дней недели и реальную сетку звонков (1–9 пары) со страницы.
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

function calcDurationMinutes(start, end) {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return 80;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : 80;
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
  await page.waitForFunction(
    () => /понедельник/i.test(document.body?.innerText || '') && /\d{2}:\d{2}/.test(document.body?.innerText || ''),
    { timeout: 30000 }
  );
  await page.waitForTimeout(1500);

  const rawLessons = await page.evaluate(() => {
    const dayMatchers = [
      { day: 1, re: /^понедельник$/i },
      { day: 2, re: /^вторник$/i },
      { day: 3, re: /^среда$/i },
      { day: 4, re: /^четверг$/i },
      { day: 5, re: /^пятница$/i },
      { day: 6, re: /^суббота$/i },
      { day: 7, re: /^воскресенье$/i },
    ];

    // 1. Через TreeWalker находим точные текстовые узлы дней недели
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      const val = (node.nodeValue || '').trim();
      if (val) textNodes.push({ node, val });
    }

    const dayCols = [];
    for (const dm of dayMatchers) {
      const hit = textNodes.find((t) => dm.re.test(t.val));
      if (!hit || !hit.node.parentElement) continue;
      const headerEl =
        hit.node.parentElement.closest('[role="columnheader"], .ag-header-cell, th') ||
        hit.node.parentElement;
      const r = headerEl.getBoundingClientRect();
      if (r.width > 30) {
        dayCols.push({
          day: dm.day,
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          cx: (r.left + r.right) / 2,
        });
      }
    }

    if (dayCols.length === 0) {
      return { debug: { reason: 'no_day_cols' }, items: [] };
    }

    const minDayX = Math.min(...dayCols.map((c) => c.left)) - 10;
    const headerBottom = Math.max(...dayCols.map((c) => c.bottom));

    // 2. Динамически собираем все метки времени (HH:MM) слева от колонки Понедельника
    const timeHits = [];
    for (const t of textNodes) {
      const m = t.val.match(/^(\d{1,2}:\d{2})$/);
      if (!m || !t.node.parentElement) continue;
      const r = t.node.parentElement.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.left < minDayX && r.top >= headerBottom - 10) {
        timeHits.push({
          time: m[1].padStart(5, '0'),
          top: r.top,
          bottom: r.bottom,
          cy: (r.top + r.bottom) / 2,
        });
      }
    }

    // Группируем пары времени (начало + конец) по строкам
    timeHits.sort((a, b) => a.cy - b.cy);
    const lessonRows = [];
    for (let i = 0; i < timeHits.length; i += 2) {
      const t1 = timeHits[i];
      const t2 = timeHits[i + 1];
      if (!t1) break;
      const start = t1.time;
      const end = t2 ? t2.time : start;
      const cy = t2 ? (t1.cy + t2.cy) / 2 : t1.cy;
      lessonRows.push({
        num: lessonRows.length + 1,
        start,
        end,
        cy,
      });
    }

    if (lessonRows.length === 0) {
      return {
        debug: { reason: 'no_time_rows', dayCols: dayCols.length, timeHitsCount: timeHits.length },
        items: [],
      };
    }

    // 3. Находим все карточки занятий внутри сетки (правее minDayX и ниже headerBottom)
    const allEls = Array.from(document.querySelectorAll('*'));
    const cardEls = allEls.filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 50 || r.height < 24 || r.width > 450 || r.height > 260) return false;
      if (r.left < minDayX || r.top < headerBottom - 5) return false;
      const txt = (el.innerText || '').trim();
      if (!txt || /^(нет занятий|ксрс)$/i.test(txt)) return false;
     return txt.length > 4 && /(?:^|\s)(ЛК|ПР|ЛР|ЭКЗ|ЗАЧ|КОНС)(?:\s|$)/.test(txt);
    });

    // Берём только внутренние (не вложенные друг в друга) карточки
    const leafCards = cardEls.filter(
      (el) => !cardEls.some((other) => other !== el && el.contains(other))
    );

    const items = [];
    for (const card of leafCards) {
      const r = card.getBoundingClientRect();
      const cx = (r.left + r.right) / 2;
      const cy = (r.top + r.bottom) / 2;

      const nearestCol = dayCols.reduce((best, col) =>
        Math.abs(col.cx - cx) < Math.abs(best.cx - cx) ? col : best
      );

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
      debug: {
        dayCols: dayCols.length,
        lessonRows: lessonRows.length,
        leafCards: leafCards.length,
      },
      items,
    };
  });

  if (rawLessons.items.length === 0) {
    console.log('Диагностика:', JSON.stringify(rawLessons.debug));
  }

  const seenKeys = new Set();
  const normalized = [];

  for (const item of rawLessons.items) {
    const duration_minutes = calcDurationMinutes(item.start_time, item.end_time);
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
      teacher_name: item.teacher,
      start_time: item.start_time,
      end_time: item.end_time,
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
    viewport: { width: 1600, height: 2200 },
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
