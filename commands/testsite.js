// testsite command module. Remove this file to disable the command.
export default function registerCommand(ctx) {
  const { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard } = ctx;
  bot.onText(/^\/testsite(?:@\w+)?$/i, async msg => {
  const urls = [ "https://starcineplex.com/", "https://ticket.cineplexbd.com/", MOVIES_URL, SHOWS_URL ];
  const results = [];
  for (const url of urls) {
    try {
      const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000) });
      results.push(url + "\nHTTP: " + response.status + "\nFinal URL: " + response.url);
    } catch (error) {
      results.push(url + "\nError: " + error.message);
    }
  }

  // Check one real future show against the live seat availability endpoint.
  try {
    const [movies, shows] = await Promise.all([getMovies(true), getShows()]);
    const nowShowingIds = new Set(movies.filter(movie => movie.isNowShowing === true).map(movie => movie.id));
    const candidates = shows.filter(show =>
      show && show.id &&
      VENUES[String(show.venueId || "")] &&
      nowShowingIds.has(show.movieId) &&
      showIsInFuture(show) &&
      DEFAULTS.formats.includes(showFormat(show)) &&
      String(show.status || "").toLowerCase() === "selling"
    ).sort((a, b) =>
      (String(a.date || "") + " " + String(a.time || "")).localeCompare(String(b.date || "") + " " + String(b.time || ""))
    );

    let tested = false;
    const failures = [];
    for (const show of candidates.slice(0, 3)) {
      const url = API + "/inventory/api/shows/" + encodeURIComponent(show.id) + "/availability";
      try {
        const response = await fetch(url, {
          method: "GET",
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) {
          failures.push("HTTP " + response.status);
          continue;
        }
        const availability = await response.json();
        const seats = Array.isArray(availability.seats) ? availability.seats : [];
        const seatMap = new Map(seats.map(seat => [seatLabel(seat), seat]));
        const targetStatus = DEFAULTS.seats.map(label => {
          const seat = seatMap.get(label);
          return label + ": " + (seat ? String(seat.status || "unknown") : "Not in this hall");
        });
        results.push(
          "LIVE SEAT AVAILABILITY TEST\nHTTP: " + response.status +
          "\nBranch: " + VENUES[String(show.venueId)] +
          "\nDate/time: " + show.date + " " + show.time +
          "\nFormat: " + showFormat(show) +
          "\nTotal seats returned: " + seats.length +
          "\nAvailable seats: " + (availability.availableSeats ?? "N/A") +
          "\nOnline sales open: " + (availability.onlineSalesOpen ?? "not supplied") +
          "\nSales window open: " + (availability.salesWindowOpen ?? "not supplied") +
          "\nTarget seats:\n" + targetStatus.join("\n")
        );
        tested = true;
        break;
      } catch (error) {
        failures.push(error.message);
      }
    }
    if (!tested) {
      results.push("LIVE SEAT AVAILABILITY TEST\n" +
        (candidates.length
          ? "No successful availability response from up to 3 future shows. " + failures.join("; ")
          : "No future Now Showing show matched the monitored branches, formats and Selling status."));
    }
  } catch (error) {
    results.push("LIVE SEAT AVAILABILITY TEST\nError: " + error.message);
  }

  await bot.sendMessage(msg.chat.id, "🧪 Connection test\n\n" + results.join("\n\n"), { disable_web_page_preview: true });
})
}
