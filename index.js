import TelegramBot from "node-telegram-bot-api";
import dotenv from "dotenv";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";

dotenv.config();

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error("BOT_TOKEN environment variable is missing!");
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });
const BOT_STARTED_AT = Date.now();

const API = "https://api.kichole.com";
const MOVIES_URL = API + "/catalog/api/movies?listing=active&orgId=0ab00001-0000-0000-0000-000000000001";
const SHOWS_URL = API + "/inventory/api/shows";
// Gap between the END of one scan and the START of the next (scans never overlap).
const POLL_INTERVAL_MS = Math.max(2000, Number(process.env.POLL_INTERVAL_MS || 2000));
// After a failed scan (API error, rate limit, block) wait longer so the server is not hammered.
const ERROR_BACKOFF_MS = 30000;
// The bot focuses on one movie (default: Avengers: Doomsday), even before it is marked Now Showing.
const FOCUS_MOVIE = (process.env.FOCUS_MOVIE || "doomsday").trim();
// Set after the first full scan, so existing seats are baselined silently after a restart,
// while newly listed shows / newly opened sales alert immediately.
let baselineDone = false;
const DATA_DIR = process.env.DATA_DIR || "./data";
const WATCHES_FILE = path.join(DATA_DIR, "watches.json");
const STATE_FILE = path.join(DATA_DIR, "seat-state.json");
const HISTORY_FILE = path.join(DATA_DIR, "alert-history.json");

const DEFAULTS = {
  branches: ["Bashundhara", "Shimanto", "Centrepoint"],
  formats: ["2D", "3D"],
  seats: [
    "G10", "G11", "G12",
    "H10", "H11", "H12",
    "J10", "J11", "J12",
    "K10", "K11", "K12"
  ],
  priority: "Lowest ticket price"
};

const VENUES = {
  "8be12859-1385-45b6-89da-46ab8154ea3d": "Bashundhara City",
  "9dfeb55a-5db5-48a1-b54b-312b94be94b6": "Shimanto Shambhar",
  "1ab63a71-af64-444f-85aa-d682bfd2609c": "Centrepoint Uttara"
};

let watches = {};
let seatState = {};
let alertHistory = [];
let movieCache = [];
let movieCacheAt = 0;
let showDetailCache = new Map();
let scanRunning = false;
let lastScanAt = null;
let lastScanError = null;

function bangladeshDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const values = {};
  for (const part of parts) values[part.type] = part.value;
  return values.year + "-" + values.month + "-" + values.day;
}

function normalize(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function movieTitle(movie) {
  return movie?.title?.en || movie?.title?.bn || movie?.name || movie?.slug || "Unknown movie";
}

function extractArray(payload, keys = []) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  for (const key of keys) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  for (const key of ["data", "result", "items", "shows", "movies"]) {
    if (Array.isArray(payload[key])) return payload[key];
    if (payload[key] && typeof payload[key] === "object") {
      for (const nested of keys) {
        if (Array.isArray(payload[key][nested])) return payload[key][nested];
      }
    }
  }
  return [];
}

async function apiGet(url, retries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, { method: "GET", headers: { accept: "application/json" }, signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error("API HTTP " + response.status + " for " + url);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < retries) await new Promise(resolve => setTimeout(resolve, 800 * (2 ** attempt)));
    }
  }
  throw lastError;
}

async function loadJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Could not read " + file + ":", error.message);
    return fallback;
  }
}

async function saveJson(file, value) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const temporary = file + ".tmp";
  await fs.writeFile(temporary, JSON.stringify(value, null, 2), "utf8");
  await fs.rename(temporary, file);
}

async function loadStorage() {
  watches = await loadJson(WATCHES_FILE, {});
  seatState = await loadJson(STATE_FILE, {});
  alertHistory = await loadJson(HISTORY_FILE, []);
  if (!Array.isArray(alertHistory)) alertHistory = [];
  if (!watches || typeof watches !== "object" || Array.isArray(watches)) watches = {};
  if (!seatState || typeof seatState !== "object" || Array.isArray(seatState)) seatState = {};
}

async function getMovies(force = false) {
  if (!force && movieCache.length && Date.now() - movieCacheAt < 5 * 60 * 1000) {
    return movieCache;
  }
  const payload = await apiGet(MOVIES_URL);
  movieCache = extractArray(payload, ["movies"]).filter(movie => movie && movie.id);
  movieCacheAt = Date.now();
  return movieCache;
}

