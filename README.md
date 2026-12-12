# Siam Cineplex Alert Bot

Telegram bot for monitoring Star Cineplex movie schedules, ticket-sale status and selected seat availability. It sends Telegram notifications to chats that subscribe with `/watch`.

## Requirements

- Node.js 20+
- Telegram bot token created with Telegram's BotFather
- GitHub repository connected to Render (recommended)

## Configure environment variables

In Render → your Web Service → Environment, add:

| Name | Required | Default | Purpose |
|---|---:|---|---|
| `BOT_TOKEN` | Yes | — | Telegram bot token. Keep it private. |
| `POLL_INTERVAL_MS` | No | `2000` | Delay between completed scans, minimum 2000 ms. |
| `DATA_DIR` | No | `./data` | Folder for persistent JSON state. |
| `PORT` | No | Render-provided | HTTP health-check port. |

For local use, copy `.env.example` to `.env` and enter your own token. Never commit `.env` or share the token.

## Deploy on Render

1. Create a **Web Service** from this repository, branch `main`.
2. Build command: `npm install`.
3. Start command: `npm start`.
4. Add `BOT_TOKEN` in Render Environment settings.
5. Deploy the latest commit and inspect Render Logs.
6. The logs should show the health server listening and the command modules being loaded.

Only one running instance should poll Telegram using a given bot token. A duplicate instance can cause Telegram `409 Conflict` errors.

### Persistent storage

The bot saves:
- `watches.json`: per-chat movie, branch, format, seat and alert preferences.
- `seat-state.json`: known show and seat states used for transition detection.
- `alert-history.json`: latest sent alerts.

To preserve these files through Render restarts/replacements, attach a persistent disk and set `DATA_DIR` to its mount path (for example `/var/data`). Without a persistent disk, local files may be lost when the service is replaced.

## Run locally (Windows)

1. Install Node.js 20 or newer.
2. Clone this repository and open the project folder in PowerShell.
3. Run `npm install`.
4. Copy `.env.example` to `.env`.
5. Put your Telegram token in `.env`.
6. Run `npm start`.

Do not upload `.env` to GitHub.

## Telegram commands

| Command | Description |
|---|---|
| `/start` | Start/help message |
| `/help` | List commands |
| `/movies` | Show movie catalogue |
| `/watch` | Select a movie to monitor |
| `/watch Movie Name` | Monitor one movie |
| `/watch all` | Monitor all catalogue movies |
| `/list` | Show monitored movies |
| `/stop` | Stop all monitoring for this chat |
| `/stop Movie Name` | Stop one movie |
| `/history`, `/history 20` | Show recent alert history |
| `/dashboard` | Show monitoring and alert summary |
| `/settings` | Show this chat's settings |
| `/alerts seat on` / `off` | Enable/disable seat alerts |
| `/alerts sale on` / `off` | Enable/disable ticket-sale alerts |
| `/alerts show on` / `off` | Enable/disable new-showtime alerts |
| `/branch all` or `/branch <branch>` | Configure branch filter |
| `/format all`, `/format 2D`, `/format 3D` | Configure format filter |
| `/price` | Find cheapest matching future show price |
| `/uptime` | Show current process uptime |
| `/status` | Show bot/monitoring status |
| `/testsite` | Test API and seat-availability access |

The `/watch` flow displays inline buttons for selecting the target seats.

## API reference used by the bot

API base: `https://api.kichole.com`

| Data | HTTP endpoint |
|---|---|
| Active movie catalogue | `GET /catalog/api/movies?listing=active&orgId=0ab00001-0000-0000-0000-000000000001` |
| Show schedule | `GET /inventory/api/shows` |
| Show detail and ticket pricing | `GET /inventory/api/shows/{showId}` |
| Seat availability and sale flags | `GET /inventory/api/shows/{showId}/availability` |

The bot reads JSON responses. The provider controls these endpoints and may change availability, fields, access rules or response formats; API behaviour is not guaranteed by this repository.

### Branch identifiers

| Branch | Venue ID |
|---|---|
| Bashundhara City | `8be12859-1385-45b6-89da-46ab8154ea3d` |
| Shimanto Shambhar | `9dfeb55a-5db5-48a1-b54b-312b94be94b6` |
| Centrepoint Uttara | `1ab63a71-af64-444f-85aa-d682bfd2609c` |

## Monitoring and alert logic

- Scans future shows for the supported branches and 2D/3D formats.
- Default scan delay is 2 seconds after each completed scan; scans do not overlap.
- A failed full scan causes a 30-second backoff. API requests also retry transient errors.
- Movie data is cached for five minutes; show details are cached for up to six hours.
- Seat alerts are generated when a monitored target seat changes to available.
- New-showtime alerts are generated when a new eligible show is detected after the initial baseline.
- Ticket-sale alerts repeat on every scan while the API reports online sales open. This is intentionally frequent and can send many messages.
- Notifications are sent through Telegram only. The bot does not book tickets, make payments or place voice/phone calls.
- Prices and availability are only as accurate as the provider API response.

## Modular command system

Every Telegram handler is in its own JavaScript file inside `commands/`. The root `index.js` contains API access, scanning, storage, health server and module loader.

To disable a command, delete its matching file under `commands/` and commit the deletion. The loader skips missing modules and continues loading the others.

To add a command:
1. Create `commands/name.js`.
2. Export a default function accepting the shared `ctx` object.
3. Register the Telegram handler inside that function.
4. Add `"name"` to the module-name array in `index.js`.

See [commands/README.md](commands/README.md) for the module list and structure.

## Troubleshooting

- **Bot fails at startup:** check Render Logs and verify `BOT_TOKEN` is set correctly.
- **Telegram 409 Conflict:** stop duplicate Render services or local processes using the same token.
- **No alerts:** subscribe with `/watch`, then inspect `/status`, `/dashboard`, filters and `/testsite`.
- **API errors:** the provider may be unavailable, rate-limiting requests or changing its API. The bot retries and backs off.
- **Preferences disappear after redeploy:** configure a persistent disk and set `DATA_DIR` to its mount path.

## Security

Never commit Telegram tokens, passwords, private credentials, or personal chat data. If a token is exposed, revoke it with BotFather and configure the replacement in Render.
