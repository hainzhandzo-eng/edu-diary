/**
 * Синхронизатор расписания КубГУ (cube.nlabs.su) -> Supabase
 * - Работает ТОЛЬКО для групп с schedule_mode = 'auto' (ручной режим не трогает)
 * - Открывает карточку пары для получения полного ФИО преподавателя и полного названия предмета
 * - Сохраняет вручную выставленные аудитории (room) и не затирает их
 * - Если изменений в расписании нет, ничего не перезаписывает в БД (без спама)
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

function normTime(t) {
  return (t || '').slice(0, 5);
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
    () =>
      /понедельник/i.test(document.body?.innerText || '') &&
      /\d{2}:\d{2}/.test(document.body?.innerText || ''),
    { timeout: 30000 }
  );
  await page.waitForTimeout(1500);

  // 1. Собираем базовую сетку и помечаем каждую карточку индексом data-kubsu-idx
  const baseItems = await page.evaluate(() => {
    const dayMatchers = [
      { day: 1, re: /^понедельник$/i },
      { day: 2, re: /^вторник$/i },
      { day: 3, re: /^среда$/i },
      { day: 4, re: /^четверг$/i },
      { day: 5, re: /^пятница$/i },
      { day: 6, re: /^суббота$/i },
      { day: 7, re: /^воскресенье$/i },
    ];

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
          bottom: r.bottom,
          cx: (r.left + r.right) / 2,
        });
      }
    }

    if (dayCols.length === 0) return [];

    const minDayX = Math.min(...dayCols.map((c) => c.left)) - 10;
    const headerBottom = Math.max(...dayCols.map((c) => c.bottom));

    const timeHits = [];
    for (const t of textNodes) {
      const m = t.val.match(/^(\d{1,2}:\d{2})$/);
      if (!m || !t.node.parentElement) continue;
      const r = t.node.parentElement.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.left < minDayX && r.top >= headerBottom - 10) {
        timeHits.push({
          time: m[1].padStart(5, '0'),
          cy: (r.top + r.bottom) / 2,
        });
      }
    }

    timeHits.sort((a, b) => a.cy - b.cy);
    const lessonRows = [];
    for (let i = 0; i < timeHits.length; i += 2) {
      const t1 = timeHits[i];
      const t2 = timeHits[i + 1];
      if (!t1) break;
      lessonRows.push({
        num: lessonRows.length + 1,
        start: t1.time,
        end: t2 ? t2.time : t1.time,
        cy: t2 ? (t1.cy + t2.cy) / 2 : t1.cy,
      });
    }

    if (lessonRows.length === 0) return [];

    const allEls = Array.from(document.querySelectorAll('*'));
    const cardEls = allEls.filter((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 50 || r.height < 24 || r.width > 450 || r.height > 260) return false;
      if (r.left < minDayX || r.top < headerBottom - 5) return false;
      const txt = (el.innerText || '').trim();
      if (!txt || /^(нет занятий|ксрс)$/i.test(txt)) return false;
      return txt.length > 4 && /(?:^|\s)(ЛК|ПР|ЛР|ЭКЗ|ЗАЧ|КОНС)(?:\s|$)/.test(txt);
    });

    const leafCards = cardEls.filter(
      (el) => !cardEls.some((other) => other !== el && el.contains(other))
    );

    const items = [];
    leafCards.forEach((card, idx) => {
      card.setAttribute('data-kubsu-idx', String(idx));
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
      if (restLines.length === 0) return;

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

      items.push({
        idx,
        day_of_week: nearestCol.day,
        lesson_number: nearestRow.num,
        start_time: nearestRow.start,
        end_time: nearestRow.end,
        lesson_type: lessonType,
        subject: (subjectParts.join(' ') || restLines[0]).trim(),
        teacher: teacher || null,
      });
    });

    return items;
  });

  // 2. Кликаем по каждой карточке, чтобы достать ПОЛНОЕ ФИО преподавателя и ПОЛНОЕ название предмета
  for (const item of baseItems) {
    try {
      const loc = page.locator(`[data-kubsu-idx="${item.idx}"]`).first();
      await loc.click({ timeout: 2500 });
      await page.waitForTimeout(250);

      const modalData = await page.evaluate(() => {
        const dialog =
          document.querySelector('[role="dialog"]') ||
          document.querySelector('.modal') ||
          Array.from(document.querySelectorAll('div')).find((el) => {
            const st = window.getComputedStyle(el);
            const txt = el.innerText || '';
            return (
              (st.position === 'fixed' || st.position === 'absolute') &&
              Number(st.zIndex || 0) >= 10 &&
              /преподавател/i.test(txt)
            );
          });

        if (!dialog) return null;

        const heading = dialog.querySelector('h1, h2, h3, h4');
        const fullSubject = heading ? heading.innerText.replace(/\s+/g, ' ').trim() : null;

        const lines = (dialog.innerText || '')
          .split('\n')
          .map((l) => l.replace(/\s+/g, ' ').trim())
          .filter(Boolean);

        let fullTeacher = null;
        const tIdx = lines.findIndex((l) => /^преподавател/i.test(l));
        if (tIdx !== -1) {
          // Собираем строки с ФИО до следующего поля (Тип / Номер / Неделя / Занятия / Закрыть)
          const teachers = [];
          for (let j = tIdx + 1; j < lines.length; j++) {
            const line = lines[j];
            if (/^(тип|номер|неделя|занятия|аудитор|групп|закрыть)/i.test(line)) break;
            if (line.length > 3) teachers.push(line);
          }
          if (teachers.length > 0) fullTeacher = teachers.join(', ');
        }

        return { fullSubject, fullTeacher };
      });

      if (modalData?.fullSubject && modalData.fullSubject.length >= 3) {
        item.subject = modalData.fullSubject;
      }
      if (modalData?.fullTeacher && modalData.fullTeacher.length >= 5) {
        item.teacher = modalData.fullTeacher;
      }

      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
    } catch {
      // Если модалка не открылась — оставляем данные с карточки
      await page.keyboard.press('Escape').catch(() => {});
    }
  }

  const seenKeys = new Set();
  const normalized = [];

  for (const item of baseItems) {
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
      source: 'kubsu',
      external_key,
    });
  }

  return normalized;
}

async function syncGroupToSupabase(group, scrapedLessons) {
  const { data: existingRows, error: fetchErr } = await supabase
    .from('schedule_items')
    .select(
      'id, external_key, day_of_week, lesson_number, subject, lesson_type, teacher_name, start_time, end_time, duration_minutes, room, source'
    )
    .eq('group_id', group.id);

  if (fetchErr) throw fetchErr;

  const allExisting = existingRows || [];
  const kubsuExisting = allExisting.filter((r) => r.source === 'kubsu');
  const existingByKey = new Map(kubsuExisting.map((r) => [r.external_key, r]));

  // Запоминаем выставленные вручную аудитории по слоту (день + номер пары) и по ключу
  const roomBySlot = new Map();
  for (const r of allExisting) {
    if (r.room && r.room.trim()) {
      const slotKey = `${r.day_of_week}:${r.lesson_number ?? normTime(r.start_time)}`;
      if (!roomBySlot.has(slotKey)) roomBySlot.set(slotKey, r.room.trim());
    }
  }

  const incomingKeys = new Set(scrapedLessons.map((l) => l.external_key));
  const toUpsert = [];

  for (const l of scrapedLessons) {
    const prev = existingByKey.get(l.external_key);
    const slotKey = `${l.day_of_week}:${l.lesson_number}`;
    const preservedRoom = prev?.room || roomBySlot.get(slotKey) || null;

    const changed =
      !prev ||
      prev.day_of_week !== l.day_of_week ||
      prev.lesson_number !== l.lesson_number ||
      prev.subject !== l.subject ||
      (prev.lesson_type || null) !== (l.lesson_type || null) ||
      (prev.teacher_name || null) !== (l.teacher_name || null) ||
      normTime(prev.start_time) !== normTime(l.start_time) ||
      normTime(prev.end_time) !== normTime(l.end_time) ||
      (prev.room || null) !== preservedRoom;

    if (changed) {
      toUpsert.push({
        group_id: group.id,
        ...l,
        room: preservedRoom,
      });
    }
  }

  const staleIds = kubsuExisting
    .filter((r) => r.external_key && !incomingKeys.has(r.external_key))
    .map((r) => r.id);

  // Если новых/изменённых/удалённых пар нет — вообще не трогаем базу (никакого спама)
  if (toUpsert.length === 0 && staleIds.length === 0) {
    console.log(
      `✓ ${group.name} (ID ${group.external_group_id}): изменений нет (${scrapedLessons.length} пар), запись в БД пропущена.`
    );
    return;
  }

  if (toUpsert.length > 0) {
    const { error: upsertErr } = await supabase
      .from('schedule_items')
      .upsert(toUpsert, { onConflict: 'group_id,external_key' });
    if (upsertErr) throw upsertErr;
  }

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
    `✓ ${group.name} (ID ${group.external_group_id}): обновлено/добавлено: ${toUpsert.length}, удалено: ${staleIds.length}`
  );
}

async function main() {
  const { data: groups, error } = await supabase
    .from('groups')
    .select('id, name, external_group_id, schedule_mode')
    .not('external_group_id', 'is', null)
    .order('name', { ascending: true });

  if (error) throw error;
  if (!groups || groups.length === 0) {
    console.log('Нет групп с заданным external_group_id.');
    return;
  }

  const autoGroups = groups.filter((g) => g.schedule_mode === 'auto');
  const manualGroups = groups.filter((g) => g.schedule_mode !== 'auto');

  for (const mg of manualGroups) {
    console.log(`⏭ ${mg.name}: ручной режим — пропущено.`);
  }

  if (autoGroups.length === 0) {
    console.log('Нет групп в режиме автозаполнения (auto).');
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
  for (const group of autoGroups) {
    try {
      const lessons = await scrapeGroupSchedule(page, group.external_group_id);
      await syncGroupToSupabase(group, lessons);
    } catch (err) {
      failed += 1;
      console.error(`✗ Ошибка для ${group.name} (${group.external_group_id}):`, err);
    }
  }

  await browser.close();

  if (failed > 0) process.exit(1);
  console.log('Синхронизация завершена.');
}

main().catch((err) => {
  console.error('Критическая ошибка синхронизации:', err);
  process.exit(1);
});
