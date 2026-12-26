# Kotha — Random Stranger Text Chat

Kotha is an independent live 1-to-1 anonymous text-chat app. This folder contains the UI (`index.html`) and its Node.js + Express + Socket.IO matchmaking/message relay server. It is kept separate from the existing Cineplex Telegram alert bot.

## Run locally

```bash
npm install
npm start
```

Then open `http://localhost:3000`. Server health check: `http://localhost:3000/health`.

## Deploy on Render

Create a **new Web Service** from the GitHub repository. Set:
- **Root Directory:** `Kotha-Chat`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Runtime:** Node 20 or newer

Deploy, then open the service URL. Socket.IO client is served by the app itself; no separate socket URL is needed.

## Included live features

- Live anonymous queue and room/language/region/age-group matching
- 1-to-1 text relay; partner disconnect and skip handling
- Report-and-disconnect event
- Existing UI moderation checks, Safe Mode and local 24-hour strike/ban UX
- Health endpoint and live server online count

## Important limitations before public launch

- Current matchmaking queue, pairings and reports are in-memory; a server restart clears them. Reports currently end the chat but are not stored in a persistent moderator dashboard.
- Browser-side Safe Mode/strike counter can be bypassed. Add server-side moderation, durable report review, rate limiting, anti-bot protections and server-enforced bans before public launch.
- No account identity or age verification is included. Do not present this as a verified 18+ service; define and enforce a clear age policy before opening it publicly.
- Friend requests, voice notes and mini-games are UI-side features and are not synced to the other stranger in this version. Live stranger chat is text-only.
- Use HTTPS (Render provides it) and add a privacy notice, terms, retention policy and abuse-response process before collecting real users.

## Existing Alert Bot

The original Cineplex Telegram alert bot remains at the repository root so its current Render deployment is not broken by moving files. Kotha runs independently with `Root Directory: Kotha-Chat`. The repository rename to `Light-Bot` can be done in GitHub Settings → General → Repository name; no source code change is needed for the rename.
