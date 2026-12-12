import TelegramBot from "node-telegram-bot-api";
import dotenv from "dotenv";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";

import registerStart from "./commands/start.js";
import registerHelp from "./commands/help.js";
import registerMovies from "./commands/movies.js";
import registerWatch from "./commands/watch.js";
import registerList from "./commands/list.js";
import registerStop from "./commands/stop.js";
import registerHistory from "./commands/history.js";
import registerDashboard from "./commands/dashboard.js";
import registerSettings from "./commands/settings.js";
import registerAlerts from "./commands/alerts.js";
import registerBranch from "./commands/branch.js";
import registerFormat from "./commands/format.js";
import registerPrice from "./commands/price.js";
import registerUptime from "./commands/uptime.js";
import registerStatus from "./commands/status.js";
import registerTestsite from "./commands/testsite.js";
import registerSeatPicker from "./commands/seat-picker.js";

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
// Set after the first full scan, so existing seats are baselined silently after a restart,
// while newly listed shows / newly opened sales alert immediately.
let baselineDone = false;
const DATA_DIR = process.env.DATA_DIR || "./data";
const WATCHES_FILE = path.join(DATA_DIR, "watches.json");
const STATE_FILE = path.join(DATA_DIR, "seat-state.json");
const HISTORY_FILE = path.join(DATA_DIR, "alert-history.json");

const DEFAULTS = {
  branches: ["Bashundhara City", "Shimanto Shambhar", "Centrepoint Uttara"],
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

;

;

;

function seatPickerKeyboard(chatId, selectedSeats) {
  return { inline_keyboard: [
    ["G10","G11","G12"], ["H10","H11","H12"], ["J10","J11","J12"], ["K10","K11","K12"]
  ].map(row => row.map(seat => ({
    text: (selectedSeats.includes(seat) ? "✅ " : "⬜ ") + seat,
    callback_data: "seat:" + chatId + ":" + seat
  }))).concat([[{ text: "💾 Done", callback_data: "seatdone:" + chatId }]]) };
}

.split(":");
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

;

;

;

;

;

;

;

;

;

;

;

;

;


// Central command context: command modules are isolated under /commands.
const commandContext = { bot, BOT_STARTED_AT, API, MOVIES_URL, SHOWS_URL, POLL_INTERVAL_MS, ERROR_BACKOFF_MS, baselineDone, DATA_DIR, WATCHES_FILE, STATE_FILE, HISTORY_FILE, DEFAULTS, VENUES, watches, seatState, alertHistory, movieCache, movieCacheAt, showDetailCache, scanRunning, lastScanAt, lastScanError, bangladeshDate, normalize, movieTitle, extractArray, apiGet, loadJson, saveJson, loadStorage, getMovies, getShows, showIsInFuture, showFormat, priceFromDetails, getShowDetails, seatLabel, isAvailable, formatPrice, isWatched, chatAllowsShow, chatAlertEnabled, scanOnce, seatPickerKeyboard };
registerStart(commandContext);
registerHelp(commandContext);
registerMovies(commandContext);
registerWatch(commandContext);
registerList(commandContext);
registerStop(commandContext);
registerHistory(commandContext);
registerDashboard(commandContext);
registerSettings(commandContext);
registerAlerts(commandContext);
registerBranch(commandContext);
registerFormat(commandContext);
registerPrice(commandContext);
registerUptime(commandContext);
registerStatus(commandContext);
registerTestsite(commandContext);
registerSeatPicker(commandContext);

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
