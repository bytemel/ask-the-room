// POST { slug, body, name }: ask a question. In a pre-moderated room it waits for the moderator.
import { db, migrate, allow } from "../lib/db.js";
import { json, readJson, route, fail } from "../lib/http.js";
import { questionInput } from "../lib/core.js";

export const POST = route(async (request) => {
  await migrate();
  const body = await readJson(request, 4096);
  const slug = String(body.slug || "");
  const q = questionInput(body);
  // Conference wifi puts a whole hall behind one address, so the limit is per room and generous.
  if (!(await allow(request, `ask:${slug}`, 20, 10))) throw fail(429, "Lots of questions from this network. Give it a minute.");
  const sql = db();
  const [room] = await sql`select id, open, premod from ask_the_room.rooms where slug = ${slug}`;
  if (!room) throw fail(404, "No room here.");
  if (!room.open) throw fail(409, "Questions are closed for this session.");
  const [count] = await sql`select count(*)::int as n from ask_the_room.questions where room_id = ${room.id}`;
  if (count.n >= 500) throw fail(409, "This room is full.");
  const [row] = await sql`
    insert into ask_the_room.questions (room_id, body, name, status)
    values (${room.id}, ${q.body}, ${q.name}, ${room.premod ? "pending" : "live"}) returning id, status`;
  return json({ ok: true, id: Number(row.id), status: row.status }, 201);
});
