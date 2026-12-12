import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Не заданы SUPABASE_URL или SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

function calcDurationMinutes(start, end) {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : 80;
}

function makeExternalKey(day, lessonNum, subject, lessonType) {
  const normSubj = subject.toLowerCase().replace(/\s+/g, ' ').trim();
  const normType = (lessonType || '').toLowerCase().trim();
  return `kubsu:${day}:${lessonNum}:${normType}:${normSubj}`;
}

function normalizeShortFio(raw) {
  if (!raw) return '';
  return raw
    .replace(/\s+/g, ' ')
    .replace(/([А-ЯЁA-Z])\.\s+([А-ЯЁA-Z])\./g, '$1.$2.')
    .trim()
    .toLowerCase();
}

function addFioKeys(map, surnamePart, first, middle, fullClean) {
  const s = surnamePart.trim().toLowerCase();
  if (!s || !first) return;
  const f = first[0].toLowerCase();

  if (middle) {
    const m = middle[0].toLowerCase();
    map.set(`${s} ${f}.${m}.`, fullClean);
    map.set(`${s} ${f}.${m}`, fullClean);
  }
  const keyShort = `${s} ${f}.`;
  if (!map.has(keyShort)) {
    map.set(keyShort, fullClean);
  }
}

function registerFullName(map, fullName) {
  if (!fullName || typeof fullName !== 'string') return;
  const clean = fullName.replace(/\s+/g, ' ').trim();
  const parts = clean.split(' ');
  if (parts.length < 2 || parts.length > 5) return;
  if (!parts.every((p) => /^[А-ЯЁA-Z][а-яёa-z-]+$/.test(p))) return;

  // Стандартный вариант: 1 слово фамилии + имя + (отчество)
  addFioKeys(map, parts[0], parts[1], parts[2], clean);

  // Составная фамилия из 2 слов: "Тайеб Шериф" + имя + (отчество)
  if (parts.length >= 3) {
    addFioKeys(map, `${parts[0]} ${parts[1]}`, parts[2], parts[3], clean);
  }

  // Составная фамилия из 3 слов (на всякий случай)
  if (parts.length >= 4) {
    addFioKeys(map, `${parts[0]} ${parts[1]} ${parts[2]}`, parts[3], parts[4], clean);
  }
}

function collectFullNamesFromText(map, text) {
  if (!text || typeof text !== 'string') return;
  // Захватываем и 3-словные, и 4-словные полные ФИО
  const re = /[А-ЯЁ][а-яё-]+(?:\s+[А-ЯЁ][а-яё-]+){2,3}/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    registerFullName(map, m[0]);
  }
}

function collectFullNamesFromJson(map, node, depth = 0) {
  if (!node || depth > 8) return;
  if (typeof node === 'string') {
    collectFullNamesFromText(map, node);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectFullNamesFromJson(map, item, depth + 1);
    return;
  }
  if (typeof node === 'object') {
    const ln = node.last_name || node.lastName || node.surname || node.family_name;
    const fn = node.first_name || node.firstName || node.given_name;
    const mn = node.middle_name || node.middleName || node.patronymic || node.second_name;
    if (typeof ln === 'string' && typeof fn === 'string') {
      const cleanLn = ln.replace(/\s+/g, ' ').trim();
      const cleanFn = fn.replace(/\s+/g, ' ').trim();
      const cleanMn = typeof mn === 'string' ? mn.replace(/\s+/g, ' ').trim() : '';
      const joined = [cleanLn, cleanFn, cleanMn].filter(Boolean).join(' ');
      registerFullName(map, joined);
      if (cleanLn && cleanFn) {
        addFioKeys(map, cleanLn, cleanFn, cleanMn || undefined, joined);
      }
    }
    for (const val of Object.values(node)) {
      collectFullNamesFromJson(map, val, depth + 1);
    }
  }
}

