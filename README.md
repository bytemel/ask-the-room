# Ask the Room

![The audience page: ask a question, vote, sort and share the room on WhatsApp](docs/screenshot.png)

Live Q&A for panels, firesides and town halls. The audience asks from their phones and votes questions up, the moderator keeps it clean, and the big screen shows what to answer next.

**Live demo:** [join the demo panel](https://ask-the-room.vercel.app/r/demo), open the [screen view](https://ask-the-room.vercel.app/p/demo) in another tab, and [moderate it](https://ask-the-room.vercel.app/m/demo#key=demo) (the demo's moderator key is public; it resets every day).

## The problem it fixes

At a panel, the mic goes to whoever stands up first, and that is rarely the question the room wanted. Paper cards get lost. Slido works but is paid for anything serious, and every attendee meets a sign-up wall or an app prompt. In Kenyan event halls, wifi is shared by everyone and data is someone's own money, so the page has to be light.

## What it does

- **Audience** (`/r/<room>`): ask, optionally with a name; your question shows in the list at once; vote questions up or take your vote back; sort by top or newest; share the room on WhatsApp. No account, no app.
- **Moderator** (`/m/<room>#key=...`): put a question on screen, mark it answered, hide off-topic ones and bring them back. Two switches show their state: "Taking questions" and "Approve before showing". Send the audience link on WhatsApp, and download every question as a CSV (votes, status, time) after the event for the speakers or sponsors.
- **Screen** (`/p/<room>`): for the projector. The question being answered in large type, the next ones by votes, and a QR code with the join link.

## The parts worth reading

- **One vote per browser, enforced by Postgres.** `votes` has a primary key on (question, voter). A single SQL statement removes the vote if it exists, otherwise inserts it, and moves the counter by the same amount, so the counter never drifts from the votes table. Tested live: three taps at the same moment left the count consistent. The voter id is random, kept in the browser and stored hashed; clearing the browser gives a new one, which is the honest limit of a Q&A without logins.
- **300 phones, one database read every 2 seconds.** The public question list is cached at Vercel's edge for 2 seconds (`s-maxage=2, stale-while-revalidate=4`). Every phone polls every 4 seconds while the tab is visible, but they share cached copies. Moderator calls are never cached.
- **Conference wifi.** A whole hall can sit behind one IP, so rate limits are per room and generous (20 questions per 10 minutes per network).
- **Link previews that name the session.** `/r/`, `/p/` and `/m/` pages are served by `api/page.js` with the session's name in the title and the WhatsApp preview (one read-only query, cached for 5 minutes).
- **No sign-up for organisers either.** Starting a room returns a moderator link with a private key in the URL fragment. Only the key's SHA-256 is stored, and fragments never reach server logs.

## Stack

- Static HTML, CSS and vanilla JS in `public/` (QR codes: vendored [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4, MIT)
- Vercel Functions (Web `Request`/`Response`) in `api/`
- [Neon](https://neon.tech) serverless Postgres over HTTP (`@neondatabase/serverless`, the only dependency)

The app creates its tables on the first request (`lib/db.js`) in an `ask_the_room` schema; `schema.sql` holds the same SQL for reading. Rooms are deleted after 60 days.

## Run your own

1. Fork, then import the repo on Vercel.
2. Add Neon from the Vercel Marketplace (Storage tab). It sets `DATABASE_URL`.
3. Deploy, open `/`, start a room.

Locally: `npm install`, `vercel env pull`, `vercel dev`. Tests: `npm test`.

MIT licence. Built by [Timothy Mwangi](https://timmwangi.com).