async function getShows() {
  const payload = await apiGet(SHOWS_URL);
  return extractArray(payload, ["shows"]);
}

function showIsInFuture(show) {
  const date = String(show.date || "").slice(0, 10);
  if (!date) return false;
  const today = bangladeshDate();
  if (date < today) return false;
  if (date > today) return true;

  const time = String(show.time || "").slice(0, 5);
  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return true;
  const showTime = new Date(date + "T" + match[1].padStart(2, "0") + ":" + match[2] + ":00+06:00");
  return showTime.getTime() > Date.now();
}

function showFormat(show) {
  return String(show.format || show.showFormat || "").toUpperCase();
}

function priceFromDetails(details) {
  const values = [];
  function walk(value, key = "") {
    if (typeof value === "number" && Number.isFinite(value) && /(price|amount|value|vip|premium|regular|standard)/i.test(key)) {
      if (value > 0) values.push(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item, key);
      return;
    }
    if (value && typeof value === "object") {
      for (const [childKey, childValue] of Object.entries(value)) walk(childValue, childKey);
    }
  }
  walk(details?.pricing || details?.price || details?.ticketPricing || {});
  if (!values.length) return null;
  const raw = Math.min(...values);
  return raw >= 10000 ? raw / 100 : raw;
}

async function getShowDetails(showId) {
  const cached = showDetailCache.get(showId);
  if (cached && Date.now() - cached.at < 6 * 60 * 60 * 1000) return cached.data;
  const details = await apiGet(API + "/inventory/api/shows/" + encodeURIComponent(showId));
  showDetailCache.set(showId, { at: Date.now(), data: details });
  return details;
}

function seatLabel(seat) {
  if (seat.label) return String(seat.label).toUpperCase();
  if (seat.row !== undefined && seat.column !== undefined) {
    return String(seat.row).toUpperCase() + String(seat.column);
  }
  return "";
}

function isAvailable(seat) {
  return String(seat.status || "").toLowerCase() === "available";
}

function formatPrice(price) {
  return price === null ? "API-তে পাওয়া যায়নি" : "৳" + price.toLocaleString("en-BD", { maximumFractionDigits: 2 });
}

function isWatched(chatConfig, title) {
  if (chatConfig?.all === true) return true;
  const target = normalize(title);
  return Array.isArray(chatConfig?.movies) && chatConfig.movies.some(item => normalize(item) === target);
}

function chatAllowsShow(config, show) {
  const branch = VENUES[String(show.venueId || "")];
  const formats = Array.isArray(config?.formats) ? config.formats : DEFAULTS.formats;
  const branches = Array.isArray(config?.branches) ? config.branches : DEFAULTS.branches;
  return branches.includes(branch) && formats.includes(showFormat(show));
}

function chatAlertEnabled(config, type) {
  return config?.alerts?.[type] !== false;
}