function resolveFullTeacher(map, rawTeacher) {
  if (!rawTeacher) return null;
  const pieces = rawTeacher
    .split(/[,;/]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const resolved = pieces.map((piece) => {
    const key = normalizeShortFio(piece);
    return map.get(key) || map.get(key.replace(/\.$/, '')) || piece;
  });

  return resolved.join(', ');
}

function isAbbreviatedTeacher(name) {
  if (!name) return false;
  return /[А-ЯЁA-Z]\./.test(name);
}

async function scrapeGroup(page, externalGroupId) {
  const url = `https://cube.nlabs.su/timetable/groups/${externalGroupId}/lessons?view=calendar`;
  console.log(`→ Загрузка ${url}`);

  const fullNameMap = new Map();

  const onResponse = async (res) => {
    try {
      const ct = res.headers()['content-type'] || '';
      if (!ct.includes('application/json')) return;
      const json = await res.json();
      collectFullNamesFromJson(fullNameMap, json);
    } catch {
      // ignore non-JSON or aborted responses
    }
  };

  page.on('response', onResponse);

  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
    await page.waitForFunction(
      () => {
        const text = document.body?.innerText || '';
        return (
          /Понедельник|Вторник|Среда|Четверг|Пятница|Суббота/i.test(text) &&
          /\d{2}:\d{2}/.test(text)
        );
      },
      { timeout: 30000 },
    );
    await page.waitForTimeout(1200);

    const rawLessons = await page.evaluate(() => {
      const DAY_RE = [
        { day: 1, re: /^(?:понедельник|пн)(?:$|[\s,.\d])/i },
        { day: 2, re: /^(?:вторник|вт)(?:$|[\s,.\d])/i },
        { day: 3, re: /^(?:среда|ср)(?:$|[\s,.\d])/i },
        { day: 4, re: /^(?:четверг|чт)(?:$|[\s,.\d])/i },
        { day: 5, re: /^(?:пятница|пт)(?:$|[\s,.\d])/i },
        { day: 6, re: /^(?:суббота|сб)(?:$|[\s,.\d])/i },
        { day: 7, re: /^(?:воскресенье|вс)(?:$|[\s,.\d])/i },
      ];

      // Поддержка обычных и составных фамилий (1–3 слова) + инициалы (1–2)
      const teacherLineRe =
        /^[А-ЯЁA-Z][а-яёa-z-]+(?:\s+[А-ЯЁA-Z][а-яёa-z-]+){0,2}\s+[А-ЯЁA-Z]\.(?:\s*[А-ЯЁA-Z]\.?)?$/;
      const teacherTrailingRe =
        /\s+([А-ЯЁA-Z][а-яёa-z-]+(?:\s+[А-ЯЁA-Z][а-яёa-z-]+){0,2}\s+[А-ЯЁA-Z]\.(?:\s*[А-ЯЁA-Z]\.?)?)$/;

      const allEls = Array.from(document.querySelectorAll('div, span, p, th, td, button'));

      // 1. Заголовки дней недели (колонки)
      const dayCols = [];
      for (const el of allEls) {
        const txt = (el.innerText || '').trim();
        if (!txt || txt.length > 35) continue;
        const firstLine = txt.split('\n')[0].trim();
        const match = DAY_RE.find((d) => d.re.test(firstLine));
        if (!match) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 14) continue;
        if (!dayCols.some((c) => c.day === match.day)) {
          dayCols.push({
            day: match.day,
            cx: rect.left + rect.width / 2,
          });
        }
      }

      // 2. Временные слоты (строки)
      const lessonRows = [];
      const timeRe = /(\d{2}:\d{2})[\s\-–—]+(\d{2}:\d{2})/;
      for (const el of allEls) {
        const txt = (el.innerText || '').trim();
        if (!txt || txt.length > 40) continue;
        const m = txt.match(timeRe);
        if (!m) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 30 || rect.height < 14) continue;
        if (!lessonRows.some((r) => r.start === m[1] && r.end === m[2])) {
          lessonRows.push({
            start: m[1],
            end: m[2],
            cy: rect.top + rect.height / 2,
          });
        }
      }
      lessonRows.sort((a, b) => a.start.localeCompare(b.start));
      lessonRows.forEach((r, idx) => {
        r.num = idx + 1;
      });

      // 3. Карточки пар
      const typeRe = /(?:^|\s)(ЛК|ПР|ЛР|ЭКЗ|ЗАЧ|КОНС)(?:\s|$)/;
      const candidates = [];
      for (const el of allEls) {
        const txt = (el.innerText || '').trim();
        if (!txt || txt.length < 6 || txt.length > 400) continue;
        if (!typeRe.test(txt)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 50 || rect.height < 24 || rect.height > 260) continue;
        candidates.push({ el, rect, txt });
      }

      const leafCards = candidates.filter(
        (c) => !candidates.some((other) => other.el !== c.el && c.el.contains(other.el)),
      );

      const items = [];
      for (const { el: card, rect, txt } of leafCards) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;

        let nearestCol = null;
        let minColDist = Infinity;
        for (const col of dayCols) {
          const d = Math.abs(col.cx - cx);
          if (d < minColDist) {
            minColDist = d;
            nearestCol = col;
          }
        }

        let nearestRow = null;
        let minRowDist = Infinity;
        for (const row of lessonRows) {
          const d = Math.abs(row.cy - cy);
          if (d < minRowDist) {
            minRowDist = d;
            nearestRow = row;
          }
        }

        if (!nearestCol || !nearestRow) continue;

        const lines = txt
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);

        let lessonType = null;
        const restLines = [];
        for (const line of lines) {
          const tm = line.match(typeRe);
          if (!lessonType && tm && line.length <= 12) {
            lessonType = tm[1];
          } else {
            restLines.push(line);
          }
        }
        if (!lessonType) {
          const tm = txt.match(typeRe);
          if (tm) lessonType = tm[1];
        }

        let teacher = null;
        const subjectParts = [];
        for (const line of restLines) {
          if (!teacher && teacherLineRe.test(line)) {
            teacher = line;
          } else {
            subjectParts.push(line);
          }
        }

        let subject = (subjectParts.join(' ') || restLines[0] || '').trim();
        const titleAttr =
          card.getAttribute('title') ||
          card.querySelector('[title]')?.getAttribute('title') ||
          '';

        if (titleAttr && titleAttr.trim().length > subject.length) {
          subject = titleAttr.trim();
        }

        // Если ФИО оказалось приклеено в конце строки дисциплины — аккуратно отделяем
        const trailingMatch = subject.match(teacherTrailingRe);
        if (trailingMatch) {
          if (!teacher) teacher = trailingMatch[1].trim();
          subject = subject.slice(0, trailingMatch.index).trim();
        }

        items.push({
          day_of_week: nearestCol.day,
          lesson_number: nearestRow.num,
          start_time: nearestRow.start,
          end_time: nearestRow.end,
          lesson_type: lessonType,
          subject,
          teacher: teacher || null,
          cx: Math.round(cx),
          cy: Math.round(cy),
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

    console.log(
      `  Сетка: дней=${rawLessons.debug.dayCols}, слотов=${rawLessons.debug.lessonRows}, карточек=${rawLessons.items.length}, полных ФИО из API=${fullNameMap.size}`,
    );

    // Если после загрузки остались сокращённые ФИО — кликаем по карточкам, чтобы открыть модалку
    const clickedTeachers = new Set();
    for (const item of rawLessons.items) {
      const currentResolved = resolveFullTeacher(fullNameMap, item.teacher);
      if (!isAbbreviatedTeacher(currentResolved)) continue;

      const tKey = normalizeShortFio(item.teacher);
      if (clickedTeachers.has(tKey)) continue;
      clickedTeachers.add(tKey);

      try {
        await page.mouse.click(item.cx, item.cy);
        await page.waitForTimeout(700);

        const bodyText = await page.evaluate(() => document.body?.innerText || '');
        collectFullNamesFromText(fullNameMap, bodyText);

        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
      } catch {
        // ignore click issues
      }
    }

    const seenKeys = new Set();
    const normalized = [];

    for (const item of rawLessons.items) {
      const fullTeacher = resolveFullTeacher(fullNameMap, item.teacher);
      const duration_minutes = calcDurationMinutes(item.start_time, item.end_time);
      const external_key = makeExternalKey(
        item.day_of_week,
        item.lesson_number,
        item.subject,
        item.lesson_type,
      );
      if (seenKeys.has(external_key)) continue;
      seenKeys.add(external_key);

      normalized.push({
        day_of_week: item.day_of_week,
        lesson_number: item.lesson_number,
        start_time: item.start_time,
        end_time: item.end_time,
        duration_minutes,
        subject: item.subject,
        lesson_type: item.lesson_type,
        teacher: fullTeacher,
        teacher_name: fullTeacher,
        source: 'kubsu',
        external_key,
      });
    }

    if (normalized.length > 0) {
      console.log(`  Пример пары: ${normalized[0].subject} — ${normalized[0].teacher_name}`);
    }

    return normalized;
  } finally {
    page.off('response', onResponse);
  }
}

function fingerprintRows(rows) {
  return [...rows]
    .sort((a, b) => (a.external_key || '').localeCompare(b.external_key || ''))
    .map((r) =>
      JSON.stringify([
        r.external_key || '',
        r.day_of_week,
        r.lesson_number ?? null,
        (r.start_time || '').slice(0, 5),
        (r.end_time || '').slice(0, 5),
        r.duration_minutes ?? null,
        r.subject || '',
        r.lesson_type || null,
        r.teacher_name || r.teacher || null,
        r.room || null,
      ]),
    )
    .join('\n');
}

async function main() {
  const { data: groups, error } = await supabase
    .from('groups')
    .select('id, name, external_group_id, schedule_mode')
    .not('external_group_id', 'is', null)
    .eq('schedule_mode', 'auto');

  if (error) {
    console.error('Ошибка загрузки групп:', error);
    process.exit(1);
  }

  if (!groups || groups.length === 0) {
    console.log('Нет групп с включённым автозаполнением (schedule_mode = auto). Пропуск.');
    return;
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: 'ru-RU',
  });
  const page = await context.newPage();

  try {
    for (const group of groups) {
      try {
        const scraped = await scrapeGroup(page, group.external_group_id);
        if (scraped.length === 0) {
          console.log(`⚠ ${group.name}: пары не найдены, база не изменена.`);
          continue;
        }

        const { data: existingRows, error: exErr } = await supabase
          .from('schedule_items')
          .select(
            'id, external_key, day_of_week, lesson_number, start_time, end_time, duration_minutes, subject, lesson_type, teacher, teacher_name, room',
          )
          .eq('group_id', group.id)
          .eq('source', 'kubsu');

        if (exErr) throw exErr;

        const existing = existingRows || [];
        const roomByKey = new Map();
        const roomBySlot = new Map();
        for (const row of existing) {
          if (row.room) {
            if (row.external_key) roomByKey.set(row.external_key, row.room);
            roomBySlot.set(`${row.day_of_week}:${row.lesson_number ?? ''}`, row.room);
          }
        }

        const nextRows = scraped.map((item) => {
          const preservedRoom =
            roomByKey.get(item.external_key) ||
            roomBySlot.get(`${item.day_of_week}:${item.lesson_number ?? ''}`) ||
            null;
          return {
            group_id: group.id,
            ...item,
            room: preservedRoom,
          };
        });

        if (fingerprintRows(existing) === fingerprintRows(nextRows)) {
          console.log(`✓ ${group.name}: без изменений (${nextRows.length} пар), запись пропущена.`);
          continue;
        }

        const { error: upsertErr } = await supabase
          .from('schedule_items')
          .upsert(nextRows, { onConflict: 'group_id,external_key' });

        if (upsertErr) throw upsertErr;

        const nextKeys = new Set(nextRows.map((r) => r.external_key));
        const obsoleteIds = existing
          .filter((r) => r.external_key && !nextKeys.has(r.external_key))
          .map((r) => r.id);

        if (obsoleteIds.length > 0) {
          await supabase.from('schedule_items').delete().in('id', obsoleteIds);
        }

        await supabase
          .from('groups')
          .update({ last_synced_at: new Date().toISOString() })
          .eq('id', group.id);

        console.log(
          `✓ ${group.name}: обновлено ${nextRows.length} пар (удалено устаревших: ${obsoleteIds.length}).`,
        );
      } catch (err) {
        console.error(`✗ Ошибка для ${group.name} (${group.external_group_id}):`, err);
      }
    }
  } finally {
    await browser.close();
  }
}

main();
