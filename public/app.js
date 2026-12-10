// Ask the Room front end. Four views from one page:
// home (/), audience (/r/slug), moderator (/m/slug#key=...), screen (/p/slug).
import qrcode from "./vendor/qrcode.mjs";
import { questionsCsv, fileName } from "./csv.js";

const $ = (id) => document.getElementById(id);
const path = location.pathname.split("/").filter(Boolean);
const view = { r: "room", m: "mod", p: "screen" }[path[0]] || "home";
const slug = (path[1] || "").toLowerCase();
const key = view === "mod" ? new URLSearchParams(location.hash.slice(1)).get("key") || "" : "";
const SVG = "http://www.w3.org/2000/svg";
const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3l5 6H9.5v4h-3V9H3z" fill="currentColor"/></svg>';
const POLL = { room: 4000, mod: 3000, screen: 3000 };

// This browser's voter id and its votes. Kept locally; the server only sees a hash of the id.
const store = {
  get(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: votes still count, just not remembered */ } },
};
let voter = store.get("ask-the-room:voter", "");
if (!voter) {
  voter = [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(16).padStart(2, "0")).join("");
  store.set("ask-the-room:voter", voter);
}
const votedKey = `ask-the-room:voted:${slug}`;
const mineKey = `ask-the-room:mine:${slug}`;
let voted = new Set(store.get(votedKey, []));
let questions = [];
let room = null;
let tab = "live";
let sort = "top";
// Questions this browser just sent, shown at once instead of after the next poll (dropped after 30 seconds).
const sent = new Map();
const wa = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
const roomUrl = () => `${location.origin}/r/${slug}`;
// Until the room loads, the landing copy must not sit above someone's session.
if (view !== "home") $("lead").textContent = "";

function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k != null && k !== false));
  return node;
}
function status(message, kind = "") {
  $("status").hidden = !message;
  $("status").textContent = message || "";
  $("status").className = `notice ${kind}`;
}
async function api(url, { method = "GET", body } = {}) {
  const headers = { "content-type": "application/json" };
  if (key) headers["x-manage-key"] = key;
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({ ok: false, message: "The server did not answer properly." }));
  if (!res.ok || data.ok === false) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}
