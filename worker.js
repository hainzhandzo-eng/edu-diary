const SUPABASE_URL = 'https://vgkfvxvdcovlamqtdvzv.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZna2Z2eHZkY292bGFtcXRkdnp2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NDE5OTYsImV4cCI6MjExMjMxNzk5Nn0.Dm3EP34-9SP8SifSoYpd_AYltKY2Ljl-9lSdqvLphaU';
const TZ_OFFSET_HOURS = 3; // часовой пояс (МСК = 3)

const DAYS = {
  1: 'Понедельник',
  2: 'Вторник',
  3: 'Среда',
  4: 'Четверг',
  5: 'Пятница',
  6: 'Суббота',
  7: 'Воскресенье',
};

const MAIN_MENU = {
  keyboard: [
    [{ text: '📱 Открыть дневник', web_app: { url: 'https://edu-diary.hainzhandzo.workers.dev' } }],
    [{ text: '📅 Пары сегодня' }, { text: '🗓 Пары завтра' }],
    [{ text: '📆 Вся неделя' }, { text: '📚 Ближайшие ДЗ' }],
    [{ text: '🔄 Сменить группу' }],
  ],
  resize_keyboard: true,
};

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escAttr(s) {
  return esc(s).replace(/"/g, '&quot;');
}

function formatSize(bytes) {
  const n = Number(bytes);
  if (!n || Number.isNaN(n)) return '';
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} КБ`;
  return `${(n / (1024 * 1024)).toFixed(1)} МБ`;
}

function formatAttachments(attachments) {
  if (!Array.isArray(attachments) || attachments.length === 0) return '';
  const lines = attachments
    .filter((a) => a && (a.download_url || a.url))
    .map((a) => {
      const href = escAttr(a.download_url || a.url);
      const name = esc(a.name || 'Скачать файл');
      const size = a.size ? ` (${formatSize(a.size)})` : '';
      return `📎 <a href="${href}">${name}</a>${size}`;
    });
  return lines.length > 0 ? '\n' + lines.join('\n') : '';
}

function htmlToPlain(html) {
  return String(html || '')
    .replace(/<(br|\/p|\/li)[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getLocalDow(addDays = 0) {
  const now = new Date(Date.now() + TZ_OFFSET_HOURS * 3600 * 1000 + addDays * 86400 * 1000);
  const d = now.getUTCDay();
  return d === 0 ? 7 : d;
}

async function rpc(fn, body = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function tg(token, method, payload) {
  await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

async function askGroup(token, chatId) {
  const groups = await rpc('tg_bot_list_groups');
  const inline_keyboard = (Array.isArray(groups) ? groups : []).map((g) => [
    { text: g.name, callback_data: `grp:${g.id}` },
  ]);
  await tg(token, 'sendMessage', {
    chat_id: chatId,
    text: '👋 Выберите вашу учебную группу — я сохраню её и буду присылать расписание и новые ДЗ:',
    reply_markup: { inline_keyboard },
  });
}

async function sendSchedule(token, chatId, day, title) {
  const data = await rpc('tg_bot_get_schedule', { p_chat_id: String(chatId), p_day: day });
  if (!data?.subscribed) return askGroup(token, chatId);

  const items = data.items || [];
  if (items.length === 0) {
    await tg(token, 'sendMessage', {
      chat_id: chatId,
      text: `<b>${title} (${esc(data.group_name)})</b>\n\nПар нет 🎉`,
      parse_mode: 'HTML',
      reply_markup: MAIN_MENU,
    });
    return;
  }

  let text = `<b>${title} (${esc(data.group_name)})</b>\n`;
  let lastDay = null;
  for (const it of items) {
    if (day === null && it.day_of_week !== lastDay) {
      text += `\n📆 <b>${DAYS[it.day_of_week] || it.day_of_week}</b>\n`;
      lastDay = it.day_of_week;
    }
    const room = it.room ? ` (${esc(it.room)})` : '';
    text += `• <b>${it.start_time}–${it.end_time}</b> — ${esc(it.subject)}${room}\n`;
  }

  await tg(token, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    reply_markup: MAIN_MENU,
  });
}

async function sendHomework(token, chatId) {
  const data = await rpc('tg_bot_get_homework', { p_chat_id: String(chatId) });
  if (!data?.subscribed) return askGroup(token, chatId);

  const items = data.items || [];
  if (items.length === 0) {
    await tg(token, 'sendMessage', {
      chat_id: chatId,
      text: `<b>📚 Ближайшие ДЗ (${esc(data.group_name)})</b>\n\nАктуальных заданий нет.`,
      parse_mode: 'HTML',
      reply_markup: MAIN_MENU,
    });
    return;
  }

  let text = `<b>📚 Ближайшие ДЗ (${esc(data.group_name)})</b>\n`;
  for (const hw of items.slice(0, 10)) {
    const body = esc(htmlToPlain(hw.content_html));
    const files = formatAttachments(hw.attachments);
    const block = `\n📌 <b>${esc(hw.subject)}</b> (к ${esc(hw.due_date)})${body ? `\n${body}` : ''}${files}\n`;
    if (text.length + block.length > 3950) break;
    text += block;
  }

  await tg(token, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: MAIN_MENU,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/tg-webhook' && request.method === 'POST') {
      try {
        const token = env.TG_BOT_TOKEN;
        const update = await request.json();

        if (update.callback_query) {
          const cb = update.callback_query;
          const chatId = cb.message?.chat?.id;
          if (chatId && cb.data?.startsWith('grp:')) {
            const groupId = cb.data.slice(4);
            const res = await rpc('tg_bot_set_group', {
              p_chat_id: String(chatId),
              p_group_id: groupId,
            });
            await tg(token, 'answerCallbackQuery', { callback_query_id: cb.id });
            await tg(token, 'sendMessage', {
              chat_id: chatId,
              text: `✅ Сохранена группа: <b>${esc(res?.group_name || '')}</b>.\nТеперь вы будете получать уведомления о новых ДЗ и парах. Пользуйтесь кнопками ниже:`,
              parse_mode: 'HTML',
              reply_markup: MAIN_MENU,
            });
          }
          return new Response('OK');
        }

        if (update.message?.text) {
          const chatId = update.message.chat.id;
          const txt = update.message.text.trim();
          const cmd = txt.split(/\s+/)[0].split('@')[0].toLowerCase();

          if (cmd === '/start' || cmd === '/group' || txt === '🔄 Сменить группу') {
            await askGroup(token, chatId);
          } else if (cmd === '/today' || txt === '📅 Пары сегодня') {
            const dow = getLocalDow(0);
            await sendSchedule(token, chatId, dow, `📅 Сегодня (${DAYS[dow]})`);
          } else if (cmd === '/tomorrow' || txt === '🗓 Пары завтра') {
            const dow = getLocalDow(1);
            await sendSchedule(token, chatId, dow, `🗓 Завтра (${DAYS[dow]})`);
          } else if (cmd === '/week' || txt === '📆 Вся неделя') {
            await sendSchedule(token, chatId, null, '📆 Расписание на неделю');
          } else if (cmd === '/hw' || txt === '📚 Ближайшие ДЗ') {
            await sendHomework(token, chatId);
          }
        }
      } catch (e) {
        console.error('TG webhook error:', e);
      }
      return new Response('OK');
    }

    return env.ASSETS.fetch(request);
  },
};
