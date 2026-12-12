// watch command. Delete this file to disable it.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, movieCache, movieCacheAt, showDetailCache, scanRunning, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  const alertHistory = ctx.alertHistory;
  const lastScanAt = ctx.lastScanAt;
  const lastScanError = ctx.lastScanError;
  bot.onText(/^\/watch(?:@\w+)?(?:\s+(.+))?$/i, async (msg, match) => {
  const chatId = String(msg.chat.id);
  const requested = (match?.[1] || "").trim();

  try {
    const movies = await getMovies();
    const nowShowing = movies.filter(movie => movie.isNowShowing === true);
    const comingSoon = movies.filter(movie => movie.isNowShowing !== true);
    if (!movies.length) {
      return bot.sendMessage(msg.chat.id, "এখন Movie API থেকে কোনো movie পাওয়া যাচ্ছে না।");
    }

    if (!requested) {
      const list = (items, offset) => items.length
        ? items.map((movie, i) => (offset + i + 1) + ". " + movieTitle(movie)).join("\n")
        : "এখন কোনো movie পাওয়া যায়নি।";
      const message =
        "🎬 AVAILABLE MOVIES — NOW SHOWING\n" + list(nowShowing, 0) +
        "\n\n⏳ COMING SOON\n" + list(comingSoon, nowShowing.length) +
        "\n\n📌 Monitor করতে লিখো:\n/watch (movie name) অথবা /watch (number)\n" +
        "/watch all — সব listed movie monitor";
      return bot.sendMessage(msg.chat.id, message);
    }

    if (!watches[chatId]) watches[chatId] = { all: false, movies: [], seats: DEFAULTS.seats.slice() };
    if (!Array.isArray(watches[chatId].seats)) watches[chatId].seats = DEFAULTS.seats.slice();

    if (normalize(requested) === "all") {
      watches[chatId].all = true;
      watches[chatId].movies = [];
      await saveJson(WATCHES_FILE, watches);
      return bot.sendMessage(msg.chat.id,
        "✅ Now Showing ও Coming Soon — সব movie monitoring-এ যোগ হয়েছে!\n\n" +
        "📍 Branches: " + DEFAULTS.branches.join(", ") +
        "\n🎥 Formats: 2D, 3D\n\n💺 নিচের Button থেকে Seat Select/Deselect করো:",
        { reply_markup: seatPickerKeyboard(chatId, watches[chatId].seats) });
    }

    const number = Number(requested);
    const combined = [...nowShowing, ...comingSoon];
    const found = Number.isInteger(number) && number >= 1 && number <= combined.length
      ? combined[number - 1]
      : combined.find(movie => normalize(movieTitle(movie)) === normalize(requested)) ||
        combined.find(movie => normalize(movieTitle(movie)).includes(normalize(requested)));
    if (!found) {
      return bot.sendMessage(msg.chat.id,
        "❌ Movie/number পাওয়া যায়নি। /watch পাঠিয়ে list দেখো।");
    }

    const title = movieTitle(found);
    watches[chatId].all = false;
    if (!watches[chatId].movies.some(item => normalize(item) === normalize(title))) {
      watches[chatId].movies.push(title);
    }
    await saveJson(WATCHES_FILE, watches);
    await bot.sendMessage(msg.chat.id,
      "✅ Monitoring-এ যোগ হয়েছে!\n\n🎬 Movie: " + title +
      (found.isNowShowing === true ? "\n📺 Status: Now Showing" : "\n⏳ Status: Coming Soon") +
      "\n📍 Branches: " + DEFAULTS.branches.join(", ") +
      "\n🎥 Formats: 2D, 3D\n\n💺 নিচের Button থেকে Seat Select/Deselect করো:",
      { reply_markup: seatPickerKeyboard(chatId, watches[chatId].seats) });
  } catch (error) {
    await bot.sendMessage(msg.chat.id, "❌ Watch setup error: " + error.message);
  }
});
}
