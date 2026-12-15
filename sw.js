/* codeABC service worker — keeps the app, the score engine and the piano available offline.
   The page itself is fetched network-first so updates arrive as soon as you are online;
   everything else is served from the cache first. */
const SHELL = "codeabc-shell-v3";   /* a new name: every installed copy fetches the app afresh */
const PIANO = "codeabc-piano";
const FONTS = "codeabc-fonts";
const CORE = [
  "./", "./index.html", "./manifest.webmanifest",
  "./vendor/abcjs-basic-min.js", "./vendor/jspdf.umd.min.js", "./vendor/svg2pdf.umd.min.js",
  "./musicxml.js", "./vendor/xml2abc.min.js", "./vendor/jquery.min.js",
  "./icons/icon.svg", "./icons/apple-touch-icon.png", "./icons/favicon-64.png", "./icons/icon-192.png", "./icons/icon-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  /* the app's own copies from before are dropped (sounds and fonts are kept) */
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("codeabc-shell") && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

/* Opening the app. The network is asked first, but after 4 seconds the copy saved on this device is
   used (the network answer still updates it for next time), so a slow or stuck connection never leaves
   a blank screen. Redirected answers are rebuilt, because Safari refuses to show a page a service
   worker answered with a redirected response; and with no network and no saved copy, a small page
   with a Retry button is shown instead of nothing. */
const NAV_WAIT = 4000;
async function cleanResponse(res) {
  if (!res || !res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}
function offlinePage() {
  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
    '<title>codeABC</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0e17;color:#d7dce8;font:15px/1.5 -apple-system,system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box">' +
    '<div><div style="font-size:19px;font-weight:700;margin-bottom:6px">codeABC can\u2019t load right now</div>' +
    '<div style="color:#7d87a3;margin-bottom:16px">You seem to be offline and there\u2019s no saved copy on this device yet.</div>' +
    '<button onclick="location.reload()" style="height:44px;padding:0 28px;border:0;border-radius:11px;background:#82aaff;color:#0b0e17;font:inherit;font-weight:700">Retry</button></div></body></html>';
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
async function savedPage(c, req) {
  return (await c.match(req, { ignoreSearch: true })) || (await c.match("./index.html")) || (await c.match("./"));
}
async function networkFirst(req, ev) {
  const c = await caches.open(SHELL);
  const net = fetch(req).then(async res => {
    if (res && res.type === "opaqueredirect") return res;   /* let the browser follow it */
    res = await cleanResponse(res);
    if (res && res.ok && res.type === "basic") c.put(req, res.clone()).catch(() => {});
    return res;
  });
  const timer = new Promise(r => setTimeout(r, NAV_WAIT, "late"));
  try {
    const first = await Promise.race([net, timer]);
    if (first !== "late") return first;
    const saved = await savedPage(c, req);
    if (saved) { if (ev) ev.waitUntil(net.catch(() => {})); return cleanResponse(saved); }
    return await net;   /* nothing saved yet: keep waiting for the network */
  } catch (err) {
    const saved = await savedPage(c, req);
    return saved ? cleanResponse(saved) : offlinePage();
  }
}
async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone());
  return res;
}
async function staleWhileRevalidate(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  const net = fetch(req).then(res => { if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === "navigate" || url.pathname.endsWith("/index.html") || url.pathname.endsWith("/")) {
      e.respondWith(networkFirst(req, e));
    } else if (url.pathname.includes("/vendor/fonts/")) {
      e.respondWith(cacheFirst(req, FONTS));   /* the page editor's fonts: kept once used */
    } else if (url.pathname.includes("/piano/") || url.pathname.includes("/sounds/")) {
      e.respondWith(cacheFirst(req, PIANO));
    } else {
      e.respondWith(staleWhileRevalidate(req, SHELL));
    }
  } else if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(staleWhileRevalidate(req, FONTS));
  }
});
