// A hole can only be played if its line ends on a green: that is where the pin goes. On the map, many holes have a line
// but no green drawn (about one course in eight that opens), or a line that stops a few metres short of it. Those
// holes used to load, look fine, and leave the swing button dead with no reason given. Now:
//  - a mapped green within 40 m of the end of the line is taken as this hole's green, and the line is run on to it;
//  - otherwise a plain round green, 18 m across, is placed at the end of the line, and the hole says so.
const inRing = (p, ring) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
export const ESTIMATED_GREEN_RADIUS = 9;
export function withGreen(course, hole) {
  const end = hole.route.at(-1);
  const greens = course.features.filter((f) => f.kind === "green" && f.closed && f.coords?.length >= 3);
  if (greens.some((g) => inRing(end, g.coords))) return { course, hole, note: "" };
  const cos = Math.cos((end[1] * Math.PI) / 180);
  const metres = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * cos, (a[1] - b[1]) * 111320);
  let best = null;
  for (const g of greens) {
    const d = Math.min(...g.coords.map((p) => metres(p, end)));
    if (d < 40 && (!best || d < best.d)) best = { g, d };
  }
  if (best) {
    const n = best.g.coords.length, centre = [0, 1].map((k) => best.g.coords.reduce((s, p) => s + p[k], 0) / n);
    if (inRing(centre, best.g.coords))
      return {
        course,
        hole: { ...hole, route: [...hole.route, centre] },
        note: "The mapped hole line stops " + Math.round(best.d) + " m from its green; the pin is on that green.",
      };
  }
  const R = ESTIMATED_GREEN_RADIUS, coords = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * 2 * Math.PI;
    coords.push([end[0] + (Math.cos(a) * R) / (111320 * cos), end[1] + (Math.sin(a) * R) / 111320]);
  }
  const green = {
    id: "estimated-green/" + hole.number, kind: "green", coords, holes: [], closed: true,
    source: "estimated", evidence: "estimated", tags: { golf: "green" },
  };
  return {
    course: { ...course, features: [...course.features, green] },
    hole,
    note: "This hole's green is not on the map yet, so a plain round one stands at the end of the hole line.",
  };
}
