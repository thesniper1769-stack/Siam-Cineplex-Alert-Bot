# Kotha — Random Stranger Text Chat

Kotha UI prototype plus a basic Node.js/Socket.IO anonymous queue-and-message backend.

## Run
`npm install` then `npm start`; open http://localhost:3000. Health endpoint: /health.

## Render
Create a separate Render Web Service from this repo, Root Directory `Kotha-Chat`, Build `npm install`, Start `npm start`, Node 20+.

## Important
The uploaded HTML is a UI prototype with simulated persona replies. The Socket.IO matchmaking and message-relay backend is implemented, but the existing HTML chat handlers must still be wired to the socket events before real strangers can chat from the page. Do not market it as fully live yet.

Production checklist: persistent moderation/report review, rate limiting, abuse prevention, ban storage, privacy/terms/age policy/data retention, and restrict ALLOWED_ORIGIN (initial default * is permissive).