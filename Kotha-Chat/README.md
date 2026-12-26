# Kotha — Random Stranger Text Chat

This folder is reserved for the Kotha chat app, separate from the Star Cineplex alert bot.

Current source upload in this chat is a single HTML prototype. Features shown include random 1-on-1 pairing UI, themed rooms, language/region/age filters, interests, safe-mode strikes, mini-games, voice-note UI, mutual-friend UI, vibe badges, reporting and skipping.

**Note:** A standalone HTML interface does not provide live stranger matching, chat transport, persistent moderation, or user presence. Those require a server/backend (for example Node.js + WebSocket/Socket.IO) before deploying as a real multi-user service.

Keep Kotha's dependencies, server code, environment variables, and deployment settings inside this folder; do not modify the Alert-Bot project when working on Kotha.
