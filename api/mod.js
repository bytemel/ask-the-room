// The moderator. GET ?slug=: every question, including pending and hidden.
// POST { slug, id?, action }: approve, answer, hide, restore, pin, unpin a question,
// or open, close, premod_on, premod_off the room. Both need the key in x-manage-key.
import { db, migrate, hash } from "../lib/db.js";
import { json, readJson, route, fail } from "../lib/http.js";
import { ACTIONS, ROOM_ACTIONS } from "../lib/core.js";
import { pub, ensureDemo } from "./rooms.js";

async function managed(sql, slug, key) {
  if (!key) throw fail(401, "Open this from your moderator link.");
  if (slug === "demo") await ensureDemo(sql);
  const [room] = await sql`select id, slug, title, open, premod, is_demo, key_hash from ask_the_room.rooms where slug = ${String(slug || "")}`;
  if (!room || hash(key) !== room.key_hash) throw fail(403, "That moderator link is not valid for this room.");
  return room;
}

export const GET = route(async (request) => {
  await migrate();
  const sql = db();
  const room = await managed(sql, new URL(request.url).searchParams.get("slug"), request.headers.get("x-manage-key"));
  const rows = await sql`select id, body, name, votes, status, pinned, created_at from ask_the_room.questions where room_id = ${room.id} order by created_at desc limit 500`;
  return json({ ok: true, room: { slug: room.slug, title: room.title, open: room.open, premod: room.premod, demo: room.is_demo }, questions: rows.map(pub) });
});

export const POST = route(async (request) => {
  await migrate();
  const body = await readJson(request, 1024);
  const sql = db();
  const room = await managed(sql, body.slug, request.headers.get("x-manage-key"));
  const action = String(body.action || "");
  if (Object.hasOwn(ROOM_ACTIONS, action)) {
    const a = ROOM_ACTIONS[action];
    await sql`update ask_the_room.rooms set open = coalesce(${a.open ?? null}::boolean, open), premod = coalesce(${a.premod ?? null}::boolean, premod) where id = ${room.id}`;
    return json({ ok: true });
  }
  if (!Object.hasOwn(ACTIONS, action)) throw fail(400, "Unknown action.");
  const id = Number(body.id);
  if (!Number.isSafeInteger(id)) throw fail(400, "Pick a question.");
  const a = ACTIONS[action];
  const queries = [];
  // One question on screen at a time: pinning one unpins the rest.
  if (a.pinned === true) queries.push(sql`update ask_the_room.questions set pinned = false where room_id = ${room.id} and pinned`);
  queries.push(sql`
    update ask_the_room.questions
    set status = coalesce(${a.status ?? null}, status), pinned = coalesce(${a.pinned ?? null}::boolean, pinned)
    where id = ${id} and room_id = ${room.id} returning id`);
  const results = await sql.transaction(queries);
  if (!results.at(-1).length) throw fail(404, "That question is gone.");
  return json({ ok: true });
});