async function scanOnce() {
  if (scanRunning) return;
  scanRunning = true;
  try {
    const [movies, shows] = await Promise.all([getMovies(), getShows()]);
    const movieById = new Map(movies.map(movie => [movie.id, movie]));
    // Each chat receives alerts only for movies selected with /watch.
    const watchedChats = Object.entries(watches).filter(([, config]) => config);

    if (!watchedChats.length) {
      lastScanAt = new Date().toISOString();
      lastScanError = null;
      return;
    }

    const candidates = shows.filter(show => {
      const venue = VENUES[String(show.venueId || "")];
      const movie = movieById.get(show.movieId);
      if (!venue || !movie || !show.id || !showIsInFuture(show)) return false;
      if (!DEFAULTS.formats.includes(showFormat(show))) return false;
      return true;
    });

    const alerts = [];

    for (const show of candidates) {
      const showStateKey = "__show__:" + String(show.id);
      const knownShow = seatState[showStateKey] === "known";
      if (!knownShow && baselineDone) {
        const movie = movieById.get(show.movieId);
        for (const [chatId, chatConfig] of watchedChats) {
          if (!isWatched(chatConfig, movieTitle(movie)) || !chatAllowsShow(chatConfig, show) || !chatAlertEnabled(chatConfig, "show")) continue;
          alerts.push({
            chatId,
            title: movieTitle(movie),
            branch: VENUES[String(show.venueId)],
            date: show.date,
            time: show.time,
            format: showFormat(show),
            price: null,
            showId: show.id,
            showAdded: true
          });
        }
      }
      seatState[showStateKey] = "known";
      if (String(show.status || "").toLowerCase() !== "selling") continue;
      try {
        const [availability, details] = await Promise.all([
          apiGet(API + "/inventory/api/shows/" + encodeURIComponent(show.id) + "/availability"),
          getShowDetails(show.id)
        ]);

        const saleOpen = availability.onlineSalesOpen === true && availability.salesWindowOpen !== false;
        const saleStateKey = "__sale__:" + String(show.id);
        const previousSaleState = seatState[saleStateKey];

        // Repeat the sale-start alert on every scan while online sales remain open.
        // With the 2-second polling interval, this repeats approximately every 2 seconds. 
        if (saleOpen) {
          for (const [chatId, chatConfig] of watchedChats) {
            if (!isWatched(chatConfig, movieTitle(movieById.get(show.movieId))) || !chatAllowsShow(chatConfig, show) || !chatAlertEnabled(chatConfig, "sale")) continue;
            alerts.push({
              chatId,
              title: movieTitle(movieById.get(show.movieId)),
              branch: VENUES[String(show.venueId)],
              date: show.date,
              time: show.time,
              format: showFormat(show),
              price: priceFromDetails(details),
              showId: show.id,
              saleStarted: true
            });
          }
        }
        seatState[saleStateKey] = saleOpen ? "open" : "closed";

        if (!saleOpen) {
          continue;
        }

        const seats = Array.isArray(availability.seats) ? availability.seats : [];
        const seatMap = new Map(seats.map(seat => [seatLabel(seat), seat]));
        const movie = movieById.get(show.movieId);
        const title = movieTitle(movie);
        const price = priceFromDetails(details);
        const branch = VENUES[String(show.venueId)];
        const showKeyPrefix = String(show.id) + ":";

        for (const target of DEFAULTS.seats) {
          const seat = seatMap.get(target);
          if (!seat) continue;

          const stateKey = showKeyPrefix + target;
          const current = isAvailable(seat) ? "available" : String(seat.status || "unknown").toLowerCase();
          const previous = seatState[stateKey];

          // Alert on Unavailable -> Available. A seat first seen as Available (new show or sales just
          // opened) also alerts, except during the first scan after startup, which is a silent baseline.
          if (current === "available" && previous !== "available" && (previous !== undefined || baselineDone)) {
            for (const [chatId, chatConfig] of watchedChats) {
              if (!isWatched(chatConfig, movieTitle(movieById.get(show.movieId))) || !chatAllowsShow(chatConfig, show) || !chatAlertEnabled(chatConfig, "seat")) continue;
              if (!(Array.isArray(chatConfig.seats) ? chatConfig.seats : DEFAULTS.seats).includes(target)) continue;
              alerts.push({
                chatId,
                title,
                branch,
                date: show.date,
                time: show.time,
                format: showFormat(show),
                seat: target,
                price,
                showId: show.id
              });
            }
          }
          seatState[stateKey] = current;
        }
      } catch (error) {
        console.error("Show scan failed for " + show.id + ":", error.message);
      }
    }

    alerts.sort((a, b) => {
      if (a.price === null && b.price === null) return 0;
      if (a.price === null) return 1;
      if (b.price === null) return -1;
      return a.price - b.price;
    });

    // One message per show per chat; combine showtime, sale-start and seat events.
    const grouped = new Map();
    for (const item of alerts) {
      const key = item.chatId + "|" + item.showId;
      if (!grouped.has(key)) grouped.set(key, { ...item, seat: [], saleStarted: false, showAdded: false });
      if (item.seat) grouped.get(key).seat.push(item.seat);
      if (item.saleStarted) grouped.get(key).saleStarted = true;
      if (item.showAdded) grouped.get(key).showAdded = true;
    }

    for (const alert of grouped.values()) {
      const eventTitle = alert.showAdded && alert.saleStarted
        ? "🆕 NEW SHOWTIME + TICKET SALE STARTED!"
        : alert.showAdded && alert.seat.length
          ? "🆕 NEW SHOWTIME + SEAT AVAILABLE!"
          : alert.showAdded
            ? "🆕 NEW SHOWTIME ADDED!"
            : alert.saleStarted && alert.seat.length
              ? "🎟️ TICKET SALE STARTED + SEAT AVAILABLE!"
              : alert.saleStarted
                ? "🎟️ TICKET SALE STARTED!"
                : "🎟️ SEAT AVAILABLE!";
      const message =
        eventTitle + "\n\n" +
        "🎬 Movie: " + alert.title + "\n" +
        "📍 Branch: " + alert.branch + "\n" +
        "📅 Date: " + alert.date + "\n" +
        "🕒 Showtime: " + alert.time + "\n" +
        "🎥 Format: " + alert.format + "\n" +
        (alert.seat.length ? "💺 Seat: " + alert.seat.join(", ") + "\n" : "") +
        (alert.showAdded ? "🆕 A new showtime has appeared in the schedule.\n" : "") +
        "💰 Lowest listed ticket price: " + formatPrice(alert.price) + "\n\n" +
        "Booking site: https://ticket.cineplexbd.com/";
      try {
        await bot.sendMessage(alert.chatId, message, { disable_web_page_preview: true });
        alertHistory.unshift({
          timestamp: new Date().toISOString(),
          chatId: String(alert.chatId),
          type: alert.showAdded ? "New showtime added" :
            alert.saleStarted && alert.seat.length ? "Sale started + seat available" :
              alert.saleStarted ? "Sale started" : "Seat available",
          movie: alert.title,
          branch: alert.branch,
          date: alert.date,
          time: alert.time,
          format: alert.format,
          seats: alert.seat,
          price: alert.price
        });
        alertHistory = alertHistory.slice(0, 100);
        await saveJson(HISTORY_FILE, alertHistory);
      } catch (error) {
        console.error("Telegram alert failed for chat " + alert.chatId + ":", error.message);
      }
    }

    await saveJson(STATE_FILE, seatState);
    baselineDone = true;
    lastScanAt = new Date().toISOString();
    lastScanError = null;
  } catch (error) {
    lastScanError = error.message;
    console.error("Monitoring scan failed:", error);
  } finally {
    scanRunning = false;
  }
}

