// Pure rules for rooms and questions. No database here, so the tests run offline.
import { randomBytes } from "node:crypto";

export class InputError extends Error {
  constructor(message) { super(message); this.status = 400; }
}

export const newSlug = () => randomBytes(6).toString("base64url").replace(/[-_]/g, "x").toLowerCase();
export const newKey = () => randomBytes(24).toString("base64url");

const clean = (v) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();

export function roomInput(body) {
  const title = clean(body.title);
  if (!title) throw new InputError("Name the session.");
  if (title.length > 90) throw new InputError("Keep the name under 90 characters.");
  return { title, premod: body.premod === true };
}

export function questionInput(body) {
  const text = clean(body.body);
  if (text.length < 5) throw new InputError("Write a question of at least a few words.");
  if (text.length > 280) throw new InputError("Keep the question under 280 characters.");
  const name = clean(body.name).slice(0, 40);
  return { body: text, name };
}

// What the room shows, in order: the pinned question, then live ones by votes (older first on a tie),
// then answered ones. Hidden and pending questions never reach the public list.
export function publicOrder(questions) {
  const rank = (q) => (q.pinned ? 0 : q.status === "live" ? 1 : 2);
  return questions
    .filter((q) => q.status === "live" || q.status === "answered")
    .sort((a, b) => rank(a) - rank(b) || b.votes - a.votes || new Date(a.created_at) - new Date(b.created_at));
}

export const ACTIONS = {
  approve: { status: "live" },
  answer: { status: "answered", pinned: false },
  hide: { status: "hidden", pinned: false },
  restore: { status: "live" },
  pin: { status: "live", pinned: true },
  unpin: { pinned: false },
};
export const ROOM_ACTIONS = { close: { open: false }, open: { open: true }, premod_on: { premod: true }, premod_off: { premod: false } };

export const DEMO = {
  title: "Demo Hub panel: raising your first round in Kenya",
  questions: [
    ["How much traction do local angels expect before a pre-seed cheque?", "Wanjiru", 14],
    ["Should we incorporate in Delaware or stay a Kenyan company for now?", "", 11],
    ["What is a fair valuation range for pre-revenue startups here?", "Otieno", 9],
    ["How do you find investors who understand M-Pesa based businesses?", "", 6],
    ["Is a SAFE common in Kenya or do investors prefer equity?", "Amina", 5],
    ["Grants or equity first for a hardware startup?", "", 3],
    ["What made you say no to a founder you liked?", "Kevin", 2],
  ],
};
