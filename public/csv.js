// The questions as a CSV for after the event: speakers and sponsors ask for this.
// Pure (no DOM), so it is tested with node --test.
const cell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // a spreadsheet must never run a question as a formula
  return `"${s.replace(/"/g, '""')}"`;
};
const STATUS = { live: "waiting", pending: "waiting for approval", answered: "answered", hidden: "hidden" };

export function questionsCsv(questions) {
  const head = ["question", "name", "votes", "status", "asked at"];
  const rows = [...questions]
    .sort((a, b) => b.votes - a.votes || new Date(a.at) - new Date(b.at))
    .map((q) => [q.body, q.name || "Anonymous", q.votes, STATUS[q.status] || q.status, q.at]);
  return "﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

export const fileName = (title) => `${String(title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "room"}-questions.csv`;
