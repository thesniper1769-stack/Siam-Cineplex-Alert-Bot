// history command. Delete this file to disable it.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, movieCache, movieCacheAt, showDetailCache, scanRunning, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  const alertHistory = ctx.alertHistory;
  const lastScanAt = ctx.lastScanAt;
  const lastScanError = ctx.lastScanError;
  bot.onText(/^\/history(?:@\w+)?(?:\s+(\d+))?$/i, async (msg, match) => {
  const limit = Math.min(20, Math.max(1, Number(match?.[1] || 10)));
  const entries = alertHistory.filter(item => String(item.chatId) === String(msg.chat.id)).slice(0, limit);
  if (!entries.length) {
    return bot.sendMessage(msg.chat.id, "📜 এখনো কোনো Alert History নেই।");
  }
  const lines = entries.map((item, index) => {
    const date = new Date(item.timestamp).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" });
    return (index + 1) + ". " + item.type + "\n🎬 " + item.movie +
      "\n📍 " + item.branch + " | " + item.date + " " + item.time +
      "\n🎥 " + item.format +
      (item.seats?.length ? "\n💺 " + item.seats.join(", ") : "") +
      "\n💰 " + formatPrice(item.price) + "\n🕒 " + date;
  });
  await bot.sendMessage(msg.chat.id, "📜 RECENT ALERT HISTORY (latest " + entries.length + ")\n\n" +
    lines.join("\n\n"), { disable_web_page_preview: true });
});
}
