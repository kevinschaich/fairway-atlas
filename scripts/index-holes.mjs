// Mark every course of public/data/course-index.json with `m`: how many mapped hole lines (golf=hole) lie within 900 m
// of its centre. The game uses it to list courses that will open first, to say "no holes mapped" before a click, and
// to offer the nearest course that works when one fails.
//   node scripts/index-holes.mjs DIR
// DIR holds JSON files, each an array of [lon, lat] hole-line centres (any tiling; made by asking Postpass for
// ST_Centroid of postpass_line WHERE tags->>'golf'='hole', a few degrees at a time).
import fs from "node:fs";
import path from "node:path";
const dir = process.argv[2];
if (!dir) { console.error("usage: node scripts/index-holes.mjs DIR"); process.exit(1); }
const file = new URL("../public/data/course-index.json", import.meta.url);
const index = JSON.parse(fs.readFileSync(file, "utf8"));
const CELL = 0.02, grid = new Map();   // ~2.2 km of latitude
let holes = 0;
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith(".json")) continue;
  for (const [lon, lat] of JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))) {
    const k = Math.floor(lon / CELL) + "," + Math.floor(lat / CELL);
    let a = grid.get(k); if (!a) grid.set(k, (a = []));
    a.push(lon, lat); holes++;
  }
}
const R = 900;
let withHoles = 0;
for (const c of index.courses) {
  const { lon, lat } = c.center, kx = Math.cos((lat * Math.PI) / 180) * 111320, reach = Math.ceil(R / (kx * CELL)) || 1;
  const ci = Math.floor(lon / CELL), cj = Math.floor(lat / CELL);
  let m = 0;
  for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - 1; j <= cj + 1; j++) {
    const a = grid.get(i + "," + j); if (!a) continue;
    for (let q = 0; q < a.length; q += 2) if (Math.hypot((a[q] - lon) * kx, (a[q + 1] - lat) * 111320) <= R) m++;
  }
  c.m = Math.min(m, 99);
  if (m >= 9) withHoles++;
}
index.holesSurveyed = new Date().toISOString().slice(0, 10);
fs.writeFileSync(file, JSON.stringify(index));
console.log(`${holes} hole lines; ${withHoles} of ${index.courses.length} courses have 9 or more within ${R} m`);
