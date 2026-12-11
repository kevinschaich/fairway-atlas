// The cover (the #cover element of index.html) is what a visitor looks at while a course is built behind it: the
// course's name, then a drawn plan of the course as soon as its map has arrived, then the finished tee view when the
// cover lifts. The half-built 3D scene is never on screen.
const el = () => (typeof document === "undefined" ? null : document.getElementById("cover"));
const PLAN = {
  ground: "#2f4a2c", wood: "#22381f", scrub: "#3d4d2c", rough: "#3b5a33", fairway: "#5d8a45", tee: "#79a653",
  green: "#8fc063", bunker: "#e6d9ae", sand: "#cdbb8c", water: "#3c7f96", bare_rock: "#7d786f", building: "#55604f",
};
const ORDER = ["wood", "scrub", "bare_rock", "sand", "rough", "water", "fairway", "tee", "bunker", "green", "building"];

// Scale and offset that fit the lon/lat box [w, s, e, n] into a W×H picture, north up, leaving `pad` clear on every
// side and `foot` more at the bottom for the caption. One metre is the same length in both directions.
export function planFit([w, s, e, n], W, H, pad = 40, foot = 0) {
  const k = Math.cos((((s + n) / 2) * Math.PI) / 180) || 1e-6;
  const dx = Math.max(1e-9, (e - w) * k), dy = Math.max(1e-9, n - s);
  const scale = Math.max(1e-9, Math.min((W - 2 * pad) / dx, (H - 2 * pad - foot) / dy));
  const ox = (W - dx * scale) / 2, oy = pad + (H - 2 * pad - foot - dy * scale) / 2;
  return { scale, x: (lon) => ox + (lon - w) * k * scale, y: (lat) => oy + (n - lat) * scale, metre: scale / 111320 };
}
export function planBounds(rings) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const r of rings) for (const [lon, lat] of r) { if (lon < w) w = lon; if (lon > e) e = lon; if (lat < s) s = lat; if (lat > n) n = lat; }
  return [w, s, e, n];
}
// d: { boundary: rings of [lon, lat], features: [{ kind, coords }], holes: [{ number, route }] }
export function drawPlan(canvas, d, holeNumber, dpr = 1) {
  const W = canvas.width, H = canvas.height; let g = canvas.getContext("2d");
  g.clearRect(0, 0, W, H);
  const rings = d.boundary?.length ? d.boundary : d.holes.map((h) => h.route);
  const tall = H > W, f = planFit(planBounds(rings), W, H, (tall ? 22 : 48) * dpr, (tall ? 150 : 110) * dpr), m = f.metre;
  const path = (pts) => { g.beginPath(); pts.forEach(([lon, lat], i) => (i ? g.lineTo(f.x(lon), f.y(lat)) : g.moveTo(f.x(lon), f.y(lat)))); };
  g.lineJoin = g.lineCap = "round";
  // the ground of the course, with a soft edge so it sits on the backdrop
  g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 28 * dpr; g.shadowOffsetY = 8 * dpr; g.fillStyle = PLAN.ground;
  g.beginPath(); for (const r of d.boundary || []) { r.forEach(([lon, lat], i) => (i ? g.lineTo(f.x(lon), f.y(lat)) : g.moveTo(f.x(lon), f.y(lat)))); g.closePath(); }
  g.fill("evenodd"); g.restore();
  const feats = d.features || [], surfaces = feats.some((x) => x.kind === "fairway");
  // Until the fairways themselves arrive, each hole's line is drawn as a corridor of fairway width.
  if (!surfaces) { g.strokeStyle = PLAN.fairway; g.globalAlpha = 0.55; g.lineWidth = Math.max(3 * dpr, 30 * m); for (const h of d.holes) { path(h.route); g.stroke(); } g.globalAlpha = 1; }
  // Everything mapped in the box around the course (the neighbours' houses, the course next door) is cut to the
  // course's own outline, grown by 25 m so greens and tees that touch the edge stay whole.
  const layer = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(W, H), main = g;
  if (layer && d.boundary?.length) g = layer.getContext("2d");
  if (surfaces) for (const kind of ORDER) {
    g.fillStyle = PLAN[kind];
    for (const x of feats) if (x.kind === kind && x.coords?.length > 2) { path(x.coords); g.closePath(); g.fill(); }
  }
  if (g !== main) {
    const mask = new OffscreenCanvas(W, H), k = mask.getContext("2d");
    k.lineJoin = "round"; k.lineWidth = 50 * m;
    k.beginPath(); for (const r of d.boundary) { r.forEach(([lon, lat], i) => (i ? k.lineTo(f.x(lon), f.y(lat)) : k.moveTo(f.x(lon), f.y(lat)))); k.closePath(); }
    k.fill("evenodd"); k.stroke();
    g.globalCompositeOperation = "destination-in"; g.drawImage(mask, 0, 0);
    main.drawImage(layer, 0, 0); g = main;
  }
  // routing: a thin line tee to green, the hole's number at its tee; the hole about to be played is picked out
  const size = Math.max(10 * dpr, Math.min(15 * dpr, 34 * m));
  g.font = `600 ${size}px system-ui,-apple-system,"Segoe UI",sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  let origin = null;
  for (const h of d.holes) {
    const on = h.number === holeNumber, [lon, lat] = h.route[0], x = f.x(lon), y = f.y(lat);
    g.strokeStyle = on ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.34)"; g.lineWidth = (on ? 2 : 1) * dpr; g.setLineDash(on ? [] : [4 * dpr, 4 * dpr]);
    path(h.route); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.arc(x, y, size * 0.82, 0, 7); g.fillStyle = on ? "#f4f8ec" : "rgba(11,21,16,.78)"; g.fill();
    g.fillStyle = on ? "#12211a" : "rgba(255,255,255,.9)"; g.fillText(String(h.number), x, y + size * 0.04);
    if (on) origin = [x / dpr, y / dpr];
  }
  return { fit: f, origin, surfaces };
}
let planOf = null, shownAt = 0, onResize = null;
export const cover = {
  active() { const c = el(); return !!c && !c.classList.contains("off") && !c.classList.contains("gone"); },
  // Put the cover up (again) for a course. `instant` skips the fade-in: the scene behind is about to be torn down.
  show(name = "") {
    const c = el(); if (!c) return;
    if (!this.active()) {
      c.classList.remove("off"); c.style.transition = "opacity .25s ease"; void c.offsetWidth; c.classList.remove("gone");
      c.querySelector("canvas").classList.remove("on"); c.querySelector("img").classList.remove("on"); c.querySelector("img").removeAttribute("src"); planOf = null;
      setTimeout(() => (c.style.transition = ""), 300);
    }
    shownAt = performance.now(); globalThis.__coverDone = false;
    c.querySelector(".fail")?.remove(); c.querySelector(".cap").hidden = false;
    if (name) c.querySelector("b").textContent = name;
    this.stage("Opening the course…", 0.06);
  },
  name(name) { const c = el(); if (c && name) c.querySelector("b").textContent = name; },
  stage(text, p) { const c = el(); if (!c) return; if (text) c.querySelector("span").textContent = text; if (p != null) c.querySelector("i").style.setProperty("--p", Math.round(p * 100) + "%"); },
  plan(d, holeNumber) {
    const c = el(); if (!c || !this.active() || !(d?.holes?.length || d?.boundary?.length)) return;
    if (c.querySelector("img").getAttribute("src")) return;   // the hole's own picture is already the cover
    const canvas = c.querySelector("canvas");
    const paint = () => {
      const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
      canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
      const r = drawPlan(canvas, d, holeNumber, dpr);
      if (r.origin) canvas.style.transformOrigin = `${r.origin[0]}px ${r.origin[1]}px`;
    };
    paint(); canvas.classList.add("on"); planOf = d;
    globalThis.__tl?.push([Math.round(performance.now()), d.holes?.length ? "cover: plan drawn" : "cover: outline drawn"]);
    if (onResize) removeEventListener("resize", onResize);
    onResize = () => { if (this.active() && planOf === d) paint(); };
    addEventListener("resize", onResize);
  },
  hasPlan: () => !!planOf,
  since: () => performance.now() - shownAt,
  // A course that cannot be opened: say why, in the cover, with courses that do work one click away.
  fail(title, why, choices = []) {
    const c = el(); if (!c) return;
    c.classList.remove("off", "gone"); c.querySelector(".cap").hidden = true; c.querySelector(".fail")?.remove();
    const box = document.createElement("div"); box.className = "fail";
    const h = document.createElement("b"); h.textContent = title; const p = document.createElement("p"); p.textContent = why; box.append(h, p);
    const row = document.createElement("div"); row.className = "row";
    for (const ch of choices) { const b = document.createElement("button"); b.type = "button"; b.textContent = ch.label; if (ch.primary) b.className = "primary"; b.onclick = ch.run; row.append(b); }
    box.append(row); c.append(box);
  },
  off() {
    const c = el(); globalThis.__coverDone = true;
    if (!c || c.classList.contains("off") || c.classList.contains("gone")) return;
    c.classList.add("gone"); planOf = null;
    setTimeout(() => { if (c.classList.contains("gone")) c.classList.add("off"); }, 1150);
  },
};
