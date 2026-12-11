// Pack the courses people open first, so the published site serves each from its own file (public/data/packed/) and
// opening one asks no map server at all: it is the parsed course exactly as the game builds it from OpenStreetMap,
// made by the game's own parser (src/game/course-data.js) from the OSM editing API's answers.
//
//   node scripts/pack-courses.mjs [--cache DIR] [--only ID,ID]
//
// The list is scripts/packed-courses.txt (one "type/id|name" per line). Answers are kept in DIR (default
// .cache/osm) so a re-run fetches only what is missing; delete a file there to refresh that course. Requests go to
// api.openstreetmap.org only, one at a time with a pause. Writes src/game/packed-courses.js (the ids the game knows
// are packed). Data © OpenStreetMap contributors, ODbL.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
globalThis.window = globalThis;
globalThis.document = { dispatchEvent() {}, baseURI: "http://x/" };
globalThis.CustomEvent = class {};
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { parseRouting, joinRings } = await import("../src/game/course-data.js");
const { normalizeOSM, facilityBounds, editingQuarters } = await import("../src/game/data-sources.js");
const { coastalWater } = await import("../src/game/coast.js");
const { canopyBounds, readCanopy, packCanopy, canopyToken } = await import("../src/game/canopy-data.js");
let token = null; // one access token for the whole run (the token service limits how often it is asked)
await import("../src/game/vendor/geotiff.js");
const GeoTIFF = globalThis.GeoTIFF;
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const cacheDir = arg("--cache") || path.join(root, ".cache/osm"), only = arg("--only")?.split(",");
fs.mkdirSync(cacheDir, { recursive: true });
const outDir = path.join(root, "public/data/packed");
fs.mkdirSync(outDir, { recursive: true });
const index = JSON.parse(fs.readFileSync(path.join(root, "public/data/course-index.json"), "utf8")).courses;
const byId = new Map(index.map((c) => [c.id, c]));
const list = fs.readFileSync(path.join(root, "scripts/packed-courses.txt"), "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => l.split("|"));
const nameOf = new Map(list.map(([id, name]) => [id, name || ""]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, file) {
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  for (let attempt = 0; ; attempt++) {
    await sleep(2500);
    const r = await fetch(url, { headers: { "User-Agent": "fairway-atlas-pack/1" } });
    if (r.status === 429 && attempt < 8) { await sleep((+((await r.text()).match(/in (\d+) seconds/)?.[1] ?? 30) + 3) * 1000); continue; }
    if (!r.ok) throw Error(`HTTP ${r.status} ${(await r.text()).slice(0, 120)}`);
    const t = await r.text(); fs.writeFileSync(file, t); return JSON.parse(t);
  }
}
const packed = [];
let bytes = 0;
for (const [id] of list) {
  if (only && !only.includes(id)) { if (fs.existsSync(path.join(outDir, id.replace("/", "-") + ".json.gz"))) packed.push(id); continue; }
  try {
    const c = byId.get(id);
    if (!c) throw Error("not in the course index");
    const [type, num] = id.split("/");
    if (type === "node") throw Error("a point entry has no outline to pack");
    const item = { ...c, live: true, source: { type, id: +num } };
    const f = id.replace("/", "_");
    const boundary = normalizeOSM(await get(`https://api.openstreetmap.org/api/0.6/${id}/full.json`, path.join(cacheDir, f + ".boundary.json")));
    if (!joinRings(boundary.elements.find((e) => e.type === type && e.id === +num) || {}).length) throw Error("no closed outline");
    const bbox = facilityBounds(boundary, item);
    const mapFile = path.join(cacheDir, f + ".map.json");
    const whole = await get(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox.map((n) => n.toFixed(7)).join(",")}`, mapFile).catch(async (e) => {
      if (!/^HTTP 400/.test(e.message)) throw e;
      // more than 50,000 nodes in the box: in quarters, as the game does
      const slow = async (url, o) => { await sleep(2500); return fetch(url, { ...o, headers: { "User-Agent": "fairway-atlas-pack/1" } }); };
      const raw = await editingQuarters("https://api.openstreetmap.org/api/0.6", bbox, slow, {});
      fs.writeFileSync(mapFile, JSON.stringify(raw));
      return raw;
    });
    const data = normalizeOSM(whole);
    // exactly what the game does with a complete answer (app.js loadCourse, live path)
    const els = new Map(data.elements.map((e) => [e.type + "/" + e.id, e]));
    for (const e of boundary.elements) els.set(e.type + "/" + e.id, e);
    const d = parseRouting(item, { ...data, elements: [...els.values()] });
    d.stage = "complete";
    d.detailVersion = 4;
    d.terrain = null;
    // The sea. The map answer only holds the coastline ways that touch the course's own box, and the sea polygon is
    // closed against a wider one (2.2 km around the centre): where the ways stop short of it there was no sea at all
    // (34 of 44 coastal courses, Pebble Beach among them). Ask for the whole coastline of the wider box once, here.
    {
      const c = d.center || item.center, coastFile = path.join(cacheDir, f + ".coast.json");
      if (c && !fs.existsSync(coastFile)) {
        const dy = 2700 / 111320, dx = dy / Math.cos(c.lat * Math.PI / 180);
        const sql = `SELECT osm_id, osm_type, tags, geom FROM postpass_line WHERE tags->>'natural'='coastline' AND geom && ST_MakeEnvelope(${[c.lon - dx, c.lat - dy, c.lon + dx, c.lat + dy].map((n) => n.toFixed(7)).join(",")},4326)`;
        try {
          const r = await fetch("https://postpass.geofabrik.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: sql }), signal: AbortSignal.timeout(40000) });
          if (!r.ok) throw Error("HTTP " + r.status);
          fs.writeFileSync(coastFile, JSON.stringify(await r.json()));
          await new Promise((r2) => setTimeout(r2, 300));
        } catch (e) { console.log("  no wider coastline for", id, String(e.message).slice(0, 80)); }
      }
      if (fs.existsSync(coastFile)) {
        const lines = [];
        for (const g of JSON.parse(fs.readFileSync(coastFile, "utf8")).features || []) {
          const parts = g.geometry?.type === "LineString" ? [g.geometry.coordinates] : g.geometry?.type === "MultiLineString" ? g.geometry.coordinates : [];
          parts.forEach((coords, i) => {
            const closed = coords.length > 3 && coords[0][0] === coords.at(-1)[0] && coords[0][1] === coords.at(-1)[1];
            lines.push({ id: "way/" + g.properties.osm_id + (i ? ":" + i : ""), kind: "coastline", coords, holes: [], closed, source: "OpenStreetMap", evidence: "observed", tags: { natural: "coastline" } });
          });
        }
        if (lines.length) d.features = d.features.filter((x) => x.kind !== "coastline").concat(lines);
      }
    }
    d.features.push(...coastalWater(d.features, d.center || item.center));
    d.packed = true;
    // Tree cover (ESA WorldCover 2021, CC BY 4.0) for the same box the game would read; kept beside the map answers.
    const cf = path.join(cacheDir, f + ".canopy.json");
    if (!fs.existsSync(cf)) {
      try { token ??= await canopyToken(); fs.writeFileSync(cf, JSON.stringify(packCanopy(await readCanopy(canopyBounds(d.boundary), GeoTIFF, token)))); }
      catch (e) { console.log("  no tree cover for", id, String(e.message).slice(0, 100)); }
    }
    if (fs.existsSync(cf)) d.canopy = JSON.parse(fs.readFileSync(cf, "utf8"));
    // Polygons the game would reject (self-crossing outlines) are left out here, so it does not build the scene, find
    // them, and build it a second time (Oakmont did). Same test as src/game/validate-worker.js.
    {
      const { polygonValid } = await import("../src/game/engine.js");
      const bad = (f) => f.closed && (!f.coords.every((p) => p.length === 2 && p.every(Number.isFinite)) ||
        !polygonValid(f.coords.map((p) => [(p[0] - f.coords[0][0]) * 111320 * Math.cos(f.coords[0][1] * Math.PI / 180), (p[1] - f.coords[0][1]) * 111320])));
      const n = d.features.length; d.features = d.features.filter((f) => !bad(f));
      if (d.features.length < n) console.log("  left out", n - d.features.length, "invalid polygon(s) of", id);
    }
    // gzipped in the repository (a fifth of the size); the game unpacks it in the browser (packed-courses.js)
    const out = zlib.gzipSync(JSON.stringify(d), { level: 9 });
    fs.writeFileSync(path.join(outDir, id.replace("/", "-") + ".json.gz"), out);
    bytes += out.length; packed.push(id);
    console.log("packed", id, c.name, d.holes.length, "holes", d.features.length, "features", (out.length / 1024).toFixed(0), "KB");
  } catch (e) { console.log("SKIP  ", id, byId.get(id)?.name, String(e.message).slice(0, 160)); }
}
// The two courses that ship as plain files (the default course among them) get their tree cover the same way.
for (const name of ["pebble", "raccoon"]) {
  const file = path.join(root, "public/data", name + ".json"), d = JSON.parse(fs.readFileSync(file, "utf8"));
  if (d.canopy || (only && !only.includes(name))) continue;
  try { token ??= await canopyToken(); d.canopy = packCanopy(await readCanopy(canopyBounds(d.boundary), GeoTIFF, token)); fs.writeFileSync(file, JSON.stringify(d)); console.log("tree cover added to", name + ".json"); }
  catch (e) { console.log("no tree cover for", name, String(e.message).slice(0, 100)); }
}
fs.writeFileSync(path.join(root, "src/game/packed-courses.js"),
  'import { unpackCanopy } from "./canopy-data.js";\n' +
  "// Written by scripts/pack-courses.mjs: the courses served from public/data/packed/ instead of the map servers.\n" +
  "// id → the name people know the course by (scripts/packed-courses.txt), in that file's order: best known first.\n" +
  "export const PACKED = new Map(" + JSON.stringify(packed.map((id) => [id, nameOf.get(id)])) + ");\n" +
  fs.readFileSync(path.join(root, "scripts/packed-courses.tail.js"), "utf8"));
console.log(packed.length, "courses packed,", (bytes / 1e6).toFixed(1), "MB written this run");
