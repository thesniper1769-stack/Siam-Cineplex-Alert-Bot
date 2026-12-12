// help command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/help(?:@\w+)?$/i, async msg => {
  await bot.sendMessage(msg.chat.id,
    "📌 Commands\n\n" +
    "/movies - Now Showing movie list\n" +
    "/watch - সব Now Showing movie monitor\n" +
    "/watch Movie Name - নির্দিষ্ট movie monitor\n" +
    "/list - Monitoring list\n" +
    "/stop - সব monitoring বন্ধ\n" +
    "/stop Movie Name - একটি movie বন্ধ\n" +
    "/status - Bot status\n" +
    "/dashboard - Dashboard\n" +
    "/settings - Alert settings\n" +
    "/price - Cheapest upcoming tickets\n" +
    "/testsite - Website connection test\n\n" +
    "⚙️ Default: Bashundhara City, Shimanto Shambhar, Centrepoint Uttara; 2D/3D; seats " +
    DEFAULTS.seats.join(", ") + "; lowest price first.");
})
}
