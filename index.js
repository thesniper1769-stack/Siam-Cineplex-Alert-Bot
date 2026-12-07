
import TelegramBot from "node-telegram-bot-api";
import dotenv from "dotenv";

dotenv.config();

const token = process.env.BOT_TOKEN;

if (!token) {
  console.error("BOT_TOKEN environment variable is missing!");
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });

// Permanent default monitoring settings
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

// Temporary watch list
const watches = new Map();

bot.onText(/^\/start$/, async (msg) => {
  await bot.sendMessage(
    msg.chat.id,
    `🎬 Welcome to Siam Cineplex Alert Bot!

আমি Star Cineplex-এর movie ticket alert system।

/movies - Movie list
/watch Movie Name - Monitor movie
/list - Monitoring list
/stop - Stop monitoring
/status - Bot status
/testsite - Website connection test
/help - Help

তোমার default settings আগে থেকেই নির্ধারিত।`
  );
});

bot.onText(/^\/help$/, async (msg) => {
  await bot.sendMessage(
    msg.chat.id,
    `📌 Available Commands

/movies - Available movies
/watch Movie Name - Monitor a movie
/list - Your monitoring list
/stop Movie Name - Stop a movie
/stop - Stop all monitoring
/status - Bot status
/testsite - Test website connection

⚙️ Default Settings
Branches: Bashundhara, Shimanto, Centrepoint
Formats: 2D and 3D
Seats: G10-G12, H10-H12, J10-J12, K10-K12
Priority: Lowest price`
  );
});

bot.onText(/^\/movies$/, async (msg) => {
  await bot.sendMessage(
    msg.chat.id,
    "🎬 Live movie list integration is being prepared."
  );
});

bot.onText(/^\/watch(?:@\w+)?\s+(.+)$/i, async (msg, match) => {
  const movie = match[1].trim();
  const chatId = msg.chat.id;

  if (!watches.has(chatId)) {
    watches.set(chatId, new Set());
  }

  watches.get(chatId).add(movie);

  await bot.sendMessage(
    chatId,
    `✅ Added to monitoring list!

🎬 Movie: ${movie}

📍 Branches: ${DEFAULTS.branches.join(", ")}
🎥 Formats: ${DEFAULTS.formats.join(", ")}
💺 Seats: ${DEFAULTS.seats.join(", ")}
💰 Priority: ${DEFAULTS.priority}

⚠️ Live monitoring is not active yet.`
  );
});

bot.onText(/^\/list$/, async (msg) => {
  const movies = [...(watches.get(msg.chat.id) || [])];

  if (!movies.length) {
    return bot.sendMessage(
      msg.chat.id,
      "তোমার monitoring list এখন খালি।"
    );
  }

  await bot.sendMessage(
    msg.chat.id,
    "🎬 Your Monitoring List:\n\n" +
    movies.map((movie, i) => `${i + 1}. ${movie}`).join("\n")
  );
});

bot.onText(/^\/stop(?:@\w+)?(?:\s+(.+))?$/i, async (msg, match) => {
  const chatId = msg.chat.id;
  const movie = match[1]?.trim();
  const list = watches.get(chatId);

  if (!list || list.size === 0) {
    return bot.sendMessage(chatId, "কোনো movie monitoring list-এ নেই।");
  }

  if (movie) {
    const existing = [...list].find(
      item => item.toLowerCase() === movie.toLowerCase()
    );

    if (!existing) {
      return bot.sendMessage(chatId, "এই movie পাওয়া যায়নি।");
    }

    list.delete(existing);
    return bot.sendMessage(chatId, `🛑 Stopped: ${existing}`);
  }

  watches.delete(chatId);
  await bot.sendMessage(chatId, "🛑 সব movie monitoring বন্ধ করা হয়েছে।");
});

bot.onText(/^\/status$/, async (msg) => {
  const movies = [...(watches.get(msg.chat.id) || [])];

  await bot.sendMessage(
    msg.chat.id,
    `🤖 Bot Status: Online

🎬 Movies in list: ${movies.length}
📍 Branches: 3
🎥 Formats: 2
💺 Seats monitored: 12

⚠️ Live ticket monitoring is not active yet.`
  );
});

// Render website connectivity test (read-only)
bot.onText(/^\/testsite$/, async (msg) => {
  const chatId = msg.chat.id;

  await bot.sendMessage(
    chatId,
    "🔎 Render থেকে Star Cineplex website পরীক্ষা করছি..."
  );

  const targets = [
    "https://starcineplex.com/",
    "https://ticket.cineplexbd.com/"
  ];

  const results = [];

  for (const url of targets) {
    try {
      const response = await fetch(url, {
        method: "GET",
        redirect: "follow",
        headers: {
          accept: "text/html,application/xhtml+xml"
        },
        signal: AbortSignal.timeout(15000)
      });

      const html = await response.text();

      const challenge =
        /cloudflare|cf-challenge|checking your browser|verify you are human/i.test(html);

      const title =
        html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
          ?.replace(/\s+/g, " ")
          .trim();

      results.push(
        `URL: ${url}
HTTP: ${response.status}
Final URL: ${response.url}
Cloudflare challenge: ${challenge ? "YES" : "NO"}
Page title: ${title || "Not detected"}`
      );

    } catch (error) {
      results.push(
        `URL: ${url}
Connection error: ${error.name}: ${error.message}`
      );
    }
  }

  await bot.sendMessage(
    chatId,
    "🧪 Render connectivity test\n\n" +
    results.join("\n\n") +
    "\n\nএটি শুধু connection test। Seat monitoring এখনো চালু হয়নি।"
  );
});

bot.on("polling_error", (error) => {
  console.error("Telegram polling error:", error.message);
});

console.log("Siam Cineplex Alert Bot is running!");
