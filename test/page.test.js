import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withMeta, metaFor, pageTarget } from "../lib/page.js";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

test("a room link gets the session's name in its title, preview and heading", () => {
  const out = withMeta(html, metaFor("r", "abc123", { title: "Fireside: building in Nairobi" }));
  assert.match(out, /<title>Fireside: building in Nairobi \| Ask the Room<\/title>/);
  assert.match(out, /<meta property="og:title" content="Fireside: building in Nairobi \| Ask the Room">/);
  assert.match(out, /<meta property="og:description" content="Ask your question for Fireside: building in Nairobi/);
  assert.match(out, /<meta property="og:url" content="https:\/\/ask-the-room.vercel.app\/r\/abc123">/);
  assert.match(out, /<link rel="canonical" href="https:\/\/ask-the-room.vercel.app\/r\/abc123">/);
  assert.match(out, /<h1 id="title">Fireside: building in Nairobi<\/h1>/);
  assert.doesNotMatch(out, /noindex/);
});

test("moderator and screen pages stay out of search", () => {
  assert.match(withMeta(html, metaFor("m", "abc123", { title: "X" })), /<title>Moderate: X<\/title>[\s\S]*noindex/);
  assert.match(withMeta(html, metaFor("p", "abc123", { title: "X" })), /noindex/);
});

test("session names are escaped and never read as replacement patterns", () => {
  const out = withMeta(html, metaFor("r", "abc123", { title: `<img src=x onerror=alert(1)> "$1" $&` }));
  assert.ok(!out.includes("<img src=x"));
  assert.match(out, /<title>&lt;img src=x onerror=alert\(1\)&gt; &quot;\$1&quot; \$&amp; \| Ask the Room<\/title>/);
});

test("the page and slug come from the rewrite query or the path", () => {
  const v = ["r", "p", "m"];
  assert.deepEqual(pageTarget("https://x.app/api/page?view=p&slug=Demo", v), { view: "p", slug: "demo" });
  assert.deepEqual(pageTarget("https://x.app/m/demo", v), { view: "m", slug: "demo" });
  assert.equal(pageTarget("https://x.app/api/page?view=a&slug=demo", v), null);
  assert.equal(pageTarget("https://x.app/api/page?view=r&slug=a%20b", v), null);
});