const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`;
};

function qrSvg(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  const svg = document.createElementNS(SVG, "svg");
  for (const [k, v] of Object.entries({ viewBox: `-2 -2 ${n + 4} ${n + 4}`, role: "img", "aria-label": `QR code for ${text}`, "shape-rendering": "crispEdges" })) svg.setAttribute(k, v);
  const p = document.createElementNS(SVG, "path");
  p.setAttribute("d", d);
  p.setAttribute("fill", "#000");
  svg.append(p);
  return svg;
}

// Audience
function renderRoom() {
  $("title").textContent = room.title;
  $("lead").textContent = room.demo ? "The demo panel. Vote, ask, then open the screen view in another tab. It resets every day." : room.premod ? "Ask a question or vote up the ones you want answered. The moderator approves questions before they show." : "Ask a question or vote up the ones you want answered.";
  document.title = `${room.title} | Ask the Room`;
  $("closed").hidden = room.open;
  $("ask").querySelector("[type=submit]").disabled = !room.open;
  const mine = new Set(store.get(mineKey, []));
  for (const b of document.querySelectorAll("[data-sort]")) b.setAttribute("aria-pressed", String(b.dataset.sort === sort));
  $("room-wa").href = wa(`Ask your questions for ${room.title} and vote on the ones you want answered: ${roomUrl()}`);
  const list = sort === "new" ? [...questions].sort((a, b) => new Date(b.at) - new Date(a.at)) : questions;
  $("qs").replaceChildren(...(list.length ? list.map((q) => {
    const on = voted.has(q.id);
    const btn = el("button", { className: "vote", type: "button", disabled: q.status !== "live" || !room.open, ariaPressed: String(on), ariaLabel: `${on ? "Remove your vote" : "Vote up"}: ${q.votes} ${q.votes === 1 ? "vote" : "votes"}` });
    btn.innerHTML = ARROW; // static icon
    btn.append(String(q.votes));
    btn.addEventListener("click", () => vote(q, btn));
    return el("li", { className: `q${q.status === "answered" ? " answered" : ""}` }, btn,
      el("div", {}, el("p", { className: "q-body", textContent: q.body }),
        el("div", { className: "q-meta" },
          q.pinned ? el("span", {}, el("span", { className: "pin-dot", ariaHidden: "true" }), " On screen now") : null,
          q.status === "answered" ? el("span", { className: "badge", textContent: "Answered" }) : null,
          el("span", { textContent: q.name || "Anonymous" }), el("span", { textContent: ago(q.at) }),
          mine.has(q.id) ? el("span", { className: "badge badge-accent", textContent: "Yours" }) : null)));
  }) : [el("li", { className: "empty", textContent: "No questions yet. Be the first." })]));
}

async function vote(q, btn) {
  btn.disabled = true;
  try {
    const r = await api("/api/vote", { method: "POST", body: { slug, questionId: q.id, voter } });
    q.votes = r.votes;
    if (r.voted) voted.add(q.id); else voted.delete(q.id);
    store.set(votedKey, [...voted]);
    renderRoom();
  } catch (e) {
    status(e.message, "notice-alert");
    btn.disabled = false;
  }
}

// Moderator
const TABS = [["live", "Live"], ["pending", "Waiting"], ["answered", "Answered"], ["hidden", "Hidden"]];
function renderMod() {
  $("title").textContent = room.title;
  $("lead").textContent = room.demo ? "Moderating the demo. Anyone can do this here; in your own room only your link can." : "Moderator view. Pin the question being answered: it shows big on the screen view.";
  document.title = `Moderate: ${room.title}`;
  $("aud-wa").href = wa(`Ask your questions for ${room.title} and vote on the ones you want answered: ${roomUrl()}`);
  // Switches that show their state: on means the room takes questions, or questions wait for approval.
  const toggle = (label, on, offAction, onAction) => el("button", { className: "switch", type: "button", ariaPressed: String(on), onclick: () => act(null, on ? offAction : onAction) },
    el("span", { className: "switch-track", ariaHidden: "true" }), el("span", { textContent: label }), el("span", { className: "switch-state", ariaHidden: "true", textContent: on ? "On" : "Off" }));
  $("room-actions").replaceChildren(
    toggle("Taking questions", room.open, "close", "open"),
    toggle("Approve before showing", room.premod, "premod_off", "premod_on"));
  const counts = Object.fromEntries(TABS.map(([t]) => [t, questions.filter((q) => q.status === t).length]));
  $("tabs").replaceChildren(...TABS.filter(([t]) => t !== "pending" || room.premod || counts.pending).map(([t, label]) => el("button", { type: "button", role: "tab", ariaSelected: String(tab === t), textContent: `${label} (${counts[t]})`, onclick: () => { tab = t; renderMod(); } })));
  const list = questions.filter((q) => q.status === tab).sort((a, b) => (b.pinned - a.pinned) || b.votes - a.votes || new Date(a.at) - new Date(b.at));
  const b = (label, action, q, primary = false) => el("button", { className: `btn${primary ? " btn-primary" : ""}`, type: "button", textContent: label, onclick: () => act(q.id, action) });
  $("mod-qs").replaceChildren(...(list.length ? list.map((q) => el("li", { className: "q" },
    el("span", { className: "vote", ariaLabel: `${q.votes} votes` }, String(q.votes)),
    el("div", {}, el("p", { className: "q-body", textContent: q.body }),
      el("div", { className: "q-meta" }, q.pinned ? el("span", {}, el("span", { className: "pin-dot", ariaHidden: "true" }), " On screen") : null, el("span", { textContent: q.name || "Anonymous" }), el("span", { textContent: ago(q.at) })),
      el("div", { className: "q-actions" },
        ...(q.status === "pending" ? [b("Approve", "approve", q, true), b("Hide", "hide", q)]
          : q.status === "live" ? [q.pinned ? b("Take off screen", "unpin", q) : b("Put on screen", "pin", q, true), b("Mark answered", "answer", q), b("Hide", "hide", q)]
            : [b("Bring back", "restore", q)]))))) : [el("li", { className: "empty", textContent: "Nothing here." })]));
}

async function act(id, action) {
  try {
    await api("/api/mod", { method: "POST", body: { slug, id, action } });
    await load();
  } catch (e) {
    status(e.message, "notice-alert");
  }
}

// Screen
let qrDrawn = false;
function renderScreen() {
  document.title = room.title;
  $("s-title").textContent = room.title;
  const now = questions.find((q) => q.pinned) || null;
  const next = questions.filter((q) => q.status === "live" && !q.pinned).slice(0, now ? 4 : 5);
  $("s-now").replaceChildren(...(now ? [now.body, el("span", { className: "who", textContent: `${now.name || "Anonymous"}, ${now.votes} ${now.votes === 1 ? "vote" : "votes"}` })] : next.length ? [] : ["Ask your questions now"]));
  $("s-next").replaceChildren(...next.map((q) => el("li", {}, el("span", { className: "n", textContent: `${q.votes}` }), el("span", { textContent: q.body }))));
  $("s-count").textContent = `${questions.filter((q) => q.status === "live").length} questions waiting`;
  if (!qrDrawn) {
    const url = `${location.origin}/r/${slug}`;
    $("s-qr").replaceChildren(qrSvg(url));
    $("s-url").textContent = url.replace(/^https?:\/\//, "");
    qrDrawn = true;
  }
}

async function load() {
  try {
    const data = await api(view === "mod" ? `/api/mod?slug=${encodeURIComponent(slug)}` : `/api/rooms?slug=${encodeURIComponent(slug)}`);
    room = data.room;
    questions = data.questions;
    for (const [id, q] of sent) {
      if (questions.some((x) => x.id === id) || Date.now() - q.sentAt > 30000) sent.delete(id);
      else questions.push(q);
    }
    if (view === "room") renderRoom();
    else if (view === "mod") renderMod();
    else renderScreen();
    if (view !== "screen") status("");
  } catch (e) {
    if (view === "screen") $("s-now").textContent = e.message;
    else status(e.message, "notice-alert");
  }
}

// Poll while the tab is visible. The public list is cached at the edge for 2 seconds.
let timer = null;
function poll() {
  clearTimeout(timer);
  if (document.visibilityState !== "visible") return;
  timer = setTimeout(async () => { await load(); poll(); }, POLL[view]);
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { load(); poll(); } });

document.addEventListener("click", async (e) => {
  const id = e.target.dataset?.copy;
  if (!id) return;
  $(id).select();
  try { await navigator.clipboard.writeText($(id).value); e.target.textContent = "Copied"; } catch { document.execCommand("copy"); }
  setTimeout(() => { e.target.textContent = "Copy"; }, 1500);
});

if (view === "home") {
  $("home").hidden = false;
  $("create").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const data = await api("/api/rooms", { method: "POST", body: { title: f.get("title"), premod: f.get("premod") === "on" } });
      location.assign(`/m/${data.slug}#key=${data.key}`);
    } catch (err) {
      status(err.message, "notice-alert");
    }
  });
} else if (view === "room") {
  $("room").hidden = false;
  for (const b of document.querySelectorAll("[data-sort]")) b.addEventListener("click", () => { sort = b.dataset.sort; renderRoom(); });
  $("q-body").addEventListener("input", () => { $("q-count").textContent = `${280 - $("q-body").value.length} left`; });
  $("ask").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const btn = e.target.querySelector("[type=submit]");
    btn.disabled = true;
    try {
      const r = await api("/api/ask", { method: "POST", body: { slug, body: f.get("body"), name: f.get("name") } });
      store.set(mineKey, [...store.get(mineKey, []), r.id]);
      $("q-body").value = "";
      $("q-count").textContent = "280 left";
      if (r.status === "live") {
        sent.set(r.id, { id: r.id, body: String(f.get("body")).trim(), name: String(f.get("name") || "").trim(), votes: 0, status: "live", pinned: false, at: new Date().toISOString(), sentAt: Date.now() });
        questions.push(sent.get(r.id));
        renderRoom();
      }
      status(r.status === "pending" ? "Sent. It shows once the moderator approves it." : "Sent. It is in the list below.", "notice-ok");
      setTimeout(load, 2500);
    } catch (err) {
      status(err.message, "notice-alert");
    } finally {
      btn.disabled = false;
    }
  });
  load().then(poll);
} else if (view === "mod") {
  $("mod").hidden = false;
  $("aud-link").value = roomUrl();
  $("csv").addEventListener("click", () => {
    if (!room) return;
    const blob = new Blob([questionsCsv(questions)], { type: "text/csv" });
    el("a", { href: URL.createObjectURL(blob), download: fileName(room.title) }).click();
  });
  $("mod-link").value = location.href;
  $("screen-link").href = `/p/${slug}`;
  load().then(poll);
} else {
  document.body.classList.add("screen-mode");
  $("screen").hidden = false;
  load().then(poll);
}
