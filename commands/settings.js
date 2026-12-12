// settings command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/settings(?:@\w+)?$/i, async msg => {
  const id = String(msg.chat.id);
  if (!watches[id]) watches[id] = { all: false, movies: [], seats: DEFAULTS.seats.slice() };
  const cfg = watches[id];
  await bot.sendMessage(msg.chat.id,
    "⚙️ ALERT SETTINGS\n\n" +
    "Branches: " + (cfg.branches || DEFAULTS.branches).join(", ") + "\n" +
    "Formats: " + (cfg.formats || DEFAULTS.formats).join(", ") + "\n" +
    "Seat alerts: " + (chatAlertEnabled(cfg, "seat") ? "ON" : "OFF") + "\n" +
    "Sale alerts: " + (chatAlertEnabled(cfg, "sale") ? "ON" : "OFF") + "\n" +
    "New showtime alerts: " + (chatAlertEnabled(cfg, "show") ? "ON" : "OFF") + "\n\n" +
    "Commands:\n/alerts seat on|off\n/alerts sale on|off\n/alerts show on|off\n" +
    "/branch all OR /branch Bashundhara,Shimanto,Centrepoint\n" +
    "/format all OR /format 2D,3D\n" +
    "/price — cheapest upcoming shows");
})
}