bot.onText(/^\/start(?:@\w+)?$/i, async msg => {
  await bot.sendMessage(msg.chat.id,
    "🎬 Welcome to Siam Cineplex Alert Bot!\n\n" +
    "Star Cineplex seat availability alert system.\n\n" +
    "/movies - Live Now Showing movie list\n" +
    "/watch - Monitor all Now Showing movies\n" +
    "/watch Movie Name - Monitor one movie\n" +
    "/list - Monitoring list\n" +
    "/stop - Stop all monitoring\n" +
    "/stop Movie Name - Stop one movie\n" +
    "/status - Bot status\n" +
    "/dashboard - Monitoring dashboard\n" +
    "/settings - Custom alert settings\n" +
    "/price - Cheapest upcoming tickets\n" +
    "/testsite - Website connection test\n" +
    "/help - Help\n\n" +
    "Alert পাওয়া যাবে যখন monitored show-এর target seat unavailable থেকে Available হবে।");
});

bot.onText(/^\/help(?:@\w+)?$/i, async msg => {
  await bot.sendMessage(msg.chat.id,
    "📌 Commands\n\n" +
    "/movies - Now Showing movie list\n" +
    "/watch - সব Now Showing movie monitor\n" +
    "/watch Movie Name - নির্দিষ্ট movie monitor\n" +
    "/list - Monitoring list\n" +
    "/stop - সব monitoring বন্ধ\n" +
    "/stop Movie Name - একটি movie বন্ধ\n" +
    "/status - Bot status\n" +
    "/dashboard - Dashboard\n" +
    "/settings - Alert settings\n" +
    "/price - Cheapest upcoming tickets\n" +
    "/testsite - Website connection test\n\n" +
    "⚙️ Default: Bashundhara City, Shimanto Shambhar, Centrepoint Uttara; 2D/3D; seats " +
    DEFAULTS.seats.join(", ") + "; lowest price first.");
});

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
});

function seatPickerKeyboard(chatId, selectedSeats) {
  return { inline_keyboard: [
    ["G10","G11","G12"], ["H10","H11","H12"], ["J10","J11","J12"], ["K10","K11","K12"]
  ].map(row => row.map(seat => ({
    text: (selectedSeats.includes(seat) ? "✅ " : "⬜ ") + seat,
    callback_data: "seat:" + chatId + ":" + seat
  }))).concat([[{ text: "💾 Done", callback_data: "seatdone:" + chatId }]]) };
}

