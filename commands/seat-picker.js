// Seat picker callback handler. Remove this file to disable interactive seat selection.
export default function registerCommand(ctx) {
  const { bot, watches, DEFAULTS, WATCHES_FILE, saveJson } = ctx;
  bot.on("callback_query", async query => {
  const parts = String(query.data || "")
}
