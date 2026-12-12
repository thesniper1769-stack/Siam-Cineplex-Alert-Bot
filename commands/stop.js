// stop command. Delete this file to disable it.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, movieCache, movieCacheAt, showDetailCache, scanRunning, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  const alertHistory = ctx.alertHistory;
  const lastScanAt = ctx.lastScanAt;
  const lastScanError = ctx.lastScanError;
  bot.onText(/^\/stop(?:@\w+)?(?:\s+(.+))?$/i, async (msg, match) => {
  const chatId = String(msg.chat.id);
  const requested = (match?.[1] || "").trim();
  const config = watches[chatId];
  if (!config || (!config.all && !(config.movies || []).length)) {
    return bot.sendMessage(msg.chat.id, "কোনো movie monitoring list-এ নেই।");
  }

  if (!requested || normalize(requested) === "all") {
    delete watches[chatId];
    await saveJson(WATCHES_FILE, watches);
    return bot.sendMessage(msg.chat.id, "🛑 সব movie monitoring বন্ধ করা হয়েছে।");
  }

  if (config.all) {
    config.all = false;
    config.movies = [];
  }
  const index = (config.movies || []).findIndex(item => normalize(item) === normalize(requested));
  if (index < 0) return bot.sendMessage(msg.chat.id, "এই movie তোমার monitoring list-এ পাওয়া যায়নি।");
  const removed = config.movies.splice(index, 1)[0];
  if (!config.movies.length && !config.all) delete watches[chatId];
  await saveJson(WATCHES_FILE, watches);
  await bot.sendMessage(msg.chat.id, "🛑 Stopped: " + removed);
});
}
