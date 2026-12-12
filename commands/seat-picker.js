// Seat picker callback handler. Remove this file to disable interactive seat selection.
export default function registerCommand(ctx) {
  const { bot, watches, DEFAULTS, WATCHES_FILE, saveJson, seatPickerKeyboard } = ctx;

  bot.on("callback_query", async query => {
    const parts = String(query.data || "").split(":");
    const chatId = String(query.message?.chat?.id || "");
    if (!chatId || parts[1] !== chatId) {
      return bot.answerCallbackQuery(query.id);
    }

    if (parts[0] === "seat") {
      const seat = parts[2];
      if (!DEFAULTS.seats.includes(seat)) {
        return bot.answerCallbackQuery(query.id, { text: "Invalid seat" });
      }
      const config = watches[chatId] || {
        all: false,
        movies: [],
        seats: DEFAULTS.seats.slice()
      };
      const selected = Array.isArray(config.seats) ? config.seats : DEFAULTS.seats.slice();
      config.seats = selected.includes(seat)
        ? selected.filter(item => item !== seat)
        : [...selected, seat];
      watches[chatId] = config;
      await saveJson(WATCHES_FILE, watches);
      await bot.editMessageReplyMarkup(seatPickerKeyboard(chatId, config.seats), {
        chat_id: chatId,
        message_id: query.message.message_id
      });
      return bot.answerCallbackQuery(query.id, {
        text: (config.seats.includes(seat) ? "Selected " : "Removed ") + seat
      });
    }

    if (parts[0] === "seatdone") {
      const selected = watches[chatId]?.seats || DEFAULTS.seats;
      return bot.answerCallbackQuery(query.id, {
        text: "Saved " + selected.length + " selected seats"
      });
    }

    return bot.answerCallbackQuery(query.id);
  });
}
