// POST: create a room and get its private moderator key.
// GET ?slug=: the public question list. The CDN caches it for 2 seconds, so 300 phones refreshing
// every few seconds cost about one database read every 2 seconds, not 300.
import { db, migrate, allow, hash } from "../lib/db.js";
import { json, readJson, route, fail } from "../lib/http.js";
import { newSlug, newKey, roomInput, publicOrder, DEMO } from "../lib/core.js";

export const POST = route(async (request) => {
  await migrate();
  if (!(await allow(request, "room", 5, 60))) throw fail(429, "That is a lot of rooms. Try again in an hour.");
  const input = roomInput(await readJson(request));
  const sql = db();
  await sql`delete from ask_the_room.rooms where not is_demo and created_at < now() - interval '60 days'`;
  const slug = newSlug();
  const key = newKey();
  await sql`insert into ask_the_room.rooms (slug, title, key_hash, premod) values (${slug}, ${input.title}, ${hash(key)}, ${input.premod})`;
  return json({ ok: true, slug, key }, 201);
});

export const GET = route(async (request) => {
  await migrate();
  const slug = new URL(request.url).searchParams.get("slug") || "";
  if (!/^[a-z0-9]{3,16}$/.test(slug)) throw fail(404, "No room here.");
  const sql = db();
  if (slug === "demo") await ensureDemo(sql);
  const [room] = await sql`select id, slug, title, open, premod, is_demo from ask_the_room.rooms where slug = ${slug}`;
  if (!room) throw fail(404, "No room here. Check the link.");
  const rows = await sql`
    select id, body, name, votes, status, pinned, created_at from ask_the_room.questions
    where room_id = ${room.id} and status in ('live', 'answered') order by created_at limit 500`;
  return json(
    { ok: true, room: { slug: room.slug, title: room.title, open: room.open, premod: room.premod, demo: room.is_demo }, questions: publicOrder(rows).map(pub) },
    200,
    { "cache-control": "public, max-age=0, s-maxage=2, stale-while-revalidate=4" },
  );
});

export const pub = (q) => ({ id: Number(q.id), body: q.body, name: q.name, votes: q.votes, status: q.status, pinned: q.pinned, at: new Date(q.created_at).toISOString() });

// The demo room starts over once a day, with sample questions and vote counts.
// Its moderator key is "demo", printed on the page, so anyone can try moderating.
export async function ensureDemo(sql) {
  const [r] = await sql`select id, created_at from ask_the_room.rooms where slug = 'demo'`;
  if (r && new Date(r.created_at) > new Date(Date.now() - 86400e3)) return r.id;
  if (r) await sql`delete from ask_the_room.rooms where id = ${r.id}`;
  const [room] = await sql`
    insert into ask_the_room.rooms (slug, title, key_hash, is_demo) values ('demo', ${DEMO.title}, ${hash("demo")}, true)
    on conflict (slug) do nothing returning id`;
  if (!room) return null;
  const rows = DEMO.questions.map(([body, name, votes], i) => ({ body, name, votes, mins: 40 - i * 5 }));
  await sql`
    insert into ask_the_room.questions (room_id, body, name, votes, seeded, pinned, created_at)
    select ${room.id}, x.body, x.name, x.votes, true, x.mins = 40, now() - make_interval(mins => x.mins)
    from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as x(body text, name text, votes int, mins int)`;
  return room.id;
}
