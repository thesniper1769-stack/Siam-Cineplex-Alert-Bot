// status command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/status(?:@\w+)?$/i, async msg => {
  const config = watches[String(msg.chat.id)];
  const count = config?.all ? "All listed movies" : (config?.movies || []).length;
  const selectedMovies = config?.all ? "All listed movies" :
    ((config?.movies || []).length ? config.movies.join(", ") : "None");
  await bot.sendMessage(msg.chat.id,
    "🤖 Bot Status: Online\n\n" +
    "🎬 Monitoring: " + count + "\n" +
    "🎞️ Selected movies: " + selectedMovies + "\n" +
    "📍 Branch filter: " + (config?.branches || DEFAULTS.branches).join(", ") + "\n" +
    "🎥 Format filter: " + (config?.formats || DEFAULTS.formats).join(", ") + "\n" +
    "🔔 Seat/Sale/Show alerts: " + ["seat","sale","show"].map(k => k + "=" + (chatAlertEnabled(config, k) ? "ON" : "OFF")).join(" | ") + "\n" +
    "📍 Branches: 3\n🎥 Formats: 2\n💺 Target seats: 12\n" +
    "⏱️ Scan gap: " + (POLL_INTERVAL_MS / 1000) + " seconds (after each scan)\n" +
    "🕒 Last scan: " + (lastScanAt || "Not completed yet") + "\n" +
    (lastScanError ? "⚠️ Last error: " + lastScanError : "✅ API scan status: OK"));
})
}
