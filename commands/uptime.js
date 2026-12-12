// uptime command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/uptime(?:@\w+)?$/i, async msg => {
  const totalSeconds = Math.floor((Date.now() - BOT_STARTED_AT) / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts = [];
  if (days) parts.push(days + " day" + (days === 1 ? "" : "s"));
  if (hours) parts.push(hours + " hour" + (hours === 1 ? "" : "s"));
  if (minutes) parts.push(minutes + " minute" + (minutes === 1 ? "" : "s"));
  parts.push(seconds + " second" + (seconds === 1 ? "" : "s"));
  await bot.sendMessage(msg.chat.id,
    "⏳ Bot Uptime: " + parts.join(", ") +
    "\n🟢 Bot started: " + new Date(BOT_STARTED_AT).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) +
    " (Bangladesh time)");
})
}
