// What to tell a player when a course will not open: what is wrong in plain words, and whether trying again can help.
// `message` is the error the loader threw. It carries a code for the causes we know, possibly once per map server
// ("routing: Editing API: MISSING_ROUTING… | Postpass: …"): a server that answered and found no holes outranks one that
// did not answer.
export function explainFailure(message = "") {
  const m = String(message);
  if (/MISSING_ROUTING/.test(m))
    return {
      title: "Nobody has mapped this course\u2019s holes yet",
      why: "OpenStreetMap has its outline but no tees, greens or hole lines, so there is nothing to play here.",
      retry: false,
    };
  if (/LOCATION_ONLY/.test(m))
    return {
      title: "This one is only a pin on the map",
      why: "OpenStreetMap marks where the course is, but has no outline or holes for it.",
      retry: false,
    };
  if (/AMBIGUOUS_ROUTING/.test(m))
    return {
      title: "This club\u2019s holes can\u2019t be told apart",
      why: "Several courses share one outline here and their holes are not numbered clearly enough to separate.",
      retry: false,
    };
  if (/No closed course boundary|NO_CLOSED_BOUNDARY/.test(m))
    return {
      title: "This course has no usable outline",
      why: "Its boundary on OpenStreetMap is not a closed shape, so the course cannot be built.",
      retry: false,
    };
  if (/Timed out|deadline|HTTP \d|Failed to fetch|NetworkError|rate limit|cooldown|^(boundary|routing|features): /i.test(m))
    return {
      title: "The map servers did not answer",
      why: "The course is fetched from OpenStreetMap when you open it, and that did not come back in time. It usually works on a second try.",
      retry: true,
    };
  return { title: "This course could not be opened", why: m.split("\n")[0].slice(0, 200), retry: true };
}
// The nearest course to `from` ({lat, lon}) that is known to have holes mapped (index entries carry `m`, the number of
// hole lines the world survey found within 900 m of the course's centre), other than `skipId`.
export function nearestPlayable(index, from, skipId) {
  if (!from) return null;
  let best = null, bd = Infinity;
  const k = Math.cos((from.lat * Math.PI) / 180);
  for (const c of index) {
    if (!(c.m >= 9) || c.id === skipId || !c.center || c.source?.type === "node") continue;
    const d = Math.hypot((c.center.lon - from.lon) * k, c.center.lat - from.lat);
    if (d < bd) { bd = d; best = c; }
  }
  return best ? { course: best, km: bd * 111.32 } : null;
}
// A point entry stands for the course outline it sits in: the nearest outlined course within 1.5 km.
export function outlineFor(index, node) {
  if (!node?.center) return null;
  let best = null, bd = 1500;
  const k = Math.cos((node.center.lat * Math.PI) / 180);
  for (const c of index) {
    if (!c.center || c.id.startsWith("node/")) continue;
    const d = Math.hypot((c.center.lon - node.center.lon) * k * 111320, (c.center.lat - node.center.lat) * 111320);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
