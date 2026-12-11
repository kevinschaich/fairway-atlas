// Record the outside data one or more holes need, so the published site serves it from its own files
// (public/snapshot/, read by src/game/net-cache.js) and a first visit calls no map, terrain or imagery server.
//
//   bun run dev -- --port 5199                      (in another terminal)
//   node scripts/snapshot.mjs http://localhost:5199/ ["http://localhost:5199/?course=…&hole=…" …]
//
// Each address is opened in headless Chrome with an empty cache and left to finish loading; every answer the
// game cached is then written to public/snapshot/<key> and listed in public/snapshot/index.json. Runs add to
// what is already there. A map server that answers, but slower than the game's deadline, is asked again
// without the deadline so its answer is recorded too (the game then never waits on it for these holes).
// When that first-choice server's answer is recorded, the fallback server's larger answer is never read and can
// be deleted from the folder and from index.json (Pebble Beach 7: 4.4 MB saved).
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
let puppeteer;
try { puppeteer = (await import("puppeteer-core")).default; } catch { console.error("needs puppeteer-core: bun install"); process.exit(1); }
const urls = process.argv.slice(2).filter((a) => /^https?:/.test(a));
if (!urls.length) { console.error("usage: node scripts/snapshot.mjs URL [URL …]"); process.exit(1); }
const dir = new URL("../public/snapshot/", import.meta.url).pathname, SETTLE = Number(process.env.SETTLE_MS || 40000);
mkdirSync(dir, { recursive: true });
const indexFile = dir + "index.json", index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, "utf8")) : {};
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
let added = 0, bytes = 0;
for (const url of urls) {
  // a fresh profile each time: nothing cached, and the snapshot already on disk is not served back to us
  const browser = await puppeteer.launch({ executablePath: chrome, headless: "new", args: ["--enable-unsafe-webgpu", "--use-angle=metal"], defaultViewport: { width: 1280, height: 800 } });
  const page = await browser.newPage(), slow = new Map();
  await page.setRequestInterception(true);
  page.on("request", (r) => (new URL(r.url()).pathname.includes("/snapshot/") ? r.respond({ status: 404, body: "" }) : r.continue()));
  page.on("requestfailed", (r) => { if (r.method() === "POST" && !r.url().startsWith(new URL(url).origin) && r.postData()) slow.set(r.url() + r.postData(), { url: r.url(), body: r.postData() }); });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, SETTLE));
  for (const { url: u, body } of slow.values()) {
    const status = await page.evaluate(async (u, body) => { try { const r = await fetch(u, { method: "POST", body: new URLSearchParams(body) }); await r.arrayBuffer(); return r.status; } catch (e) { return String(e); } }, u, body);
    console.log("  asked again without a deadline:", new URL(u).host, status);
  }
  await new Promise((r) => setTimeout(r, 1500));
  const entries = await page.evaluate(async () => {
    const c = await caches.open("fairway-net-v1"), out = [];
    for (const q of await c.keys()) {
      const r = await c.match(q), buf = new Uint8Array(await r.arrayBuffer());
      let s = ""; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768));
      let host = ""; try { host = new URL(JSON.parse(decodeURIComponent(escape(atob(r.headers.get("x-req"))))).u).host; } catch {}
      out.push({ k: q.url.split("/").pop(), t: r.headers.get("content-type"), cr: r.headers.get("content-range"), s: Number(r.headers.get("x-status")), host, d: btoa(s) });
    }
    return out;
  });
  await browser.close();
  const hosts = {};
  for (const e of entries) {
    if (e.host === "planetarycomputer.microsoft.com") continue; // an access token expires within a day: never record one
    const data = Buffer.from(e.d, "base64");
    hosts[e.host] = (hosts[e.host] || 0) + 1;
    if (!index[e.k]) { added++; bytes += data.length; }
    writeFileSync(dir + e.k, data);
    index[e.k] = { ...(e.t ? { t: e.t } : {}), ...(e.cr ? { cr: e.cr } : {}), ...(e.s && e.s !== 200 ? { s: e.s } : {}) };
  }
  console.log(url, "→", entries.length, "answers", JSON.stringify(hosts));
}
writeFileSync(indexFile, JSON.stringify(index));
console.log(`public/snapshot: ${Object.keys(index).length} files, ${added} new (${(bytes / 1e6).toFixed(1)} MB)`);
