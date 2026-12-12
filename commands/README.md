# Command modules

Every Telegram command is isolated in its own file in this folder.

- `start.js` — /start
- `help.js` — /help
- `movies.js` — /movies
- `watch.js` — /watch and interactive seat picker keyboard
- `list.js` — /list
- `stop.js` — /stop
- `history.js` — /history
- `dashboard.js` — /dashboard
- `settings.js` — /settings
- `alerts.js` — /alerts
- `branch.js` — /branch
- `format.js` — /format
- `price.js` — /price
- `uptime.js` — /uptime
- `status.js` — /status
- `testsite.js` — /testsite
- `seat-picker.js` — inline seat-selection callback handler

## Disable a command

Delete only its matching file and commit the deletion. The main app loads command files optionally, so a missing module is skipped without stopping the bot.

## Add a command

Create a new `name.js` file that exports a default function accepting `ctx`, register the Telegram handler inside it, then add `name` to the module-name list in `index.js`.

The shared context exposes the bot, configuration, storage, API helpers, and monitoring state. Keep command-specific logic in this folder; keep monitoring/API lifecycle logic in the root `index.js`.
