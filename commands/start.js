// start command. Delete this file to disable it.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, movieCache, movieCacheAt, showDetailCache, scanRunning, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  const alertHistory = ctx.alertHistory;
  const lastScanAt = ctx.lastScanAt;
  const lastScanError = ctx.lastScanError;
  bot.onText(/^\/start(?:@\w+)?$/i, async msg => {
  await bot.sendMessage(msg.chat.id,
    "🎬 Welcome to Siam Cineplex Alert Bot!\n\n" +
    "Star Cineplex seat availability alert system.\n\n" +
    "/movies - Live Now Showing movie list\n" +
    "/watch - Monitor all Now Showing movies\n" +
    "/watch Movie Name - Monitor one movie\n" +
    "/list - Monitoring list\n" +
    "/stop - Stop all monitoring\n" +
    "/stop Movie Name - Stop one movie\n" +
    "/status - Bot status\n" +
    "/dashboard - Monitoring dashboard\n" +
    "/settings - Custom alert settings\n" +
    "/price - Cheapest upcoming tickets\n" +
    "/testsite - Website connection test\n" +
    "/help - Help\n\n" +
    "Alert পাওয়া যাবে যখন monitored show-এর target seat unavailable থেকে Available হবে।");
});
}