bot.on("callback_query", async query => {
  const parts = String(query.data || "").split(":");
  const chatId = String(query.message?.chat?.id || "");
  if (!chatId || parts[1] !== chatId) return bot.answerCallbackQuery(query.id);
  const config = watches[chatId];
  if (!config) return bot.answerCallbackQuery(query.id, { text: "আগে /watch দিয়ে movie select করো।", show_alert: true });
  if (parts[0] === "seatdone") {
    await saveJson(WATCHES_FILE, watches);
    await bot.answerCallbackQuery(query.id, { text: "Seat selection saved!" });
    return bot.editMessageText("✅ Seat selection saved.\n💺 Monitoring seats: " + (config.seats || DEFAULTS.seats).join(", "), {
      chat_id: chatId, message_id: query.message.message_id
    });
  }
  const seat = parts[2];
  if (parts[0] !== "seat" || !DEFAULTS.seats.includes(seat)) return bot.answerCallbackQuery(query.id);
  if (!Array.isArray(config.seats)) config.seats = DEFAULTS.seats.slice();
  config.seats = config.seats.includes(seat) ? config.seats.filter(x => x !== seat) : [...config.seats, seat];
  config.seats.sort((a,b) => DEFAULTS.seats.indexOf(a) - DEFAULTS.seats.indexOf(b));
  await saveJson(WATCHES_FILE, watches);
  await bot.answerCallbackQuery(query.id, { text: seat + (config.seats.includes(seat) ? " selected" : " unselected") });
  await bot.editMessageReplyMarkup(seatPickerKeyboard(chatId, config.seats), { chat_id: chatId, message_id: query.message.message_id });
});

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

bot.onText(/^\/list(?:@\w+)?$/i, async msg => {
  const config = watches[String(msg.chat.id)];
  if (!config || (!config.all && !(config.movies || []).length)) {
    return bot.sendMessage(msg.chat.id, "তোমার monitoring list এখন খালি। /watch পাঠিয়ে শুরু করো।");
  }
  if (config.all) {
    return bot.sendMessage(msg.chat.id, "🎬 Monitoring: সব Now Showing movies\n📍 " + DEFAULTS.branches.join(", ") +
      "\n🎥 2D, 3D\n💺 " + DEFAULTS.seats.join(", "));
  }
  await bot.sendMessage(msg.chat.id, "🎬 Your Monitoring List:\n\n" +
    config.movies.map((movie, index) => (index + 1) + ". " + movie).join("\n"));
});

bot.onText(/^\/stop(?:@\w+)?(?:\s+(.+))?$/i, async (msg, match) => {
  const chatId = String(msg.chat.id);
  const requested = (match?.[1] || "").trim();
  const config = watches[chatId];
  if (!config || (!config.all && !(config.movies || []).length)) {
    return bot.sendMessage(msg.chat.id, "কোনো movie monitoring list-এ নেই।");
  }

  if (!requested || normalize(requested) === "all") {
    delete watches[chatId];
    await saveJson(WATCHES_FILE, watches);
    return bot.sendMessage(msg.chat.id, "🛑 সব movie monitoring বন্ধ করা হয়েছে।");
  }

  if (config.all) {
    config.all = false;
    config.movies = [];
  }
  const index = (config.movies || []).findIndex(item => normalize(item) === normalize(requested));
  if (index < 0) return bot.sendMessage(msg.chat.id, "এই movie তোমার monitoring list-এ পাওয়া যায়নি।");
  const removed = config.movies.splice(index, 1)[0];
  if (!config.movies.length && !config.all) delete watches[chatId];
  await saveJson(WATCHES_FILE, watches);
  await bot.sendMessage(msg.chat.id, "🛑 Stopped: " + removed);
});

bot.onText(/^\/history(?:@\w+)?(?:\s+(\d+))?$/i, async (msg, match) => {
  const limit = Math.min(20, Math.max(1, Number(match?.[1] || 10)));
  const entries = alertHistory.filter(item => String(item.chatId) === String(msg.chat.id)).slice(0, limit);
  if (!entries.length) {
    return bot.sendMessage(msg.chat.id, "📜 এখনো কোনো Alert History নেই।");
  }
  const lines = entries.map((item, index) => {
    const date = new Date(item.timestamp).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" });
    return (index + 1) + ". " + item.type + "\n🎬 " + item.movie +
      "\n📍 " + item.branch + " | " + item.date + " " + item.time +
      "\n🎥 " + item.format +
      (item.seats?.length ? "\n💺 " + item.seats.join(", ") : "") +
      "\n💰 " + formatPrice(item.price) + "\n🕒 " + date;
  });
  await bot.sendMessage(msg.chat.id, "📜 RECENT ALERT HISTORY (latest " + entries.length + ")\n\n" +
    lines.join("\n\n"), { disable_web_page_preview: true });
});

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
});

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
});

