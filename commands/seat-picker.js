// Inline seat selection callback handler. Delete to disable seat selection.
export default function registerCommand(ctx) {
  const { bot, watches, DEFAULTS, WATCHES_FILE, saveJson, seatPickerKeyboard } = ctx;
  bot.on("callback_query", async query => {
  const parts = String(query.data || "").split(":");
  const chatId = String(query.message?.chat?.id || "");
  if (!chatId || parts[1] !== chatId) return bot.answerCallbackQuery(query.id);
  const config = watches[chatId];
  if (!config) return bot.answerCallbackQuery(query.id, { text: "আগে /watch দিয়ে movie select করো।", show_alert: true });
  if (parts[0] === "seatdone") {
    await saveJson(WATCHES_FILE, watches);
    await bot.answerCallbackQuery(query.id, { text: "Seat selection saved!" });
    return bot.editMessageText("✅ Seat selection saved.\n💺 Monitoring seats: " + (config.seats || DEFAULTS.seats).join(", "), {
      chat_id: chatId, message_id: query.message.message_id
    });
  }
  const seat = parts[2];
  if (parts[0] !== "seat" || !DEFAULTS.seats.includes(seat)) return bot.answerCallbackQuery(query.id);
  if (!Array.isArray(config.seats)) config.seats = DEFAULTS.seats.slice();
  config.seats = config.seats.includes(seat) ? config.seats.filter(x => x !== seat) : [...config.seats, seat];
  config.seats.sort((a,b) => DEFAULTS.seats.indexOf(a) - DEFAULTS.seats.indexOf(b));
  await saveJson(WATCHES_FILE, watches);
  await bot.answerCallbackQuery(query.id, { text: seat + (config.seats.includes(seat) ? " selected" : " unselected") });
  await bot.editMessageReplyMarkup(seatPickerKeyboard(chatId, config.seats), { chat_id: chatId, message_id: query.message.message_id });
});
}
