// branch command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/branch(?:@\w+)?\s+(.+)$/i, async (msg, match) => {
  const id = String(msg.chat.id);
  if (!watches[id]) watches[id] = { all: false, movies: [], seats: DEFAULTS.seats.slice() };
  const raw = match[1].trim();
  const aliases = { bashundhara: "Bashundhara City", shimanto: "Shimanto Shambhar", centrepoint: "Centrepoint Uttara" };
  const selected = raw.toLowerCase() === "all" ? DEFAULTS.branches.slice() : raw.split(",").map(x => aliases[x.trim().toLowerCase()]).filter(Boolean);
  if (!selected.length) return bot.sendMessage(msg.chat.id, "❌ Use: /branch all OR /branch Bashundhara,Shimanto,Centrepoint");
  watches[id].branches = selected;
  await saveJson(WATCHES_FILE, watches);
  await bot.sendMessage(msg.chat.id, "✅ Branch filter: " + selected.join(", "));
})
}
