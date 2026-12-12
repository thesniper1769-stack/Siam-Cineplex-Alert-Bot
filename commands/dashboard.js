// dashboard command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/dashboard(?:@\w+)?$/i, async msg => {
  const config = watches[String(msg.chat.id)];
  const selected = config?.all ? "All listed movies" : (config?.movies || []).join(", ") || "None";
  const history = alertHistory.filter(item => String(item.chatId) === String(msg.chat.id));
  const latest = history[0]?.timestamp ? new Date(history[0].timestamp).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) : "No alerts yet";
  await bot.sendMessage(msg.chat.id,
    "📊 SIAM CINEPLEX DASHBOARD\n\n" +
    "🟢 Service: Online\n" +
    "🎬 Movies: " + selected + "\n" +
    "📍 Branches: " + (config?.branches || DEFAULTS.branches).join(", ") + "\n" +
    "🎥 Formats: " + (config?.formats || DEFAULTS.formats).join(", ") + "\n" +
    "💺 Seats: " + (config?.seats || DEFAULTS.seats).join(", ") + "\n" +
    "🔔 Alerts: Seat " + (chatAlertEnabled(config, "seat") ? "ON" : "OFF") +
    " | Sale " + (chatAlertEnabled(config, "sale") ? "ON" : "OFF") +
    " | Showtime " + (chatAlertEnabled(config, "show") ? "ON" : "OFF") + "\n" +
    "📨 Stored alerts: " + history.length + "\n🕒 Latest alert: " + latest +
    "\n⏱️ Scan gap: " + (POLL_INTERVAL_MS / 1000) + "s" +
    "\n🩺 Last scan: " + (lastScanAt || "Pending") +
    (lastScanError ? "\n⚠️ API: " + lastScanError : "\n✅ API: Healthy"));
})
}
