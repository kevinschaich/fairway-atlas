// Which mapped hole lines make up which course, when one club boundary holds several (Bandon Dunes, Turnberry,
// Sunningdale Old and New) or the mapper numbered holes in their own way ("1W", "Old 1", "1 - #2", no ref at all).
// Nothing is invented: every routing returned is made of mapped hole lines, each used once, in the mapper's order.
const metres = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180) * 111320, (a.lat - b.lat) * 111320);
const length = (g) => g.reduce((d, p, i) => (i ? d + metres(g[i - 1], p) : 0), 0);
const HOLE_WORD = /(?:hole|trou|loch|hoyo|buca|hål|no\.?|n°|nr\.?|#)/iu;
const tidy = (s) => s.replace(/[\s·:#,/–-]+$/u, "").replace(/^[\s·:#,/–-]+/u, "").trim();
// "Pacific Dunes Hole 5" → ["Pacific Dunes", 5]; "L'Albatros - Trou n°12" → ["L'Albatros", 12]; "Streamsong Blue" → ["Streamsong Blue", null]
function fromName(name) {
  const m = new RegExp("^(.*?)[\\s·:#,-]*(?:" + HOLE_WORD.source + "[\\s·:#°.-]*)*0*(\\d{1,2})$", "iu").exec(name);
  if (m && /\p{L}/u.test(m[1])) return [tidy(m[1]), +m[2]];
  const lead = /^0*(\d{1,2})\b/.exec(name);
  return [lead ? "" : name, lead ? +lead[1] : null];
}
// A hole's number and, where the map says, the course it belongs to.
export function readHole(x) {
  const t = x.tags || {}, ref = (t.ref || "").trim(), name = (t.name || "").trim();
  let n = null, label = (t["golf:course:name"] || "").trim(), m;
  if (/^\d+$/.test(ref)) n = +ref;
  else if ((m = /^0*(\d{1,2})\s*[-–·:/]?\s*(\D.*)$/u.exec(ref))) (n = +m[1]), (label ||= tidy(m[2])); // "1W", "1 - #2"
  else if ((m = /^(.*\D)\s*0*(\d{1,2})$/u.exec(ref))) (n = +m[2]), (label ||= tidy(m[1])); // "Old 1"
  const [nameLabel, nameNumber] = name ? fromName(name) : ["", null];
  return { x, n: n ?? nameNumber, label, nameLabel };
}
const numbersOf = (hs) => hs.map((h) => h.n);
const unique = (hs) => new Set(numbersOf(hs)).size === hs.length;
const whole = (hs) => unique(hs) && Math.min(...numbersOf(hs)) === 1 && Math.max(...numbersOf(hs)) === hs.length;
// a course: every hole from 1 up, at least nine of them (a walk that stops at a missing hole 9 is not one)
const complete = (hs) => whole(hs) && hs.length >= 9;
const permutations = (n) => (n <= 1 ? [[0]] : permutations(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])));
// Holes with no course name: a round walks from each green to the nearest next tee. Follow that walk from every hole 1.
function chain(loose) {
  const by = new Map();
  for (const h of loose) by.has(h.n) ? by.get(h.n).push(h) : by.set(h.n, [h]);
  const chains = (by.get(1) || []).map((h) => [h]), last = Math.max(0, ...by.keys());
  let open = chains.slice();
  for (let n = 2; n <= last && open.length; n++) {
    const next = by.get(n) || [], gap = (c, h) => metres(c.at(-1).x.geometry.at(-1), h.x.geometry[0]);
    const taken = new Set(), still = [];
    if (open.length <= 4 && next.length <= 4) {
      // every way of handing the next holes to the open rounds; the shortest total walk wins
      const k = Math.max(open.length, next.length);
      let best = null;
      for (const p of permutations(k)) {
        let cost = 0;
        for (let i = 0; i < open.length; i++) if (p[i] < next.length) cost += gap(open[i], next[p[i]]);
        if (!best || cost < best.cost) best = { cost, p };
      }
      open.forEach((c, i) => { const j = best.p[i]; if (j < next.length) { c.push(next[j]); taken.add(j); still.push(c); } });
    } else
      for (const c of open) {
        let bj = -1, bd = Infinity;
        next.forEach((h, j) => { const d = gap(c, h); if (!taken.has(j) && d < bd) (bd = d), (bj = j); });
        if (bj >= 0) { c.push(next[bj]); taken.add(bj); still.push(c); }
      }
    open = still;
  }
  return chains;
}
// Every routing the mapped holes support, best first: complete before partial, then one the club's own name points at
// (`prefer`, e.g. "Bandon Dunes Golf Resort" → the course named Bandon Dunes), then more holes, then longer.
export function findRoutings(raw, prefer = "") {
  const holes = raw.map(readHole).filter((h) => h.n >= 1 && h.n <= 36 && h.x.geometry?.length > 1);
  // a name shared by several holes ("Streamsong Blue", "Alisa 4") is the course's; a name used once is the hole's own
  const shared = new Map();
  for (const h of holes) if (h.nameLabel) shared.set(h.nameLabel.toLowerCase(), (shared.get(h.nameLabel.toLowerCase()) || 0) + 1);
  for (const h of holes) if (!h.label && h.nameLabel && shared.get(h.nameLabel.toLowerCase()) >= 3) h.label = h.nameLabel;
  const groups = new Map();
  for (const h of holes) { const k = h.label.toLowerCase(); groups.has(k) ? groups.get(k).push(h) : groups.set(k, [h]); }
  const named = [], loose = [];
  for (const [k, hs] of groups) k && unique(hs) && hs.length >= 3 ? named.push({ name: hs[0].label, holes: hs }) : loose.push(...hs);
  // complete named courses stand; holes of partly named ones join the unnamed and are walked
  const keep = named.filter((c) => complete(c.holes));
  for (const c of chain(loose.concat(...named.filter((c) => !complete(c.holes)).map((c) => c.holes)))) {
    const labels = [...new Set(c.map((h) => h.label).filter(Boolean))];
    if (c.length >= 3) keep.push({ name: labels.length === 1 ? labels[0] : "", holes: c });
  }
  // a named course with a gap (a hole the mapper left out) is still offered
  keep.push(...named.filter((c) => !complete(c.holes)));
  const want = prefer.toLowerCase(), likes = (c) => (c.name.length >= 4 && want.includes(c.name.toLowerCase()) ? 1 : 0);
  const sorted = keep.sort((a, b) => complete(b.holes) - complete(a.holes) || likes(b) - likes(a) || b.holes.length - a.holes.length);
  // drop a routing made only of holes a better one already uses (the walk up to a gap inside a named course)
  const out = [];
  for (const c of sorted) if (!out.some((k) => c.holes.every((h) => k.holes.includes(h)))) out.push(c);
  return out
    .map((c) => ({
      name: c.name,
      complete: complete(c.holes),
      liked: likes(c),
      yards: Math.round(c.holes.reduce((s, h) => s + length(h.x.geometry), 0) / 0.9144),
      holes: c.holes.slice().sort((a, b) => a.n - b.n).map((h) => ({ ...h.x, tags: { ...h.x.tags, ...(h.x.tags.ref === String(h.n) ? {} : { original_ref: h.x.tags.ref ?? "" }), ref: String(h.n) } })),
    }))
    .sort((a, b) => b.complete - a.complete || b.liked - a.liked || b.holes.length - a.holes.length || b.yards - a.yards);
}
