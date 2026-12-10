import { test } from "node:test";
import assert from "node:assert/strict";
import { questionsCsv, fileName } from "../public/csv.js";

test("the questions CSV is ordered by votes and safe to open in a spreadsheet", () => {
  const csv = questionsCsv([
    { body: "Second?", name: "", votes: 2, status: "answered", at: "2026-12-10T10:00:00.000Z" },
    { body: '=HYPERLINK("x") and "quotes"', name: "Ann", votes: 9, status: "live", at: "2026-12-10T09:00:00.000Z" },
    { body: "Waiting one", name: "Bo", votes: 0, status: "pending", at: "2026-12-10T11:00:00.000Z" },
  ]);
  assert.ok(csv.startsWith("﻿"), "starts with a BOM so Excel reads UTF-8");
  const lines = csv.slice(1).split("\r\n");
  assert.equal(lines[0], '"question","name","votes","status","asked at"');
  assert.equal(lines[1], '"\'=HYPERLINK(""x"") and ""quotes""","Ann","9","waiting","2026-12-10T09:00:00.000Z"');
  assert.equal(lines[2], '"Second?","Anonymous","2","answered","2026-12-10T10:00:00.000Z"');
  assert.equal(lines[3], '"Waiting one","Bo","0","waiting for approval","2026-12-10T11:00:00.000Z"');
});

test("the file is named after the session", () => {
  assert.equal(fileName("Fireside chat: building in Nairobi!"), "fireside-chat-building-in-nairobi-questions.csv");
  assert.equal(fileName("!!!"), "room-questions.csv");
});