bot.onText(/^\/alerts(?:@\w+)?\s+(seat|sale|show)\s+(on|off)$/i, async (msg, match) => {
  const id = String(msg.chat.id);
  if (!watches[id]) watches[id] = { all: false, movies: [], seats: DEFAULTS.seats.slice() };
  if (!watches[id].alerts) watches[id].alerts = {};
  watches[id].alerts[match[1].toLowerCase()] = match[2].toLowerCase() === "on";
  await saveJson(WATCHES_FILE, watches);
  await bot.sendMessage(msg.chat.id, "✅ " + match[1] + " alerts " + match[2].toUpperCase() + ".");
});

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
});

bot.onText(/^\/format(?:@\w+)?\s+(.+)$/i, async (msg, match) => {
  const id = String(msg.chat.id);
  if (!watches[id]) watches[id] = { all: false, movies: [], seats: DEFAULTS.seats.slice() };
  const selected = match[1].trim().toUpperCase() === "ALL" ? DEFAULTS.formats.slice() : match[1].split(",").map(x => x.trim().toUpperCase()).filter(x => DEFAULTS.formats.includes(x));
  if (!selected.length) return bot.sendMessage(msg.chat.id, "❌ Use: /format all OR /format 2D,3D");
  watches[id].formats = [...new Set(selected)];
  await saveJson(WATCHES_FILE, watches);
  await bot.sendMessage(msg.chat.id, "✅ Format filter: " + watches[id].formats.join(", "));
});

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
});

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
});

bot.onText(/^\/status(?:@\w+)?$/i, async msg => {
  const config = watches[String(msg.chat.id)];
  const count = config?.all ? "All listed movies" : (config?.movies || []).length;
  const selectedMovies = config?.all ? "All listed movies" :
    ((config?.movies || []).length ? config.movies.join(", ") : "None");
  await bot.sendMessage(msg.chat.id,
    "🤖 Bot Status: Online\n\n" +
    "🎬 Monitoring: " + count + "\n" +
    "🎞️ Selected movies: " + selectedMovies + "\n" +
    "📍 Branch filter: " + (config?.branches || DEFAULTS.branches).join(", ") + "\n" +
    "🎥 Format filter: " + (config?.formats || DEFAULTS.formats).join(", ") + "\n" +
    "🔔 Seat/Sale/Show alerts: " + ["seat","sale","show"].map(k => k + "=" + (chatAlertEnabled(config, k) ? "ON" : "OFF")).join(" | ") + "\n" +
    "📍 Branches: 3\n🎥 Formats: 2\n💺 Target seats: 12\n" +
    "⏱️ Scan gap: " + (POLL_INTERVAL_MS / 1000) + " seconds (after each scan)\n" +
    "🕒 Last scan: " + (lastScanAt || "Not completed yet") + "\n" +
    (lastScanError ? "⚠️ Last error: " + lastScanError : "✅ API scan status: OK"));
});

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
});

bot.on("polling_error", error => console.error("Telegram polling error:", error.message));

// Render Web Services must listen on $PORT, otherwise the new deploy is never marked live
// and the old instance keeps polling alongside it (Telegram 409 Conflict).
const PORT = Number(process.env.PORT || 10000);
const healthServer = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  res.end("Siam Cineplex Alert Bot is running. Last scan: " + (lastScanAt || "not completed yet") + "\n");
});
healthServer.listen(PORT, "0.0.0.0", () => console.log("Health server listening on port " + PORT));

// Stop Telegram polling cleanly when Render replaces or stops this instance.
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(signal + " received, stopping polling...");
  try {
    await bot.stopPolling();
  } catch (error) {
    console.error("stopPolling failed:", error.message);
  }
  healthServer.close();
  process.exit(0);
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

await loadStorage();
console.log("Siam Cineplex Alert Bot is running. Poll interval: " + POLL_INTERVAL_MS + "ms");
async function scanLoop() {
  while (!shuttingDown) {
    await scanOnce();
    const wait = lastScanError ? Math.max(POLL_INTERVAL_MS, ERROR_BACKOFF_MS) : POLL_INTERVAL_MS;
    await new Promise(resolve => setTimeout(resolve, wait));
  }
}
scanLoop();
