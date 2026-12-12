// list command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/list(?:@\w+)?$/i, async msg => {
  const config = watches[String(msg.chat.id)];
  if (!config || (!config.all && !(config.movies || []).length)) {
    return bot.sendMessage(msg.chat.id, "তোমার monitoring list এখন খালি। /watch পাঠিয়ে শুরু করো।");
  }
  if (config.all) {
    return bot.sendMessage(msg.chat.id, "🎬 Monitoring: সব listed movies\n📍 " + (config.branches || DEFAULTS.branches).join(", ") +
      "\n🎥 " + (config.formats || DEFAULTS.formats).join(", ") + "\n💺 " + (config.seats || DEFAULTS.seats).join(", "));
  }
  await bot.sendMessage(msg.chat.id, "🎬 Your Monitoring List:\n\n" +
    config.movies.map((movie, index) => (index + 1) + ". " + movie).join("\n"));
})
}
