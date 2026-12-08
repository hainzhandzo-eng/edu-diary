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
