// POST { slug, questionId, voter }: toggle one vote. voter is a random id this browser keeps.
// The votes table's primary key (question, voter) makes a second vote from the same browser impossible;
// clearing the browser gets a new id, which is the honest limit of a no-login Q&A.
import { db, migrate, allow, hash } from "../lib/db.js";
import { json, readJson, route, fail } from "../lib/http.js";

export const POST = route(async (request) => {
  await migrate();
  const body = await readJson(request, 1024);
  const id = Number(body.questionId);
  const voter = String(body.voter || "");
  if (!Number.isSafeInteger(id) || !/^[A-Za-z0-9_-]{16,64}$/.test(voter)) throw fail(400, "Bad vote.");
  if (!(await allow(request, `vote:${body.slug}`, 300, 10))) throw fail(429, "Lots of votes from this network. Give it a minute.");
  const sql = db();
  const [q] = await sql`
    select q.id from ask_the_room.questions q join ask_the_room.rooms r on r.id = q.room_id
    where q.id = ${id} and r.slug = ${String(body.slug || "")} and q.status = 'live' and r.open`;
  if (!q) throw fail(409, "Voting is closed for that question.");
  const v = hash(`voter:${voter}`).slice(0, 40);
  // One statement: remove the vote if it exists, otherwise add it, and move the counter to match.
  const [row] = await sql`
    with del as (
      delete from ask_the_room.votes where question_id = ${id} and voter = ${v} returning 1
    ), ins as (
      insert into ask_the_room.votes (question_id, voter)
      select ${id}, ${v} where not exists (select 1 from del)
      on conflict do nothing returning 1
    )
    update ask_the_room.questions
    set votes = greatest(0, votes + (select count(*) from ins) - (select count(*) from del))
    where id = ${id}
    returning votes, (select count(*) from ins) > 0 as voted`;
  return json({ ok: true, votes: row.votes, voted: row.voted });
});
