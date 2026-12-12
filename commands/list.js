// list command. Delete this file to disable it.
export default function registerCommand(ctx) {
  const { bot, DEFAULTS, watches } = ctx;
  bot.onText(/^\/list(?:@\w+)?$/i, async msg => {
  const config = watches[String(msg.chat.id)];
  if (!config || (!config.all && !(config.movies || []).length)) {
    return bot.sendMessage(msg.chat.id, "তোমার monitoring list এখন খালি। /watch পাঠিয়ে শুরু করো।");
  }
  if (config.all) {
    return bot.sendMessage(msg.chat.id, "🎬 Monitoring: সব listed movies\n📍 " + (config.branches || DEFAULTS.branches).join(", ") +
      "\n🎥 " + (config.formats || DEFAULTS.formats).join(", ") + "\n💺 " + (config.seats || DEFAULTS.seats).join(", "));
  }
  await bot.sendMessage(msg.chat.id, "🎬 Your Monitoring List:\n\n" +
    config.movies.map((movie, index) => (index + 1) + ". " + movie).join("\n"));
});
}
