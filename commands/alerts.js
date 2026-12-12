// alerts command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/alerts(?:@\w+)?\s+(seat|sale|show)\s+(on|off)$/i, async (msg, match) => {
  const id = String(msg.chat.id);
  if (!watches[id]) watches[id] = { all: false, movies: [], seats: DEFAULTS.seats.slice() };
  if (!watches[id].alerts) watches[id].alerts = {};
  watches[id].alerts[match[1].toLowerCase()] = match[2].toLowerCase() === "on";
  await saveJson(WATCHES_FILE, watches);
  await bot.sendMessage(msg.chat.id, "✅ " + match[1] + " alerts " + match[2].toUpperCase() + ".");
})
}
