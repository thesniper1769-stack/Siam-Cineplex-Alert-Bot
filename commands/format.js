// format command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/format(?:@\w+)?\s+(.+)$/i, async (msg, match) => {
  const id = String(msg.chat.id);
  if (!watches[id]) watches[id] = { all: false, movies: [], seats: DEFAULTS.seats.slice() };
  const selected = match[1].trim().toUpperCase() === "ALL" ? DEFAULTS.formats.slice() : match[1].split(",").map(x => x.trim().toUpperCase()).filter(x => DEFAULTS.formats.includes(x));
  if (!selected.length) return bot.sendMessage(msg.chat.id, "❌ Use: /format all OR /format 2D,3D");
  watches[id].formats = [...new Set(selected)];
  await saveJson(WATCHES_FILE, watches);
  await bot.sendMessage(msg.chat.id, "✅ Format filter: " + watches[id].formats.join(", "));
})
}
