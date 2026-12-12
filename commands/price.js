// price command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/price(?:@\w+)?$/i, async msg => {
  try {
    const [movies, shows] = await Promise.all([getMovies(true), getShows()]);
    const byId = new Map(movies.map(movie => [movie.id, movie]));
    const config = watches[String(msg.chat.id)];
    const results = [];
    for (const show of shows.filter(s => s?.id && byId.has(s.movieId) && VENUES[String(s.venueId)] && showIsInFuture(s) && String(s.status || "").toLowerCase() === "selling" && DEFAULTS.formats.includes(showFormat(s)))) {
      if (config && !chatAllowsShow(config, show)) continue;
      try {
        const details = await getShowDetails(show.id);
        const price = priceFromDetails(details);
        if (price !== null) results.push({ movie: movieTitle(byId.get(show.movieId)), branch: VENUES[String(show.venueId)], date: show.date, time: show.time, format: showFormat(show), price });
      } catch (error) { console.error("Price lookup failed:", error.message); }
    }
    results.sort((a,b) => a.price - b.price);
    if (!results.length) return bot.sendMessage(msg.chat.id, "এই মুহূর্তে upcoming selling show-এর ticket price পাওয়া যায়নি।");
    const lines = results.slice(0, 10).map((x,i) => (i+1) + ". " + x.movie + "\n📍 " + x.branch + "\n📅 " + x.date + " " + x.time + " | " + x.format + "\n💰 ৳" + x.price.toLocaleString("en-BD"));
    await bot.sendMessage(msg.chat.id, "💸 CHEAPEST UPCOMING TICKETS\n\n" + lines.join("\n\n") + "\n\nBooking: https://ticket.cineplexbd.com/", { disable_web_page_preview: true });
  } catch (error) {
    await bot.sendMessage(msg.chat.id, "❌ Price finder error: " + error.message);
  }
})
}
