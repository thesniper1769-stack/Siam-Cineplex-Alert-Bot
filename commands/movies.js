// movies command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/movies(?:@\w+)?$/i, async msg => {
  try {
    const movies = (await getMovies()).filter(movie => movie.isNowShowing === true);
    if (!movies.length) return bot.sendMessage(msg.chat.id, "এখন কোনো Now Showing movie পাওয়া যায়নি।");
    const lines = movies.map((movie, index) => {
      const formats = Array.isArray(movie.formats) ? movie.formats.join(", ") : "N/A";
      return (index + 1) + ". " + movieTitle(movie) + "\n   🎥 " + formats;
    });
    await bot.sendMessage(msg.chat.id, "🎬 Now Showing Movies (" + movies.length + ")\n\n" + lines.join("\n\n"));
  } catch (error) {
    await bot.sendMessage(msg.chat.id, "❌ Movie API error: " + error.message);
  }
})
}
