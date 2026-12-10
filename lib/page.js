// Gives /r, /p and /m pages their own title and share preview, so a room link pasted in WhatsApp
// names the session instead of the generic Ask the Room card. Pure, so it is tested offline.
export const SITE = "https://ask-the-room.vercel.app";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Function replacers, so a "$" in a programme name is never read as a replacement pattern.
export function withMeta(html, { title, description, url, heading, noindex }) {
  const t = esc(title), d = esc(description), u = esc(url);
  let out = html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${t}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, (_, a) => a + d)
    .replace(/(<meta property="og:title" content=")[^"]*/, (_, a) => a + t)
    .replace(/(<meta property="og:description" content=")[^"]*/, (_, a) => a + d)
    .replace(/(<meta property="og:url" content=")[^"]*/, (_, a) => a + u)
    .replace(/(<link rel="canonical" href=")[^"]*/, (_, a) => a + u);
  if (heading) out = out.replace(/(<h1 id="title">)[^<]*/, (_, a) => a + esc(heading));
  if (noindex) out = out.replace("</head>", () => '  <meta name="robots" content="noindex">\n</head>');
  return out;
}

export function metaFor(view, slug, room) {
  const name = String(room.title || "").slice(0, 90);
  const url = `${SITE}/${view}/${slug}`;
  if (view === "r") return { title: `${name} | Ask the Room`, description: `Ask your question for ${name} and vote up the ones you want answered. No app, no sign-up.`, url, heading: name };
  if (view === "p") return { title: `${name}: screen view`, description: `The live question screen for ${name}.`, url, heading: name, noindex: true };
  return { title: `Moderate: ${name}`, description: `Moderator view for ${name}.`, url, heading: name, noindex: true };
}

// Which page a request is for: from the rewrite's query, or from the path itself.
export function pageTarget(url, views) {
  const u = new URL(url);
  const m = u.pathname.match(/^\/([a-z])\/([a-z0-9]{3,16})\/?$/i);
  const view = u.searchParams.get("view") || m?.[1] || "";
  const slug = (u.searchParams.get("slug") || m?.[2] || "").toLowerCase();
  return views.includes(view) && /^[a-z0-9]{3,16}$/.test(slug) ? { view, slug } : null;
}
